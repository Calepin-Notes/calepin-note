//! The SPA's requests to its server (issue #113), sent from the native side
//! with a cookie jar the webview never sees (`session_jar`).
//!
//! The SPA calls the `api_fetch` command (`web/src/api/native_fetch.ts`)
//! with one binary message: a 4-byte big-endian length, the request's JSON
//! description (method, path, headers, channel), then its body as is. The
//! command answers the head of the response (status, headers) as soon as the
//! server sent it; the body follows on the request's channel, chunk by chunk
//! as raw bytes (so a long-lived event stream works), then an end message.
//! `api_fetch_cancel` stops a request or its body (the SPA aborted it, or
//! cancelled the body); a page that reloads or a window that closes stops
//! all of its own.
//!
//! Only the server the app is built for can be reached: the SPA gives a
//! path, never a URL, and redirects are not followed. The answers keep no
//! `Set-Cookie` header except the CSRF token's, which the SPA must read.
//! The AI assistant's calls to its provider (`provider_api`) share the
//! client and the running requests, not the cookies.

use std::collections::HashMap;
#[cfg(desktop)]
use std::path::Path;
use std::str::FromStr;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use reqwest::header::{HeaderMap, HeaderName, HeaderValue, COOKIE, SET_COOKIE};
use reqwest::{redirect, Client, Method, RequestBuilder, Url};
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use tauri::ipc::{Channel, InvokeBody, InvokeResponseBody, JavaScriptChannelId};
use tauri::{Runtime, Webview};
use tokio::sync::oneshot;

use crate::session_jar::{SecretStore, SessionJar};

/// The one cookie of the answers the SPA receives: it sends its value back
/// in the `X-XSRF-TOKEN` header.
const XSRF_COOKIE: &str = "XSRF-TOKEN";

/// Name of the file the HTTP plugin of earlier versions kept its cookie jar
/// in, the session cookie included, in the app's cache directory.
#[cfg(desktop)]
pub const LEGACY_COOKIE_FILE: &str = ".cookies";

/// Request headers the SPA may not set: the jar and the client own them.
pub const OWNED_REQUEST_HEADERS: [&str; 5] =
    ["cookie", "host", "content-length", "connection", "origin"];

/// How long a connection may take to open: a server or a local model that
/// never answers fails as unreachable instead of hanging. A streamed answer
/// itself has no time limit.
const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);

/// Error of a request the SPA gave up before the server answered.
pub const ABORTED: &str = "aborted";

/// A running request: the label of the webview that sent it and the id of
/// the channel its body goes to.
#[derive(Clone, Debug, Eq, Hash, PartialEq)]
pub struct StreamKey(pub String, pub u32);

/// A request as the SPA describes it.
#[derive(Debug, Deserialize, PartialEq)]
pub struct RequestHead {
    pub method: String,
    pub path: String,
    /// The channel the body of the answer goes to (`__CHANNEL__:<id>`).
    #[serde(default)]
    pub channel: String,
    #[serde(default)]
    pub headers: Vec<(String, String)>,
}

/// An answer as the SPA receives it.
#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ResponseHead {
    pub status: u16,
    pub status_text: String,
    pub headers: Vec<(String, String)>,
}

/// Splits a framed message into its JSON head, of any shape, and its body.
pub fn decode_frame<T: DeserializeOwned>(message: &[u8]) -> Result<(T, &[u8]), String> {
    let (length, rest) = message
        .split_first_chunk::<4>()
        .ok_or("message too short")?;
    let length = u32::from_be_bytes(*length) as usize;
    if rest.len() < length {
        return Err("truncated message".into());
    }
    let (head, body) = rest.split_at(length);
    let head =
        serde_json::from_slice(head).map_err(|error| format!("bad request head: {error}"))?;
    Ok((head, body))
}

/// Splits a framed message into its JSON head and its body.
pub fn decode_request(message: &[u8]) -> Result<(RequestHead, &[u8]), String> {
    decode_frame(message)
}

/// URL of `path` on the server, refused when it would leave it.
pub fn target_url(origin: &Url, path: &str) -> Result<Url, String> {
    if !path.starts_with('/') || path.starts_with("//") || path.contains('\\') {
        return Err(format!("not a server path: {path}"));
    }
    let url = origin.join(path).map_err(|error| error.to_string())?;
    if url.origin() != origin.origin() {
        return Err(format!("not a server path: {path}"));
    }
    Ok(url)
}

/// The SPA's headers, without the ones the native side owns.
pub fn request_headers(headers: &[(String, String)]) -> Result<HeaderMap, String> {
    let mut map = HeaderMap::new();
    for (name, value) in headers {
        let name = HeaderName::from_bytes(name.as_bytes()).map_err(|error| error.to_string())?;
        if OWNED_REQUEST_HEADERS.contains(&name.as_str()) {
            continue;
        }
        let value = HeaderValue::from_str(value).map_err(|error| error.to_string())?;
        map.append(name, value);
    }
    Ok(map)
}

/// Whether a `Set-Cookie` header sets the CSRF cookie.
fn is_xsrf_cookie(header: &str) -> bool {
    header
        .split_once('=')
        .is_some_and(|(name, _)| name.trim() == XSRF_COOKIE)
}

/// The answer's headers for the SPA: every `Set-Cookie` but the CSRF
/// token's is kept on the native side.
pub fn response_headers(headers: &HeaderMap) -> Vec<(String, String)> {
    headers
        .iter()
        .filter_map(|(name, value)| {
            let value = value.to_str().ok()?;
            if name == SET_COOKIE && !is_xsrf_cookie(value) {
                return None;
            }
            Some((name.as_str().to_owned(), value.to_owned()))
        })
        .collect()
}

/// The client of the server, managed by the app.
pub struct ServerApi {
    origin: Url,
    client: Client,
    jar: SessionJar,
    streams: Arc<Mutex<HashMap<StreamKey, oneshot::Sender<()>>>>,
}

impl ServerApi {
    /// The client of `origin`, its cookies kept in `store`.
    pub fn new(
        origin: &str,
        user_agent: &str,
        store: Box<dyn SecretStore>,
    ) -> Result<Self, String> {
        let origin =
            Url::parse(origin).map_err(|error| format!("bad server URL {origin}: {error}"))?;
        let client = Client::builder()
            .redirect(redirect::Policy::none())
            .connect_timeout(CONNECT_TIMEOUT)
            .user_agent(user_agent)
            .build()
            .map_err(|error| error.to_string())?;
        Ok(Self {
            origin,
            client,
            jar: SessionJar::load(store),
            streams: Arc::default(),
        })
    }

    /// The request of a framed message, the session cookie attached.
    fn request(&self, message: &[u8]) -> Result<(RequestHead, Url, RequestBuilder), String> {
        let (head, body) = decode_request(message)?;
        let url = target_url(&self.origin, &head.path)?;
        let method =
            Method::from_bytes(head.method.as_bytes()).map_err(|error| error.to_string())?;
        let mut headers = request_headers(&head.headers)?;
        if let Some(cookies) = self.jar.request_header(&url) {
            let value = HeaderValue::from_str(&cookies).map_err(|e| e.to_string())?;
            headers.insert(COOKIE, value);
        }
        let mut request = self.client.request(method, url.clone()).headers(headers);
        if !body.is_empty() {
            request = request.body(body.to_vec());
        }
        Ok((head, url, request))
    }

    /// Sends a framed request; returns the head of the answer once the
    /// server sent it, while its body goes to `sink` chunk by chunk, as it
    /// arrives (a long-lived stream included). [`ServerApi::cancel`] with
    /// the same `key` stops the request, or its body, at any time.
    pub async fn fetch(
        &self,
        message: &[u8],
        key: StreamKey,
        sink: impl Fn(BodyEvent) + Send + 'static,
    ) -> Result<ResponseHead, String> {
        let (_, url, request) = self.request(message)?;
        self.send(request, key, sink, |response| {
            self.jar.store_response(
                &url,
                response
                    .headers()
                    .get_all(SET_COOKIE)
                    .iter()
                    .filter_map(|value| value.to_str().ok()),
            );
            response_headers(response.headers())
        })
        .await
    }

    /// The client requests leave with: no redirect followed, a connection
    /// timeout, the app's user agent.
    pub fn client(&self) -> &Client {
        &self.client
    }

    /// Sends `request` under `key` (so [`ServerApi::cancel`] stops it) and
    /// returns the head of its answer, the headers chosen by `headers_of`;
    /// the body goes to `sink` as it arrives.
    pub async fn send(
        &self,
        request: RequestBuilder,
        key: StreamKey,
        sink: impl Fn(BodyEvent) + Send + 'static,
        headers_of: impl FnOnce(&reqwest::Response) -> Vec<(String, String)>,
    ) -> Result<ResponseHead, String> {
        let (cancel, mut cancelled) = oneshot::channel();
        if let Some(previous) = self.lock_streams().insert(key.clone(), cancel) {
            let _ = previous.send(());
        }
        let sent = tokio::select! {
            sent = request.send() => sent,
            _ = &mut cancelled => return Err(ABORTED.into()),
        };
        let response = match sent {
            Ok(response) => response,
            Err(error) => {
                self.lock_streams().remove(&key);
                return Err(error.to_string());
            }
        };
        let status = response.status();
        let head = ResponseHead {
            status: status.as_u16(),
            status_text: status.canonical_reason().unwrap_or("").to_owned(),
            headers: headers_of(&response),
        };
        let streams = self.streams.clone();
        tauri::async_runtime::spawn(async move {
            forward_body(response, cancelled, sink).await;
            streams.lock().expect("streams poisoned").remove(&key);
        });
        Ok(head)
    }

    /// Stops the request (or the body) sent under `key`, if still running.
    pub fn cancel(&self, key: &StreamKey) {
        if let Some(cancel) = self.lock_streams().remove(key) {
            let _ = cancel.send(());
        }
    }

    /// Stops every request of a webview (its page reloaded, its window closed).
    pub fn cancel_webview(&self, label: &str) {
        let mut streams = self.lock_streams();
        let keys: Vec<StreamKey> = streams
            .keys()
            .filter(|key| key.0 == label)
            .cloned()
            .collect();
        for key in keys {
            if let Some(cancel) = streams.remove(&key) {
                let _ = cancel.send(());
            }
        }
    }

    /// Number of requests or bodies still running (tests).
    #[cfg(test)]
    pub fn running(&self) -> usize {
        self.lock_streams().len()
    }

    fn lock_streams(&self) -> std::sync::MutexGuard<'_, HashMap<StreamKey, oneshot::Sender<()>>> {
        self.streams.lock().expect("streams poisoned")
    }

    /// Saves the cookies for the next launch (on exit, or when a phone
    /// suspends the app).
    pub fn flush(&self) {
        self.jar.flush();
    }
}

/// Sends the body to `sink` as it arrives, until its end, a failure or a
/// cancellation (then nothing more is sent: the SPA already gave up).
async fn forward_body(
    mut response: reqwest::Response,
    mut cancelled: oneshot::Receiver<()>,
    sink: impl Fn(BodyEvent),
) {
    loop {
        let chunk = tokio::select! {
            chunk = response.chunk() => chunk,
            _ = &mut cancelled => return,
        };
        match chunk {
            Ok(Some(bytes)) => sink(BodyEvent::Data(bytes.to_vec())),
            Ok(None) => return sink(BodyEvent::End),
            Err(error) => return sink(BodyEvent::Error(error.to_string())),
        }
    }
}

/// What the SPA receives on the channel of a request, in order.
#[derive(Debug, PartialEq)]
pub enum BodyEvent {
    /// A piece of the body (an `ArrayBuffer` in JavaScript).
    Data(Vec<u8>),
    /// The body is complete.
    End,
    /// The body broke off (connection lost).
    Error(String),
}

impl BodyEvent {
    /// The channel message: raw bytes for data, JSON for the end.
    pub fn into_message(self) -> InvokeResponseBody {
        match self {
            Self::Data(bytes) => InvokeResponseBody::Raw(bytes),
            Self::End => InvokeResponseBody::Json(r#"{"end":true}"#.to_owned()),
            Self::Error(error) => {
                InvokeResponseBody::Json(serde_json::json!({ "error": error }).to_string())
            }
        }
    }
}

/// The message of a request, raw bytes or (`postMessage` fallback) a JSON array.
pub fn message_of(request: &tauri::ipc::Request<'_>) -> Result<Vec<u8>, String> {
    match request.body() {
        InvokeBody::Raw(bytes) => Ok(bytes.clone()),
        InvokeBody::Json(value) => {
            serde_json::from_value::<Vec<u8>>(value.clone()).map_err(|error| error.to_string())
        }
    }
}

/// The request of the SPA to its server: a framed message in, the head of
/// the answer out; the body follows on the request's channel.
#[tauri::command]
pub async fn api_fetch<R: Runtime>(
    webview: Webview<R>,
    request: tauri::ipc::Request<'_>,
    api: tauri::State<'_, ServerApi>,
) -> Result<ResponseHead, String> {
    let message = message_of(&request)?;
    let (head, _) = decode_request(&message)?;
    let channel_id =
        JavaScriptChannelId::from_str(&head.channel).map_err(|error| error.to_owned())?;
    let channel: Channel<InvokeResponseBody> = channel_id.channel_on(webview.clone());
    let key = StreamKey(webview.label().to_owned(), channel.id());
    api.fetch(&message, key, move |event| {
        let _ = channel.send(event.into_message());
    })
    .await
}

/// The SPA gave up a request (aborted, or its body cancelled).
#[tauri::command]
pub fn api_fetch_cancel<R: Runtime>(
    webview: Webview<R>,
    channel: u32,
    api: tauri::State<'_, ServerApi>,
) {
    api.cancel(&StreamKey(webview.label().to_owned(), channel));
}

/// Deletes the plain cookie file earlier versions left in `cache_dir`.
#[cfg(desktop)]
pub fn remove_legacy_cookie_file(cache_dir: &Path) {
    match std::fs::remove_file(cache_dir.join(LEGACY_COOKIE_FILE)) {
        Ok(()) => {}
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
        Err(error) => eprintln!("could not delete the old cookie file: {error}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::session_jar::NoStore;
    use std::io::{BufRead, BufReader, Read, Write};
    use std::net::{TcpListener, TcpStream};
    use std::sync::mpsc;
    use std::thread;
    use std::time::Duration;
    use tauri::async_runtime::block_on;

    fn origin() -> Url {
        Url::parse("https://notes.example.test").unwrap()
    }

    fn frame(head: &str, body: &[u8]) -> Vec<u8> {
        let mut message = (head.len() as u32).to_be_bytes().to_vec();
        message.extend_from_slice(head.as_bytes());
        message.extend_from_slice(body);
        message
    }

    #[test]
    fn decodes_a_framed_request() {
        let message = frame(
            r#"{"method":"PUT","path":"/api/attachments/a","headers":[["Accept","application/json"]]}"#,
            &[0, 1, 2],
        );

        let (head, body) = decode_request(&message).unwrap();

        assert_eq!(head.method, "PUT");
        assert_eq!(head.path, "/api/attachments/a");
        assert_eq!(
            head.headers,
            vec![("Accept".to_owned(), "application/json".to_owned())]
        );
        assert_eq!(body, &[0, 1, 2]);
    }

    #[test]
    fn refuses_a_truncated_request() {
        let mut message = frame(r#"{"method":"GET","path":"/"}"#, &[]);
        message.truncate(10);

        assert!(decode_request(&message).is_err());
        assert!(decode_request(&[0, 0]).is_err());
    }

    #[test]
    fn joins_a_path_to_the_server() {
        let url = target_url(&origin(), "/api/sync/pull?since=1").unwrap();

        assert_eq!(
            url.as_str(),
            "https://notes.example.test/api/sync/pull?since=1"
        );
    }

    #[test]
    fn refuses_to_leave_the_server() {
        for path in [
            "https://elsewhere.example.test/api",
            "//elsewhere.example.test/api",
            "/\\elsewhere.example.test",
            "api/auth/me",
            "",
        ] {
            assert!(target_url(&origin(), path).is_err(), "{path}");
        }
    }

    #[test]
    fn drops_the_headers_the_native_side_owns() {
        let headers = request_headers(&[
            ("Cookie".into(), "stolen=1".into()),
            ("Origin".into(), "https://evil.test".into()),
            ("X-XSRF-TOKEN".into(), "t".into()),
        ])
        .unwrap();

        assert!(headers.get(COOKIE).is_none());
        assert!(headers.get("origin").is_none());
        assert_eq!(headers.get("x-xsrf-token").unwrap(), "t");
    }

    #[test]
    fn keeps_every_cookie_but_the_csrf_token_from_the_spa() {
        let mut headers = HeaderMap::new();
        headers.append(
            SET_COOKIE,
            HeaderValue::from_static("app-session=s; HttpOnly"),
        );
        headers.append(SET_COOKIE, HeaderValue::from_static("XSRF-TOKEN=t; Path=/"));
        headers.append("content-type", HeaderValue::from_static("application/json"));

        let forwarded = response_headers(&headers);

        assert_eq!(
            forwarded,
            vec![
                ("set-cookie".to_owned(), "XSRF-TOKEN=t; Path=/".to_owned()),
                ("content-type".to_owned(), "application/json".to_owned()),
            ]
        );
    }

    /// The sync engine waits what a 429 asks for (issue #16).
    #[test]
    fn forwards_the_wait_a_refusal_asks_for() {
        let mut headers = HeaderMap::new();
        headers.append("retry-after", HeaderValue::from_static("42"));

        assert_eq!(
            response_headers(&headers),
            vec![("retry-after".to_owned(), "42".to_owned())]
        );
    }

    #[test]
    fn removes_the_legacy_cookie_file() {
        let dir = std::env::temp_dir().join(format!("server-api-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join(LEGACY_COOKIE_FILE), "[]").unwrap();

        remove_legacy_cookie_file(&dir);
        remove_legacy_cookie_file(&dir);

        assert!(!dir.join(LEGACY_COOKIE_FILE).exists());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    /// A local HTTP server: each connection is read up to the end of its
    /// request (reported on the returned receiver), then handed to the next
    /// of `handlers`, which writes the answer.
    fn serve(handlers: Vec<Box<dyn FnOnce(TcpStream) + Send>>) -> (String, mpsc::Receiver<String>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let origin = format!("http://{}", listener.local_addr().unwrap());
        let (sent, received) = mpsc::channel();
        thread::spawn(move || {
            for handler in handlers {
                let (stream, _) = listener.accept().unwrap();
                sent.send(read_request(&stream)).unwrap();
                handler(stream);
            }
        });
        (origin, received)
    }

    fn read_request(stream: &TcpStream) -> String {
        let mut reader = BufReader::new(stream.try_clone().unwrap());
        let mut request = String::new();
        let mut length = 0;
        loop {
            let mut line = String::new();
            reader.read_line(&mut line).unwrap();
            if let Some(value) = line.to_ascii_lowercase().strip_prefix("content-length:") {
                length = value.trim().parse().unwrap();
            }
            request.push_str(&line);
            if line == "\r\n" {
                break;
            }
        }
        let mut body = vec![0; length];
        reader.read_exact(&mut body).unwrap();
        request + &String::from_utf8_lossy(&body)
    }

    /// A handler writing a whole answer, then closing the connection.
    fn answer(raw: &'static [u8]) -> Box<dyn FnOnce(TcpStream) + Send> {
        Box::new(move |mut stream| stream.write_all(raw).unwrap())
    }

    fn get(path: &str) -> Vec<u8> {
        frame(
            &format!(r#"{{"method":"GET","path":"{path}","channel":"__CHANNEL__:1"}}"#),
            &[],
        )
    }

    fn key(n: u32) -> StreamKey {
        StreamKey("main".into(), n)
    }

    /// A sink collecting the body events, and what it collected.
    fn collector() -> (
        impl Fn(BodyEvent) + Send + 'static,
        mpsc::Receiver<BodyEvent>,
    ) {
        let (sent, received) = mpsc::channel();
        (move |event| sent.send(event).unwrap(), received)
    }

    /// The whole body a collector received, once it ended.
    fn body(events: &mpsc::Receiver<BodyEvent>) -> Vec<u8> {
        let mut body = Vec::new();
        loop {
            match events.recv_timeout(Duration::from_secs(5)).unwrap() {
                BodyEvent::Data(bytes) => body.extend(bytes),
                BodyEvent::End => return body,
                BodyEvent::Error(error) => panic!("{error}"),
            }
        }
    }

    #[test]
    fn sends_the_session_cookie_back_without_showing_it_to_the_spa() {
        let (origin, requests) = serve(vec![
            answer(b"HTTP/1.1 200 OK\r\nSet-Cookie: app-session=s1; Path=/; HttpOnly\r\nSet-Cookie: XSRF-TOKEN=t; Path=/\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{}"),
            answer(b"HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n"),
        ]);
        let api = ServerApi::new(&origin, "test", Box::new(NoStore)).unwrap();
        let (sink, events) = collector();

        let first = block_on(api.fetch(&get("/api/auth/me"), key(1), sink)).unwrap();
        let push = frame(
            r#"{"method":"POST","path":"/api/sync/push","headers":[["Content-Type","application/json"]],"channel":"__CHANNEL__:2"}"#,
            b"{\"a\":1}",
        );
        let second = block_on(api.fetch(&push, key(2), |_| {})).unwrap();

        assert_eq!(first.status, 200);
        assert_eq!(body(&events), b"{}");
        let cookies: Vec<&str> = first
            .headers
            .iter()
            .filter(|(name, _)| name == "set-cookie")
            .map(|(_, value)| value.as_str())
            .collect();
        assert_eq!(cookies, vec!["XSRF-TOKEN=t; Path=/"]);
        assert_eq!(second.status, 204);
        requests.recv().unwrap();
        let push = requests.recv().unwrap();
        assert!(push.starts_with("POST /api/sync/push HTTP/1.1"));
        assert!(push.contains("app-session=s1"));
        assert!(push.ends_with("{\"a\":1}"));
    }

    #[test]
    fn passes_binary_bodies_through_untouched() {
        let (origin, _requests) = serve(vec![answer(
            b"HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Length: 4\r\nConnection: close\r\n\r\n\x00\x01\x02\xff",
        )]);
        let api = ServerApi::new(&origin, "test", Box::new(NoStore)).unwrap();
        let (sink, events) = collector();

        block_on(api.fetch(&get("/api/attachments/a"), key(1), sink)).unwrap();

        assert_eq!(body(&events), vec![0, 1, 2, 255]);
    }

    #[test]
    fn does_not_follow_a_redirect_away_from_the_server() {
        let (origin, _requests) = serve(vec![answer(
            b"HTTP/1.1 302 Found\r\nLocation: https://elsewhere.example.test/\r\nContent-Length: 0\r\nConnection: close\r\n\r\n",
        )]);
        let api = ServerApi::new(&origin, "test", Box::new(NoStore)).unwrap();

        let head = block_on(api.fetch(&get("/api/auth/me"), key(1), |_| {})).unwrap();

        assert_eq!(head.status, 302);
    }

    #[test]
    fn rejects_a_server_that_cannot_be_reached() {
        let origin = {
            let listener = TcpListener::bind("127.0.0.1:0").unwrap();
            format!("http://{}", listener.local_addr().unwrap())
        };
        let api = ServerApi::new(&origin, "test", Box::new(NoStore)).unwrap();

        assert!(block_on(api.fetch(&get("/api/auth/me"), key(1), |_| {})).is_err());
        assert_eq!(api.running(), 0);
    }

    /// A handler opening an event stream: one event, then the connection
    /// stays open until the client leaves; reports when it did.
    fn event_stream(closed: mpsc::Sender<()>) -> Box<dyn FnOnce(TcpStream) + Send> {
        Box::new(move |mut stream| {
            stream
                .write_all(b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nTransfer-Encoding: chunked\r\n\r\n9\r\ndata: 1\n\n\r\n")
                .unwrap();
            stream.flush().unwrap();
            let mut rest = [0; 64];
            // Blocks while the client keeps the connection: 0 bytes (or an error) once it left.
            while matches!(stream.read(&mut rest), Ok(n) if n > 0) {}
            closed.send(()).unwrap();
        })
    }

    #[test]
    fn streams_a_long_lived_body_as_it_arrives_until_cancelled() {
        let (closed, client_left) = mpsc::channel();
        let (origin, _requests) = serve(vec![event_stream(closed)]);
        let api = ServerApi::new(&origin, "test", Box::new(NoStore)).unwrap();
        let (sink, events) = collector();

        let head = block_on(api.fetch(&get("/__transmit/events"), key(7), sink)).unwrap();
        let first = events.recv_timeout(Duration::from_secs(5)).unwrap();
        api.cancel(&key(7));

        assert_eq!(head.status, 200);
        assert_eq!(first, BodyEvent::Data(b"data: 1\n\n".to_vec()));
        client_left.recv_timeout(Duration::from_secs(5)).unwrap();
        assert!(events.recv_timeout(Duration::from_millis(200)).is_err());
        assert_eq!(api.running(), 0);
    }

    #[test]
    fn stops_the_streams_of_a_webview_that_reloads() {
        let (closed, client_left) = mpsc::channel();
        let (origin, _requests) = serve(vec![event_stream(closed)]);
        let api = ServerApi::new(&origin, "test", Box::new(NoStore)).unwrap();
        let (sink, events) = collector();
        block_on(api.fetch(&get("/__transmit/events"), key(1), sink)).unwrap();
        events.recv_timeout(Duration::from_secs(5)).unwrap();

        api.cancel_webview("note-a");
        assert_eq!(api.running(), 1);
        api.cancel_webview("main");

        client_left.recv_timeout(Duration::from_secs(5)).unwrap();
        assert_eq!(api.running(), 0);
    }

    #[test]
    fn aborts_a_request_the_server_has_not_answered() {
        let (release, released) = mpsc::channel::<()>();
        let (origin, requests) = serve(vec![Box::new(move |_stream| {
            released.recv().ok();
        })]);
        let api = Arc::new(ServerApi::new(&origin, "test", Box::new(NoStore)).unwrap());
        let pending = {
            let api = api.clone();
            thread::spawn(move || block_on(api.fetch(&get("/api/sync/pull"), key(3), |_| {})))
        };
        requests.recv_timeout(Duration::from_secs(5)).unwrap();

        api.cancel(&key(3));

        assert_eq!(pending.join().unwrap(), Err(ABORTED.to_owned()));
        assert_eq!(api.running(), 0);
        release.send(()).unwrap();
    }

    #[test]
    fn tells_the_spa_the_end_and_failures_of_a_body() {
        assert!(
            matches!(BodyEvent::Data(vec![1]).into_message(), InvokeResponseBody::Raw(bytes) if bytes == vec![1])
        );
        assert!(
            matches!(BodyEvent::End.into_message(), InvokeResponseBody::Json(json) if json == r#"{"end":true}"#)
        );
        assert!(
            matches!(BodyEvent::Error("lost".into()).into_message(), InvokeResponseBody::Json(json) if json == r#"{"error":"lost"}"#)
        );
    }
}
