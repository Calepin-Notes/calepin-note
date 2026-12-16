//! The local HTTP server for scripts and automations (SPEC §8.10, issue
//! #109): off by default, listening on 127.0.0.1 only, every request
//! carrying the token as `Authorization: Bearer <token>`.
//!
//! This side is a guard and a relay. It checks each request (the `Host`
//! names this machine, no browser `Origin`, the right token, a body of at
//! most [`MAX_BODY`] in UTF-8), then hands it to the main window with the
//! [`REQUEST_EVENT`] event; the SPA answers from the local data (Dexie and
//! the outbox, so it works offline) with the [`local_api_respond`] command
//! (`web/src/composables/useLocalApi.ts`). No answer within
//! [`ANSWER_TIMEOUT`], or a server stopped meanwhile, gives a 503.
//!
//! The SPA starts and stops the server ([`local_api_start`],
//! [`local_api_stop`]): it runs while the user is signed in with the setting
//! on. A page that reloads stops it too (src/lib.rs); the SPA starts it
//! again once mounted. The token is made here, kept in the macOS keychain
//! (in memory on the other systems for now) and only given to the main
//! window, which shows it in the settings. A new token is checked from the
//! next request on: the server keeps running (restarting it would race
//! the old listener for the port).

use std::collections::HashMap;
use std::net::{Ipv4Addr, SocketAddr};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use axum::body::Bytes;
use axum::extract::{DefaultBodyLimit, State};
use axum::http::{header, HeaderMap, HeaderValue, Method, StatusCode, Uri};
use axum::response::{IntoResponse, Response};
use axum::Router;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Runtime};
use tokio::sync::oneshot;

use crate::session_jar::SecretStore;
use crate::tray;

/// Tells the main window that a request arrived (`useLocalApi`).
pub const REQUEST_EVENT: &str = "local-api:request";

/// Account of the keychain item holding the token.
pub const TOKEN_ACCOUNT: &str = "local-api-token";

/// Longest wait for the SPA's answer.
pub const ANSWER_TIMEOUT: Duration = Duration::from_secs(15);

/// Largest request body: a note body of 5 000 000 UTF-16 units takes at
/// most 15 MB in UTF-8 (3 bytes a unit), more once escaped in JSON (a
/// control character escaped as `\u001f` takes 6 bytes): 32 MiB leaves room
/// for any body the app accepts but a pathological one.
pub const MAX_BODY: usize = 32 * 1024 * 1024;

/// Lowest port the settings accept: the ones below need privileges.
pub const MIN_PORT: u16 = 1024;

/// A request handed to the SPA.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct LocalRequest {
    pub id: u64,
    pub method: String,
    pub path: String,
    /// The query string, without its `?` (empty when there is none).
    pub query: String,
    /// The body as sent (JSON for the routes that take one), or empty.
    pub body: String,
}

/// The SPA's answer to a request: a status and a JSON body.
#[derive(Debug, Deserialize)]
pub struct LocalAnswer {
    pub id: u64,
    pub status: u16,
    pub body: String,
}

/// Hands a request to the SPA; `false` when it cannot be reached.
pub type Emit = Arc<dyn Fn(LocalRequest) -> bool + Send + Sync>;

/// Requests waiting for the SPA's answer.
#[derive(Default)]
struct Pending {
    next: AtomicU64,
    waiting: Mutex<HashMap<u64, oneshot::Sender<LocalAnswer>>>,
}

impl Pending {
    fn add(&self) -> (u64, oneshot::Receiver<LocalAnswer>) {
        let id = self.next.fetch_add(1, Ordering::Relaxed) + 1;
        let (sender, receiver) = oneshot::channel();
        lock(&self.waiting).insert(id, sender);
        (id, receiver)
    }

    fn forget(&self, id: u64) {
        lock(&self.waiting).remove(&id);
    }

    /// Delivers an answer; `false` when nothing waits for it any more.
    fn answer(&self, answer: LocalAnswer) -> bool {
        match lock(&self.waiting).remove(&answer.id) {
            Some(sender) => sender.send(answer).is_ok(),
            None => false,
        }
    }

    /// Every waiting request ends with a 503 (their senders are dropped).
    fn fail_all(&self) {
        lock(&self.waiting).clear();
    }
}

fn lock<T>(mutex: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|poison| poison.into_inner())
}

/// What the request handler shares.
struct Shared {
    port: u16,
    /// The current token, shared with [`LocalApi`]: a new one counts at once.
    token: Arc<Mutex<Option<String>>>,
    emit: Emit,
    pending: Arc<Pending>,
}

struct Running {
    port: u16,
    shutdown: oneshot::Sender<()>,
}

/// The server and its token.
pub struct LocalApi {
    store: Box<dyn SecretStore>,
    token: Arc<Mutex<Option<String>>>,
    running: Mutex<Option<Running>>,
    pending: Arc<Pending>,
}

/// Why the server could not start, as the SPA shows it.
pub const PORT_IN_USE: &str = "port_in_use";
pub const BIND_FAILED: &str = "bind_failed";
pub const INVALID_PORT: &str = "invalid_port";

impl LocalApi {
    pub fn new(store: Box<dyn SecretStore>) -> Self {
        Self {
            store,
            token: Arc::default(),
            running: Mutex::new(None),
            pending: Arc::default(),
        }
    }

    /// The token, made and saved on first use.
    pub fn token(&self) -> Result<String, String> {
        let mut token = lock(&self.token);
        if let Some(known) = token.as_ref() {
            return Ok(known.clone());
        }
        let loaded = self.store.load().filter(|saved| is_token(saved));
        let value = match loaded {
            Some(saved) => saved,
            None => self.save(new_token()?)?,
        };
        *token = Some(value.clone());
        Ok(value)
    }

    /// A new token replaces the old one; a running server checks it from
    /// the next request on.
    pub fn regenerate_token(&self) -> Result<String, String> {
        let value = self.save(new_token()?)?;
        *lock(&self.token) = Some(value.clone());
        Ok(value)
    }

    fn save(&self, value: String) -> Result<String, String> {
        // The token works even when the keychain refuses it, until the app quits.
        if let Err(error) = self.store.save(&value) {
            eprintln!("local server token not kept in the keychain: {error}");
        }
        Ok(value)
    }

    /// The port the server listens on, if it runs.
    pub fn port(&self) -> Option<u16> {
        lock(&self.running).as_ref().map(|running| running.port)
    }

    /// Starts listening on 127.0.0.1:`port` (port 0 picks a free one, for
    /// tests) and returns the port. Already listening there: nothing
    /// changes. On another port: the running server stops first.
    pub async fn start(&self, port: u16, emit: Emit) -> Result<u16, String> {
        if port != 0 && self.port() == Some(port) {
            return Ok(port);
        }
        self.stop();
        self.token()?;
        let listener = tokio::net::TcpListener::bind(SocketAddr::from((Ipv4Addr::LOCALHOST, port)))
            .await
            .map_err(|error| match error.kind() {
                std::io::ErrorKind::AddrInUse => PORT_IN_USE.to_owned(),
                _ => BIND_FAILED.to_owned(),
            })?;
        let port = listener.local_addr().map_err(|e| e.to_string())?.port();
        let shared = Arc::new(Shared {
            port,
            token: self.token.clone(),
            emit,
            pending: self.pending.clone(),
        });
        let (shutdown, stopped) = oneshot::channel::<()>();
        tauri::async_runtime::spawn(async move {
            let served = axum::serve(listener, router(shared))
                .with_graceful_shutdown(async {
                    let _ = stopped.await;
                })
                .await;
            if let Err(error) = served {
                eprintln!("local server stopped: {error}");
            }
        });
        *lock(&self.running) = Some(Running { port, shutdown });
        Ok(port)
    }

    /// Stops the server; the requests waiting for the SPA get a 503.
    pub fn stop(&self) {
        if let Some(running) = lock(&self.running).take() {
            let _ = running.shutdown.send(());
        }
        self.pending.fail_all();
    }

    /// Delivers the SPA's answer to its request.
    pub fn respond(&self, answer: LocalAnswer) -> bool {
        self.pending.answer(answer)
    }
}

fn router(shared: Arc<Shared>) -> Router {
    Router::new()
        .fallback(handle)
        .layer(DefaultBodyLimit::max(MAX_BODY))
        .with_state(shared)
}

/// A token: 32 random bytes in lowercase hexadecimal.
pub fn new_token() -> Result<String, String> {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).map_err(|e| e.to_string())?;
    Ok(bytes.iter().map(|byte| format!("{byte:02x}")).collect())
}

/// Whether `value` looks like a token this module made.
pub fn is_token(value: &str) -> bool {
    value.len() == 64
        && value
            .bytes()
            .all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'))
}

/// Compares two secrets in a time that does not depend on where they differ.
pub fn same_secret(given: &[u8], expected: &[u8]) -> bool {
    if given.len() != expected.len() {
        return false;
    }
    given
        .iter()
        .zip(expected)
        .fold(0u8, |diff, (a, b)| diff | (a ^ b))
        == 0
}

/// Whether the `Host` header names this server: `127.0.0.1:<port>` or
/// `localhost:<port>`. Anything else may be a web page that made a
/// hostname of its own resolve to 127.0.0.1 (DNS rebinding).
pub fn is_local_host(host: Option<&str>, port: u16) -> bool {
    let Some(host) = host else { return false };
    let host = host.to_ascii_lowercase();
    [format!("127.0.0.1:{port}"), format!("localhost:{port}")].contains(&host)
}

/// Whether the `Authorization` header carries the token, as
/// `Bearer <token>` (the scheme in any case, RFC 9110). An empty token
/// never matches.
pub fn has_token(authorization: Option<&str>, token: &str) -> bool {
    let Some((scheme, given)) = authorization.and_then(|value| value.trim().split_once(' ')) else {
        return false;
    };
    scheme.eq_ignore_ascii_case("bearer")
        && !token.is_empty()
        && same_secret(given.trim().as_bytes(), token.as_bytes())
}

/// Why a request is refused before it reaches the SPA, if it is: a host
/// that is not this machine, a browser page (`Origin`), a missing or wrong
/// token. Pure, for tests.
pub fn refusal(headers: &HeaderMap, port: u16, token: &str) -> Option<(StatusCode, &'static str)> {
    let text = |name| {
        headers
            .get(name)
            .and_then(|value: &HeaderValue| value.to_str().ok())
    };
    if !is_local_host(text(header::HOST), port) {
        return Some((StatusCode::FORBIDDEN, "forbidden_host"));
    }
    if headers.contains_key(header::ORIGIN) {
        return Some((StatusCode::FORBIDDEN, "forbidden_origin"));
    }
    if !has_token(text(header::AUTHORIZATION), token) {
        return Some((StatusCode::UNAUTHORIZED, "unauthorized"));
    }
    None
}

/// A JSON error body: `{"error":{"code":…}}`.
pub fn error_body(code: &str) -> String {
    serde_json::json!({ "error": { "code": code } }).to_string()
}

fn json(status: StatusCode, body: String) -> Response {
    let mut response = (status, body).into_response();
    let headers = response.headers_mut();
    headers.insert(
        header::CONTENT_TYPE,
        HeaderValue::from_static("application/json; charset=utf-8"),
    );
    headers.insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    headers.insert(
        header::X_CONTENT_TYPE_OPTIONS,
        HeaderValue::from_static("nosniff"),
    );
    if status == StatusCode::UNAUTHORIZED {
        headers.insert(header::WWW_AUTHENTICATE, HeaderValue::from_static("Bearer"));
    }
    response
}

async fn handle(
    State(shared): State<Arc<Shared>>,
    method: Method,
    uri: Uri,
    headers: HeaderMap,
    body: Bytes,
) -> Response {
    let token = lock(&shared.token).clone().unwrap_or_default();
    if let Some((status, code)) = refusal(&headers, shared.port, &token) {
        return json(status, error_body(code));
    }
    let Ok(body) = String::from_utf8(body.to_vec()) else {
        return json(StatusCode::BAD_REQUEST, error_body("invalid_body"));
    };
    let (id, answer) = shared.pending.add();
    let request = LocalRequest {
        id,
        method: method.to_string(),
        path: uri.path().to_owned(),
        query: uri.query().unwrap_or_default().to_owned(),
        body,
    };
    if !(shared.emit)(request) {
        shared.pending.forget(id);
        return json(
            StatusCode::SERVICE_UNAVAILABLE,
            error_body("app_unavailable"),
        );
    }
    match tokio::time::timeout(ANSWER_TIMEOUT, answer).await {
        Ok(Ok(answer)) => {
            let status =
                StatusCode::from_u16(answer.status).unwrap_or(StatusCode::INTERNAL_SERVER_ERROR);
            json(status, answer.body)
        }
        _ => {
            shared.pending.forget(id);
            json(
                StatusCode::SERVICE_UNAVAILABLE,
                error_body("app_unavailable"),
            )
        }
    }
}

/// State of the server, as the SPA reads it.
#[derive(Debug, Serialize)]
pub struct LocalApiStatus {
    pub port: Option<u16>,
}

/// Starts the server on `port` (the settings' value); requests go to the
/// main window.
#[tauri::command]
pub async fn local_api_start<R: Runtime>(
    app: AppHandle<R>,
    api: tauri::State<'_, LocalApi>,
    port: u16,
) -> Result<LocalApiStatus, String> {
    if port < MIN_PORT {
        return Err(INVALID_PORT.into());
    }
    let emit: Emit = Arc::new(move |request| {
        app.emit_to(tray::MAIN_WINDOW, REQUEST_EVENT, request)
            .is_ok()
    });
    let port = api.start(port, emit).await?;
    Ok(LocalApiStatus { port: Some(port) })
}

/// Stops the server.
#[tauri::command]
pub fn local_api_stop(api: tauri::State<'_, LocalApi>) {
    api.stop();
}

/// The SPA's answer to a request (ignored once the request gave up).
#[tauri::command]
pub fn local_api_respond(api: tauri::State<'_, LocalApi>, answer: LocalAnswer) {
    api.respond(answer);
}

/// The token, for the settings.
#[tauri::command]
pub fn local_api_token(api: tauri::State<'_, LocalApi>) -> Result<String, String> {
    api.token()
}

/// A new token; a running server checks it from the next request on.
#[tauri::command]
pub fn local_api_new_token(api: tauri::State<'_, LocalApi>) -> Result<String, String> {
    api.regenerate_token()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex as StdMutex;

    /// A store in memory.
    #[derive(Clone, Default)]
    struct MemoryStore(Arc<StdMutex<Option<String>>>);

    impl SecretStore for MemoryStore {
        fn load(&self) -> Option<String> {
            self.0.lock().unwrap().clone()
        }
        fn save(&self, secret: &str) -> Result<(), String> {
            *self.0.lock().unwrap() = Some(secret.to_owned());
            Ok(())
        }
        fn clear(&self) -> Result<(), String> {
            *self.0.lock().unwrap() = None;
            Ok(())
        }
    }

    const TOKEN: &str = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

    fn headers(pairs: &[(&'static str, &str)]) -> HeaderMap {
        pairs
            .iter()
            .map(|(name, value)| {
                (
                    header::HeaderName::from_static(name),
                    HeaderValue::from_str(value).unwrap(),
                )
            })
            .collect()
    }

    #[test]
    fn a_new_token_is_64_hexadecimal_characters() {
        let token = new_token().unwrap();

        assert!(is_token(&token));
        assert_ne!(token, new_token().unwrap());
    }

    #[test]
    fn only_tokens_this_module_makes_are_tokens() {
        assert!(is_token(TOKEN));
        assert!(!is_token("short"));
        assert!(!is_token(&TOKEN.to_uppercase()));
    }

    #[test]
    fn compares_secrets_byte_for_byte() {
        assert!(same_secret(b"abc", b"abc"));
        assert!(!same_secret(b"abd", b"abc"));
        assert!(!same_secret(b"ab", b"abc"));
    }

    #[test]
    fn accepts_the_loopback_hosts_with_the_port() {
        assert!(is_local_host(Some("127.0.0.1:4000"), 4000));
        assert!(is_local_host(Some("LOCALHOST:4000"), 4000));
    }

    #[test]
    fn refuses_other_hosts_and_ports() {
        assert!(!is_local_host(Some("evil.test:4000"), 4000));
        assert!(!is_local_host(Some("127.0.0.1:4001"), 4000));
        assert!(!is_local_host(Some("127.0.0.1"), 4000));
        assert!(!is_local_host(None, 4000));
    }

    #[test]
    fn reads_the_bearer_token() {
        assert!(has_token(Some(&format!("Bearer {TOKEN}")), TOKEN));
        assert!(!has_token(Some(TOKEN), TOKEN));
        assert!(!has_token(Some("Bearer wrong"), TOKEN));
        assert!(!has_token(Some(&format!("Basic {TOKEN}")), TOKEN));
        assert!(!has_token(None, TOKEN));
    }

    #[test]
    fn reads_the_bearer_scheme_in_any_case() {
        assert!(has_token(Some(&format!("bearer {TOKEN}")), TOKEN));
        assert!(has_token(Some(&format!("BEARER {TOKEN}")), TOKEN));
    }

    #[test]
    fn an_empty_token_never_matches() {
        assert!(!has_token(Some("Bearer "), ""));
        assert!(!has_token(Some("Bearer  "), ""));
    }

    #[test]
    fn lets_a_script_request_through() {
        let auth = format!("Bearer {TOKEN}");
        let request = headers(&[("host", "127.0.0.1:4000"), ("authorization", &auth)]);

        assert_eq!(refusal(&request, 4000, TOKEN), None);
    }

    #[test]
    fn refuses_a_browser_page() {
        let auth = format!("Bearer {TOKEN}");
        let request = headers(&[
            ("host", "127.0.0.1:4000"),
            ("authorization", &auth),
            ("origin", "https://evil.test"),
        ]);

        assert_eq!(
            refusal(&request, 4000, TOKEN),
            Some((StatusCode::FORBIDDEN, "forbidden_origin"))
        );
    }

    #[test]
    fn refuses_a_foreign_host_before_the_token() {
        let request = headers(&[("host", "evil.test:4000")]);

        assert_eq!(
            refusal(&request, 4000, TOKEN),
            Some((StatusCode::FORBIDDEN, "forbidden_host"))
        );
    }

    #[test]
    fn refuses_a_request_without_the_token() {
        let request = headers(&[("host", "localhost:4000")]);

        assert_eq!(
            refusal(&request, 4000, TOKEN),
            Some((StatusCode::UNAUTHORIZED, "unauthorized"))
        );
    }

    #[test]
    fn keeps_the_token_in_the_store() {
        let store = MemoryStore::default();
        let token = LocalApi::new(Box::new(store.clone())).token().unwrap();

        assert_eq!(store.load(), Some(token.clone()));
        assert_eq!(LocalApi::new(Box::new(store)).token().unwrap(), token);
    }

    #[test]
    fn replaces_an_unreadable_saved_token() {
        let store = MemoryStore::default();
        store.save("garbage").unwrap();

        let token = LocalApi::new(Box::new(store.clone())).token().unwrap();

        assert!(is_token(&token));
        assert_eq!(store.load(), Some(token));
    }

    #[test]
    fn a_new_token_replaces_the_old_one() {
        let store = MemoryStore::default();
        let api = LocalApi::new(Box::new(store.clone()));
        let old = api.token().unwrap();

        let new = api.regenerate_token().unwrap();

        assert_ne!(old, new);
        assert_eq!(api.token().unwrap(), new);
        assert_eq!(store.load(), Some(new));
    }

    /// A server whose "SPA" answers each request with its own description.
    async fn echo_server() -> (Arc<LocalApi>, u16, String) {
        let api = Arc::new(LocalApi::new(Box::new(MemoryStore::default())));
        let answering = api.clone();
        let emit: Emit = Arc::new(move |request: LocalRequest| {
            let api = answering.clone();
            tokio::spawn(async move {
                let body = serde_json::to_string(&request).unwrap();
                api.respond(LocalAnswer {
                    id: request.id,
                    status: 201,
                    body,
                });
            });
            true
        });
        let port = api.start(0, emit).await.unwrap();
        let token = api.token().unwrap();
        (api, port, token)
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn relays_a_request_to_the_app_and_its_answer_back() {
        let (api, port, token) = echo_server().await;

        let response = reqwest::Client::new()
            .post(format!("http://127.0.0.1:{port}/v1/notes?limit=2"))
            .bearer_auth(&token)
            .body(r#"{"title":"Hi"}"#)
            .send()
            .await
            .unwrap();

        assert_eq!(response.status(), 201);
        assert_eq!(response.headers()["cache-control"], "no-store");
        let echoed: serde_json::Value =
            serde_json::from_str(&response.text().await.unwrap()).unwrap();
        assert_eq!(echoed["method"], "POST");
        assert_eq!(echoed["path"], "/v1/notes");
        assert_eq!(echoed["query"], "limit=2");
        assert_eq!(echoed["body"], r#"{"title":"Hi"}"#);
        api.stop();
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn refuses_a_wrong_token_over_http() {
        let (api, port, _token) = echo_server().await;

        let response = reqwest::Client::new()
            .get(format!("http://127.0.0.1:{port}/v1/notes"))
            .bearer_auth("wrong")
            .send()
            .await
            .unwrap();

        assert_eq!(response.status(), 401);
        assert_eq!(response.text().await.unwrap(), error_body("unauthorized"));
        api.stop();
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn answers_503_when_the_app_cannot_be_reached() {
        let api = LocalApi::new(Box::new(MemoryStore::default()));
        let port = api.start(0, Arc::new(|_| false)).await.unwrap();

        let response = reqwest::Client::new()
            .get(format!("http://127.0.0.1:{port}/v1/notes"))
            .bearer_auth(api.token().unwrap())
            .send()
            .await
            .unwrap();

        assert_eq!(response.status(), 503);
        api.stop();
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn a_waiting_request_ends_when_the_server_stops() {
        let api = Arc::new(LocalApi::new(Box::new(MemoryStore::default())));
        let port = api.start(0, Arc::new(|_| true)).await.unwrap();
        let token = api.token().unwrap();
        let stopping = api.clone();
        tokio::spawn(async move {
            tokio::time::sleep(Duration::from_millis(200)).await;
            stopping.pending.fail_all();
        });

        let response = reqwest::Client::new()
            .get(format!("http://127.0.0.1:{port}/v1/notes"))
            .bearer_auth(token)
            .send()
            .await
            .unwrap();

        assert_eq!(response.status(), 503);
        api.stop();
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn reports_a_port_in_use() {
        let taken = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = taken.local_addr().unwrap().port();
        let api = LocalApi::new(Box::new(MemoryStore::default()));

        let started = api.start(port, Arc::new(|_| true)).await;

        assert_eq!(started, Err(PORT_IN_USE.to_owned()));
        assert_eq!(api.port(), None);
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn stopping_frees_the_port() {
        let api = LocalApi::new(Box::new(MemoryStore::default()));
        let port = api.start(0, Arc::new(|_| true)).await.unwrap();

        api.stop();
        tokio::time::sleep(Duration::from_millis(100)).await;

        assert_eq!(api.port(), None);
        assert!(tokio::net::TcpListener::bind(("127.0.0.1", port))
            .await
            .is_ok());
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn starting_again_on_the_same_port_keeps_the_server() {
        let (api, port, token) = echo_server().await;

        let again = api.start(port, Arc::new(|_| false)).await;

        assert_eq!(again, Ok(port));
        let response = reqwest::Client::new()
            .get(format!("http://127.0.0.1:{port}/v1/notes"))
            .bearer_auth(token)
            .send()
            .await
            .unwrap();
        assert_eq!(response.status(), 201);
        api.stop();
    }

    #[tokio::test(flavor = "multi_thread")]
    async fn a_new_token_counts_at_once_without_a_restart() {
        let (api, port, old) = echo_server().await;

        let new = api.regenerate_token().unwrap();

        let get = |token: String| {
            reqwest::Client::new()
                .get(format!("http://127.0.0.1:{port}/v1/notes"))
                .bearer_auth(token)
                .send()
        };
        assert_eq!(api.port(), Some(port));
        assert_eq!(get(new).await.unwrap().status(), 201);
        assert_eq!(get(old).await.unwrap().status(), 401);
        api.stop();
    }
}
