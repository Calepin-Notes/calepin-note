//! The user's own `init.js` and `styles.css` (SPEC §8.10, issue #209), in
//! the app's config directory, loaded by the SPA at startup when the user
//! turned them on in the settings.
//!
//! The webview's CSP lets no file in, so they are served through a scheme of
//! the app's own ([`SCHEME`], listed in `script-src` and `style-src` by
//! scripts/tauri_config.mjs): `userfiles://localhost/init.js` on macOS and
//! Linux, `http://userfiles.localhost/init.js` on Windows. Only these two
//! files, matched exactly. Not a security boundary: whatever runs in the
//! webview can already do all the app can; the switch is the SPA's.

use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::http::{header, Method, Request, Response, StatusCode};
use tauri::{AppHandle, Manager, Runtime};

/// Scheme the webview loads the user's files from.
pub const SCHEME: &str = "userfiles";

/// The files served, with their type.
const FILES: [(&str, &str); 2] = [
    ("init.js", "text/javascript; charset=utf-8"),
    ("styles.css", "text/css; charset=utf-8"),
];

/// The folder holding the files.
pub fn dir<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    app.path()
        .app_config_dir()
        .map_err(|error| error.to_string())
}

/// Answers a request of the scheme: 200 with the file, never cached (a
/// changed file shows at the next reload); 404 for a missing file or any
/// other path; 405 for a method other than GET.
pub fn respond(dir: &Path, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    if request.method() != Method::GET {
        return status(StatusCode::METHOD_NOT_ALLOWED);
    }
    let path = request.uri().path().trim_start_matches('/');
    let Some((name, content_type)) = FILES.iter().find(|(name, _)| *name == path) else {
        return status(StatusCode::NOT_FOUND);
    };
    match std::fs::read(dir.join(name)) {
        Ok(body) => Response::builder()
            .status(StatusCode::OK)
            .header(header::CONTENT_TYPE, *content_type)
            .header(header::CACHE_CONTROL, "no-store")
            .body(body)
            .unwrap_or_else(|_| status(StatusCode::INTERNAL_SERVER_ERROR)),
        Err(_) => status(StatusCode::NOT_FOUND),
    }
}

/// The answer when the folder itself cannot be found.
pub fn not_found() -> Response<Vec<u8>> {
    status(StatusCode::NOT_FOUND)
}

fn status(code: StatusCode) -> Response<Vec<u8>> {
    let mut response = Response::new(Vec::new());
    *response.status_mut() = code;
    response.headers_mut().insert(
        header::CACHE_CONTROL,
        header::HeaderValue::from_static("no-store"),
    );
    response
}

/// Where the files go and which ones are there.
#[derive(Debug, Serialize, PartialEq, Eq)]
pub struct UserFilesInfo {
    pub dir: String,
    pub init: bool,
    pub styles: bool,
}

pub fn info(dir: &Path) -> UserFilesInfo {
    UserFilesInfo {
        dir: dir.to_string_lossy().into_owned(),
        init: dir.join(FILES[0].0).is_file(),
        styles: dir.join(FILES[1].0).is_file(),
    }
}

#[tauri::command]
pub fn user_files_info<R: Runtime>(app: AppHandle<R>) -> Result<UserFilesInfo, String> {
    Ok(info(&dir(&app)?))
}

/// Opens the folder in the system's file manager, created first if missing.
/// Opened from here: the webview gets no `opener:allow-open-path`.
#[tauri::command]
pub fn user_files_open_dir<R: Runtime>(app: AppHandle<R>) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;

    let dir = dir(&app)?;
    std::fs::create_dir_all(&dir).map_err(|error| error.to_string())?;
    app.opener()
        .open_path(dir.to_string_lossy(), None::<&str>)
        .map_err(|error| error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn folder(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("user-files-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn get(uri: &str) -> Request<Vec<u8>> {
        Request::builder().uri(uri).body(Vec::new()).unwrap()
    }

    #[test]
    fn init_js_is_served_as_javascript() {
        let dir = folder("init");
        std::fs::write(dir.join("init.js"), "console.info('hi')").unwrap();

        let response = respond(&dir, &get("userfiles://localhost/init.js"));

        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(
            response.headers()[header::CONTENT_TYPE],
            "text/javascript; charset=utf-8"
        );
        assert_eq!(response.body(), b"console.info('hi')");
    }

    #[test]
    fn styles_css_is_served_as_css_on_the_windows_form_too() {
        let dir = folder("styles");
        std::fs::write(dir.join("styles.css"), "body{}").unwrap();

        let response = respond(&dir, &get("http://userfiles.localhost/styles.css"));

        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(
            response.headers()[header::CONTENT_TYPE],
            "text/css; charset=utf-8"
        );
    }

    #[test]
    fn a_served_file_is_never_cached() {
        let dir = folder("cache");
        std::fs::write(dir.join("styles.css"), "body{}").unwrap();

        let response = respond(&dir, &get("userfiles://localhost/styles.css"));

        assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
    }

    #[test]
    fn a_missing_file_is_not_found() {
        let dir = folder("missing");

        let response = respond(&dir, &get("userfiles://localhost/init.js"));

        assert_eq!(response.status(), StatusCode::NOT_FOUND);
    }

    #[test]
    fn any_other_file_of_the_folder_is_not_found() {
        let dir = folder("other");
        std::fs::write(dir.join("secret.json"), "{}").unwrap();

        for uri in [
            "userfiles://localhost/secret.json",
            "userfiles://localhost/../init.js",
            "userfiles://localhost/%2e%2e/init.js",
            "userfiles://localhost/sub/init.js",
            "userfiles://localhost/",
        ] {
            assert_eq!(
                respond(&dir, &get(uri)).status(),
                StatusCode::NOT_FOUND,
                "{uri}"
            );
        }
    }

    #[test]
    fn a_method_other_than_get_is_refused() {
        let dir = folder("method");
        std::fs::write(dir.join("init.js"), "").unwrap();
        let request = Request::builder()
            .method(Method::POST)
            .uri("userfiles://localhost/init.js")
            .body(Vec::new())
            .unwrap();

        assert_eq!(
            respond(&dir, &request).status(),
            StatusCode::METHOD_NOT_ALLOWED
        );
    }

    #[test]
    fn info_tells_which_files_are_there() {
        let dir = folder("info");
        std::fs::write(dir.join("styles.css"), "").unwrap();

        let found = info(&dir);

        assert_eq!(
            found,
            UserFilesInfo {
                dir: dir.to_string_lossy().into_owned(),
                init: false,
                styles: true
            }
        );
    }

    #[test]
    fn a_folder_named_like_a_file_is_not_a_file() {
        let dir = folder("folder");
        std::fs::create_dir_all(dir.join("init.js")).unwrap();

        assert!(!info(&dir).init);
        assert_eq!(
            respond(&dir, &get("userfiles://localhost/init.js")).status(),
            StatusCode::NOT_FOUND
        );
    }
}
