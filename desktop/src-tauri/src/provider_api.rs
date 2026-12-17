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
//! This side does not know which provider is configured: the SPA holds each
//! call to it (`withinBase`), as a convenience. It is no security boundary:
//! a script injected into the webview could reach any HTTPS host or any
//! port of this device through this command.

use std::str::FromStr;

use reqwest::header::{HeaderMap, SET_COOKIE};
use reqwest::{Client, Method, RequestBuilder, Url};
use serde::Deserialize;
use tauri::ipc::{Channel, InvokeResponseBody, JavaScriptChannelId};
use tauri::{Runtime, Webview};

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
    message: &[u8],
) -> Result<(ProviderHead, RequestBuilder), String> {
    let (head, body): (ProviderHead, &[u8]) = decode_frame(message)?;
    let url = provider_url(&head.url)?;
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
    api: tauri::State<'_, ServerApi>,
) -> Result<ResponseHead, String> {
    let message = message_of(&request)?;
    let (head, request) = provider_request(api.client(), &message)?;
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

        assert!(provider_request(&client(), &message).is_err());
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
        let (head, request) = provider_request(api.client(), &message).unwrap();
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
