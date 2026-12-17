//! The AI assistant's calls to the user's provider (issue #136), sent from
//! the native side: a provider that sends no CORS headers (a local model,
//! an address of the user's own) cannot be reached from the webview, and
//! the webview's Content Security Policy allows no provider at all.
//!
//! The SPA calls `assistant_fetch` (`web/src/api/native_fetch.ts`) with the
//! same framed message as `api_fetch`, its head naming a full URL instead
//! of a path. The answer comes back the same way: the head, then the body
//! on the request's channel as it streams in; `api_fetch_cancel` stops it.
//!
//! Only an address the settings accept can be reached: HTTPS, or plain
//! HTTP on this very device (a local model), never with credentials in the
//! URL; GET and POST only. No cookie goes out or comes back: the user's key
//! travels in the headers the SPA sets, and the server's session cookie
//! never leaves for a provider. Redirects are not followed.
//!
//! Each call is also held to the configured provider (issue #205): the SPA
//! declares its base address with `set_assistant_provider` when its
//! settings load or change, and only URLs under it (same origin, path below
//! it) go out; nothing goes out before a base is declared. Each window has
//! its own base, forgotten when its page reloads or it closes. The SPA checks
//! the same rule first (`withinBase`). This raises the bar without being a
//! security boundary: a script injected into the webview could declare
//! another base too.

use std::collections::HashMap;
use std::str::FromStr;
use std::sync::{Mutex, MutexGuard};

use reqwest::header::{HeaderMap, SET_COOKIE};
use reqwest::{Client, Method, RequestBuilder, Url};
use serde::Deserialize;
use tauri::ipc::{Channel, InvokeResponseBody, JavaScriptChannelId};
use tauri::{Runtime, State, Webview};

use crate::server_api::{
    decode_frame, message_of, request_headers, ResponseHead, ServerApi, StreamKey,
};

/// A call to the provider as the SPA describes it.
#[derive(Debug, Deserialize, PartialEq)]
pub struct ProviderHead {
    pub method: String,
    pub url: String,
    /// The channel the body of the answer goes to (`__CHANNEL__:<id>`).
    #[serde(default)]
    pub channel: String,
    #[serde(default)]
    pub headers: Vec<(String, String)>,
}

/// The methods the assistant needs: a model list, a completion.
const METHODS: [&str; 2] = ["GET", "POST"];

/// The hosts of this device plain HTTP may reach: the ones the settings
/// accept (`localHosts` in `web/src/helpers/assistant_settings.ts`).
const LOCAL_HOSTS: [&str; 3] = ["localhost", "127.0.0.1", "[::1]"];

/// Whether `url` names this very device, as the settings write it.
fn is_loopback(url: &Url) -> bool {
    url.host_str()
        .is_some_and(|host| LOCAL_HOSTS.contains(&host))
}

/// The provider's URL, refused unless the settings would accept it: the
/// key travels with each call, so plain HTTP only reaches this device.
pub fn provider_url(raw: &str) -> Result<Url, String> {
    let url = Url::parse(raw).map_err(|error| format!("bad provider URL: {error}"))?;
    if !url.username().is_empty() || url.password().is_some() {
        return Err("provider URL with credentials".into());
    }
    match url.scheme() {
        "https" => Ok(url),
        "http" if is_loopback(&url) => Ok(url),
        _ => Err(format!(
            "provider URL refused: {}",
            url.origin().ascii_serialization()
        )),
    }
}

/// The base address of the configured provider, as the settings give it:
/// `None` for none (the assistant is off). Checked like each call's URL,
/// without query or fragment; its path ends with `/`, so a base
/// `…/v1` admits `…/v1/models` but not `…/v10`.
pub fn provider_base(raw: &str) -> Result<Option<Url>, String> {
    let raw = raw.trim();
    if raw.is_empty() {
        return Ok(None);
    }
    let mut base = provider_url(raw)?;
    if base.query().is_some() || base.fragment().is_some() {
        return Err("provider base with a query or a fragment".into());
    }
    let path = format!("{}/", base.path().trim_end_matches('/'));
    base.set_path(&path);
    Ok(Some(base))
}

/// Whether `url` lies under `base`: same origin (scheme, host, port), path
/// below the base's, as `withinBase` checks it on the SPA side.
pub fn within_base(url: &Url, base: &Url) -> bool {
    url.origin() == base.origin() && url.path().starts_with(base.path())
}

/// The base address each window declared last, by webview label: every
/// window reads its own settings, which may lag behind another window's.
#[derive(Default)]
pub struct ProviderBase(Mutex<HashMap<String, Url>>);

impl ProviderBase {
    fn bases(&self) -> MutexGuard<'_, HashMap<String, Url>> {
        self.0.lock().unwrap_or_else(|poison| poison.into_inner())
    }

    /// Keeps `base` for the window `label`; `None` forgets its base.
    pub fn set(&self, label: &str, base: Option<Url>) {
        match base {
            Some(base) => self.bases().insert(label.to_owned(), base),
            None => self.bases().remove(label),
        };
    }

    pub fn get(&self, label: &str) -> Option<Url> {
        self.bases().get(label).cloned()
    }

    /// Forgets the base of a window whose page (re)loads, its SPA declaring
    /// it again, or that closed.
    pub fn forget(&self, label: &str) {
        self.set(label, None);
    }
}

/// Declares the calling window's provider base address (an empty one:
/// none). A base the settings would refuse clears it and fails.
#[tauri::command]
pub fn set_assistant_provider<R: Runtime>(
    webview: Webview<R>,
    base: String,
    state: State<'_, ProviderBase>,
) -> Result<(), String> {
    let parsed = provider_base(&base);
    state.set(webview.label(), parsed.clone().ok().flatten());
    parsed.map(|_| ())
}

/// The answer's headers for the SPA, without any cookie.
pub fn provider_response_headers(headers: &HeaderMap) -> Vec<(String, String)> {
    headers
        .iter()
        .filter(|(name, _)| *name != SET_COOKIE)
        .filter_map(|(name, value)| {
            Some((name.as_str().to_owned(), value.to_str().ok()?.to_owned()))
        })
        .collect()
}

/// The request of a framed message, checked, without any cookie.
pub fn provider_request(
    client: &Client,
    base: Option<&Url>,
    message: &[u8],
) -> Result<(ProviderHead, RequestBuilder), String> {
    let (head, body): (ProviderHead, &[u8]) = decode_frame(message)?;
    let url = provider_url(&head.url)?;
    let base = base.ok_or("no AI provider declared")?;
    if !within_base(&url, base) {
        return Err(format!(
            "outside the configured AI provider: {}",
            url.origin().ascii_serialization()
        ));
    }
    let method = head.method.to_ascii_uppercase();
    if !METHODS.contains(&method.as_str()) {
        return Err(format!("method refused: {method}"));
    }
    let method = Method::from_bytes(method.as_bytes()).map_err(|error| error.to_string())?;
    let headers = request_headers(&head.headers)?;
    let mut request = client.request(method, url).headers(headers);
    if !body.is_empty() {
        request = request.body(body.to_vec());
    }
    Ok((head, request))
}

/// The assistant's call to its provider: a framed message in, the head of
/// the answer out; the body follows on the request's channel.
#[tauri::command]
pub async fn assistant_fetch<R: Runtime>(
    webview: Webview<R>,
    request: tauri::ipc::Request<'_>,
    api: State<'_, ServerApi>,
    provider: State<'_, ProviderBase>,
) -> Result<ResponseHead, String> {
    let message = message_of(&request)?;
    let base = provider.get(webview.label());
    let (head, request) = provider_request(api.client(), base.as_ref(), &message)?;
    let channel_id =
        JavaScriptChannelId::from_str(&head.channel).map_err(|error| error.to_owned())?;
    let channel: Channel<InvokeResponseBody> = channel_id.channel_on(webview.clone());
    let key = StreamKey(webview.label().to_owned(), channel.id());
    api.send(
        request,
        key,
        move |event| {
            let _ = channel.send(event.into_message());
        },
        |response| provider_response_headers(response.headers()),
    )
    .await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::server_api::BodyEvent;
    use crate::session_jar::NoStore;
    use reqwest::header::HeaderValue;
    use std::io::{BufRead, BufReader, Read, Write};
    use std::net::TcpListener;
    use std::sync::mpsc;
    use std::thread;
    use std::time::Duration;
    use tauri::async_runtime::block_on;

    fn frame(head: &str, body: &[u8]) -> Vec<u8> {
        let mut message = (head.len() as u32).to_be_bytes().to_vec();
        message.extend_from_slice(head.as_bytes());
        message.extend_from_slice(body);
        message
    }

    fn client() -> Client {
        Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .unwrap()
    }

    #[test]
    fn accepts_https_and_plain_http_on_this_device() {
        for url in [
            "https://api.openai.com/v1/chat/completions",
            "https://llm.example.test:8443/v1/models",
            "http://localhost:11434/v1/chat/completions",
            "http://127.0.0.1:1234/v1/chat/completions",
            "http://[::1]:8080/v1/chat/completions",
        ] {
            assert!(provider_url(url).is_ok(), "{url}");
        }
    }

    #[test]
    fn refuses_plain_http_elsewhere_other_schemes_and_credentials() {
        for url in [
            "http://192.168.1.10:11434/v1/chat/completions",
            "http://llm.example.test/v1/chat/completions",
            "http://localhost.example.test/v1",
            "http://127.0.0.2:11434/v1",
            "http://[::ffff:127.0.0.1]:11434/v1",
            "file:///etc/passwd",
            "ftp://llm.example.test/",
            "https://user:secret@llm.example.test/v1",
            "/api/auth/me",
            "",
        ] {
            assert!(provider_url(url).is_err(), "{url}");
        }
    }

    #[test]
    fn refuses_methods_the_assistant_does_not_use() {
        let message = frame(
            r#"{"method":"DELETE","url":"https://api.openai.com/v1/files/f","channel":"__CHANNEL__:1"}"#,
            &[],
        );

        let base = provider_base("https://api.openai.com/v1").unwrap();

        assert!(provider_request(&client(), base.as_ref(), &message).is_err());
    }

    fn post(url: &str) -> Vec<u8> {
        frame(
            &format!(r#"{{"method":"POST","url":"{url}","channel":"__CHANNEL__:1"}}"#),
            b"{}",
        )
    }

    #[test]
    fn normalizes_the_declared_base() {
        let base = provider_base("  http://localhost:11434/v1//  ")
            .unwrap()
            .unwrap();

        assert_eq!(base.as_str(), "http://localhost:11434/v1/");
    }

    #[test]
    fn an_empty_base_declares_no_provider() {
        assert_eq!(provider_base("  ").unwrap(), None);
    }

    #[test]
    fn refuses_a_base_the_settings_would_refuse() {
        for base in [
            "http://192.168.1.10:11434/v1",
            "https://user:secret@llm.example.test/v1",
            "https://llm.example.test/v1?key=1",
            "https://llm.example.test/v1#models",
            "not a url",
        ] {
            assert!(provider_base(base).is_err(), "{base}");
        }
    }

    #[test]
    fn sends_calls_under_the_declared_base() {
        let base = provider_base("http://localhost:11434/v1").unwrap();

        for url in [
            "http://localhost:11434/v1/chat/completions",
            "http://localhost:11434/v1/models",
        ] {
            assert!(
                provider_request(&client(), base.as_ref(), &post(url)).is_ok(),
                "{url}"
            );
        }
    }

    #[test]
    fn refuses_calls_outside_the_declared_base() {
        let base = provider_base("http://localhost:11434/v1").unwrap();

        for url in [
            "http://localhost:6379/v1/chat/completions",
            "http://127.0.0.1:11434/v1/chat/completions",
            "http://localhost/v1/chat/completions",
            "http://localhost:11434/admin",
            "http://localhost:11434/v10/models",
            "http://localhost:11434/v1/../admin",
            "http://localhost:11434/v1/%2e%2e/admin",
            "https://localhost:11434/v1/models",
            "https://api.openai.com/v1/chat/completions",
        ] {
            assert!(
                provider_request(&client(), base.as_ref(), &post(url)).is_err(),
                "{url}"
            );
        }
    }

    #[test]
    fn refuses_every_call_before_a_provider_is_declared() {
        let message = post("https://api.openai.com/v1/chat/completions");

        assert!(provider_request(&client(), None, &message).is_err());
    }

    #[test]
    fn a_refused_base_clears_the_declared_one() {
        let state = ProviderBase::default();
        state.set("main", provider_base("https://api.openai.com/v1").unwrap());

        state.set(
            "main",
            provider_base("http://192.168.1.10/v1").ok().flatten(),
        );

        assert_eq!(state.get("main"), None);
    }

    #[test]
    fn keeps_one_base_per_window() {
        let state = ProviderBase::default();
        let openai = provider_base("https://api.openai.com/v1").unwrap();
        let local = provider_base("http://localhost:11434/v1").unwrap();

        state.set("main", openai.clone());
        state.set("note-1", local.clone());

        assert_eq!(state.get("main"), openai);
        assert_eq!(state.get("note-1"), local);
        assert_eq!(state.get("note-2"), None);
    }

    #[test]
    fn forgets_the_base_of_a_reloading_window_only() {
        let state = ProviderBase::default();
        state.set("main", provider_base("https://api.openai.com/v1").unwrap());
        state.set(
            "note-1",
            provider_base("http://localhost:11434/v1").unwrap(),
        );

        state.forget("note-1");

        assert_eq!(state.get("note-1"), None);
        assert!(state.get("main").is_some());
    }

    #[test]
    fn keeps_no_cookie_of_the_answer() {
        let mut headers = HeaderMap::new();
        headers.append(SET_COOKIE, HeaderValue::from_static("tracking=1"));
        headers.append(
            "content-type",
            HeaderValue::from_static("text/event-stream"),
        );

        assert_eq!(
            provider_response_headers(&headers),
            vec![("content-type".to_owned(), "text/event-stream".to_owned())]
        );
    }

    /// A local provider answering one request with `raw`; reports the request it read.
    fn provider(raw: &'static [u8]) -> (String, mpsc::Receiver<String>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let origin = format!("http://{}", listener.local_addr().unwrap());
        let (sent, received) = mpsc::channel();
        thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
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
            sent.send(request + &String::from_utf8_lossy(&body))
                .unwrap();
            stream.write_all(raw).unwrap();
        });
        (origin, received)
    }

    #[test]
    fn streams_the_provider_answer_with_the_key_and_without_cookies() {
        let (origin, requests) = provider(
            b"HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nSet-Cookie: tracking=1\r\nContent-Length: 13\r\nConnection: close\r\n\r\ndata: hello\n\n",
        );
        let api = ServerApi::new("https://notes.example.test", "test", Box::new(NoStore)).unwrap();
        let message = frame(
            &format!(
                r#"{{"method":"POST","url":"{origin}/v1/chat/completions","channel":"__CHANNEL__:1","headers":[["Authorization","Bearer sk-test"],["Content-Type","application/json"],["Cookie","stolen=1"],["Origin","https://evil.test"]]}}"#
            ),
            b"{\"stream\":true}",
        );
        let base = provider_base(&format!("{origin}/v1")).unwrap();
        let (head, request) = provider_request(api.client(), base.as_ref(), &message).unwrap();
        let (sent, events) = mpsc::channel();

        let answer = block_on(api.send(
            request,
            StreamKey("main".into(), 1),
            move |event| sent.send(event).unwrap(),
            |response| provider_response_headers(response.headers()),
        ))
        .unwrap();

        assert_eq!(head.channel, "__CHANNEL__:1");
        assert_eq!(answer.status, 200);
        assert!(answer.headers.iter().all(|(name, _)| name != "set-cookie"));
        let mut body = Vec::new();
        loop {
            match events.recv_timeout(Duration::from_secs(5)).unwrap() {
                BodyEvent::Data(bytes) => body.extend(bytes),
                BodyEvent::End => break,
                BodyEvent::Error(error) => panic!("{error}"),
            }
        }
        assert_eq!(body, b"data: hello\n\n");
        let request = requests.recv().unwrap().to_ascii_lowercase();
        assert!(request.starts_with("post /v1/chat/completions http/1.1"));
        assert!(request.contains("authorization: bearer sk-test"));
        assert!(!request.contains("cookie"));
        assert!(!request.contains("evil.test"));
        assert!(request.ends_with("{\"stream\":true}"));
    }
}
