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
//!
//! The same scheme serves the files of local plugins (issue #210),
//! `plugins/<id>/<path>`, for the plugins the [`Gate`] lets through only
//! (approved, unchanged at the last scan), each file only while its bytes
//! hash to what that scan found; dot files never.

use std::path::{Path, PathBuf};

use percent_encoding::percent_decode_str;
use serde::Serialize;
use sha2::{Digest, Sha256};
use tauri::http::{header, Method, Request, Response, StatusCode};
use tauri::{AppHandle, Manager, Runtime};

use crate::plugins::Gate;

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
/// changed file shows at the next reload); 404 for a missing file, a plugin
/// the gate keeps closed or any other path; 405 for a method other than GET.
pub fn respond(dir: &Path, gate: &Gate, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    if request.method() != Method::GET {
        return status(StatusCode::METHOD_NOT_ALLOWED);
    }
    let path = request.uri().path().trim_start_matches('/');
    if let Some(rest) = path.strip_prefix("plugins/") {
        return plugin_file(gate, rest);
    }
    let Some((name, content_type)) = FILES.iter().find(|(name, _)| *name == path) else {
        return status(StatusCode::NOT_FOUND);
    };
    match std::fs::read(dir.join(name)) {
        Ok(body) => file(body, content_type),
        Err(_) => status(StatusCode::NOT_FOUND),
    }
}

/// A file of a plugin the gate lets through, `<id>/<path>`, whose bytes
/// still hash to what was approved: a file changed since (or added) is not
/// served, even to a module imported late.
fn plugin_file(gate: &Gate, path: &str) -> Response<Vec<u8>> {
    let found = path.split_once('/').and_then(|(id, rest)| {
        let relative = plugin_relative(rest)?;
        let (root, expected) = gate.expected(id, &relative)?;
        let file_path = plugin_path(&root, &relative)?;
        let body = std::fs::read(&file_path).ok()?;
        let unchanged: [u8; 32] = Sha256::digest(&body).into();
        (unchanged == expected).then(|| (body, content_type(&file_path)))
    });
    match found {
        Some((body, content_type)) => file(body, content_type),
        None => status(StatusCode::NOT_FOUND),
    }
}

/// The path `rest` (as the URL has it, percent-encoded) names relative to a
/// plugin's folder, `/` separated, if it is a plain one: no empty, dot or
/// `..` segment, no backslash.
pub fn plugin_relative(rest: &str) -> Option<String> {
    let decoded = percent_decode_str(rest).decode_utf8().ok()?;
    let plain = decoded
        .split('/')
        .all(|segment| !segment.is_empty() && !segment.starts_with('.') && !segment.contains('\\'));
    plain.then(|| decoded.into_owned())
}

/// The file a plain relative path names inside a plugin's folder `root`,
/// if it is one still inside the folder once links are resolved.
pub fn plugin_path(root: &Path, relative: &str) -> Option<PathBuf> {
    let canonical = root.join(relative).canonicalize().ok()?;
    let inside = canonical.starts_with(root.canonicalize().ok()?);
    (inside && canonical.is_file()).then_some(canonical)
}

/// Type of a plugin's file, from its extension.
pub fn content_type(path: &Path) -> &'static str {
    let extension = path
        .extension()
        .map(|extension| extension.to_string_lossy().to_ascii_lowercase());
    match extension.as_deref() {
        Some("js" | "mjs") => "text/javascript; charset=utf-8",
        Some("css") => "text/css; charset=utf-8",
        Some("json") => "application/json",
        Some("svg") => "image/svg+xml",
        Some("png") => "image/png",
        Some("jpg" | "jpeg") => "image/jpeg",
        Some("webp") => "image/webp",
        Some("gif") => "image/gif",
        Some("wasm") => "application/wasm",
        Some("woff2") => "font/woff2",
        _ => "application/octet-stream",
    }
}

fn file(body: Vec<u8>, content_type: &str) -> Response<Vec<u8>> {
    Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, content_type)
        .header(header::CACHE_CONTROL, "no-store")
        // The type comes from the extension: the webview must not guess another.
        .header(header::X_CONTENT_TYPE_OPTIONS, "nosniff")
        .body(body)
        .unwrap_or_else(|_| status(StatusCode::INTERNAL_SERVER_ERROR))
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

/// Opens the folder in the system's file manager.
#[tauri::command]
pub fn user_files_open_dir<R: Runtime>(app: AppHandle<R>) -> Result<(), String> {
    open(&app, &dir(&app)?)
}

/// Opens `folder` in the system's file manager, created first if missing.
/// Opened from here: the webview gets no `opener:allow-open-path`.
pub fn open<R: Runtime>(app: &AppHandle<R>, folder: &Path) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;

    std::fs::create_dir_all(folder).map_err(|error| error.to_string())?;
    app.opener()
        .open_path(folder.to_string_lossy(), None::<&str>)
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

        let response = respond(
            &dir,
            &Gate::default(),
            &get("userfiles://localhost/init.js"),
        );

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

        let response = respond(
            &dir,
            &Gate::default(),
            &get("http://userfiles.localhost/styles.css"),
        );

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

        let response = respond(
            &dir,
            &Gate::default(),
            &get("userfiles://localhost/styles.css"),
        );

        assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
    }

    #[test]
    fn a_missing_file_is_not_found() {
        let dir = folder("missing");

        let response = respond(
            &dir,
            &Gate::default(),
            &get("userfiles://localhost/init.js"),
        );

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
                respond(&dir, &Gate::default(), &get(uri)).status(),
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
            respond(&dir, &Gate::default(), &request).status(),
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
            respond(
                &dir,
                &Gate::default(),
                &get("userfiles://localhost/init.js")
            )
            .status(),
            StatusCode::NOT_FOUND
        );
    }

    fn plugin(name: &str) -> (PathBuf, Gate) {
        let dir = folder(name);
        let root = dir.join("plugins").join("p");
        std::fs::create_dir_all(root.join("lib")).unwrap();
        std::fs::write(root.join("main.js"), "import './lib/a b.js'").unwrap();
        std::fs::write(root.join("lib").join("a b.js"), "").unwrap();
        std::fs::write(root.join("look.CSS"), "").unwrap();
        std::fs::write(root.join(".env"), "SECRET").unwrap();
        std::fs::write(dir.join("plugins.json"), "{}").unwrap();
        let gate = Gate::default();
        let files = crate::plugins::contents(&root).unwrap().files;
        gate.open("p", root, files);
        (dir, gate)
    }

    #[test]
    fn a_plugin_the_gate_lets_through_is_served() {
        let (dir, gate) = plugin("plugin-served");

        let main = respond(&dir, &gate, &get("userfiles://localhost/plugins/p/main.js"));
        let nested = respond(
            &dir,
            &gate,
            &get("http://userfiles.localhost/plugins/p/lib/a%20b.js"),
        );
        let styles = respond(
            &dir,
            &gate,
            &get("userfiles://localhost/plugins/p/look.CSS"),
        );

        assert_eq!(main.status(), StatusCode::OK);
        assert_eq!(
            main.headers()[header::CONTENT_TYPE],
            "text/javascript; charset=utf-8"
        );
        assert_eq!(main.headers()[header::CACHE_CONTROL], "no-store");
        assert_eq!(main.headers()[header::X_CONTENT_TYPE_OPTIONS], "nosniff");
        assert_eq!(nested.status(), StatusCode::OK);
        assert_eq!(
            styles.headers()[header::CONTENT_TYPE],
            "text/css; charset=utf-8"
        );
    }

    #[test]
    fn a_plugin_the_gate_keeps_closed_is_not_found() {
        let (dir, _) = plugin("plugin-closed");

        let response = respond(
            &dir,
            &Gate::default(),
            &get("userfiles://localhost/plugins/p/main.js"),
        );

        assert_eq!(response.status(), StatusCode::NOT_FOUND);
    }

    #[test]
    fn nothing_outside_a_plugin_nor_a_dot_file_is_served() {
        let (dir, gate) = plugin("plugin-escape");

        for uri in [
            "userfiles://localhost/plugins/p/.env",
            "userfiles://localhost/plugins/p/../../plugins.json",
            "userfiles://localhost/plugins/p/%2e%2e/%2e%2e/plugins.json",
            "userfiles://localhost/plugins/p/lib%2f..%2f..%2f..%2fplugins.json",
            "userfiles://localhost/plugins/p/lib%5c..%5cmain.js",
            "userfiles://localhost/plugins/p//main.js",
            "userfiles://localhost/plugins/p/lib",
            "userfiles://localhost/plugins/p/",
            "userfiles://localhost/plugins/p",
            "userfiles://localhost/plugins/",
        ] {
            assert_eq!(
                respond(&dir, &gate, &get(uri)).status(),
                StatusCode::NOT_FOUND,
                "{uri}"
            );
        }
    }

    #[test]
    fn a_file_changed_since_the_approval_is_not_served() {
        let (dir, gate) = plugin("plugin-changed");
        let main = dir.join("plugins").join("p").join("main.js");
        std::fs::write(&main, "alert('changed')").unwrap();

        let response = respond(&dir, &gate, &get("userfiles://localhost/plugins/p/main.js"));

        assert_eq!(response.status(), StatusCode::NOT_FOUND);
    }

    #[test]
    fn a_file_added_since_the_approval_is_not_served() {
        let (dir, gate) = plugin("plugin-added");
        std::fs::write(dir.join("plugins").join("p").join("late.js"), "").unwrap();

        let response = respond(&dir, &gate, &get("userfiles://localhost/plugins/p/late.js"));

        assert_eq!(response.status(), StatusCode::NOT_FOUND);
    }

    #[test]
    fn a_file_changed_back_to_what_was_approved_is_served_again() {
        let (dir, gate) = plugin("plugin-restored");
        let main = dir.join("plugins").join("p").join("main.js");
        std::fs::write(&main, "alert('changed')").unwrap();
        std::fs::write(&main, "import './lib/a b.js'").unwrap();

        let response = respond(&dir, &gate, &get("userfiles://localhost/plugins/p/main.js"));

        assert_eq!(response.status(), StatusCode::OK);
    }

    #[cfg(unix)]
    #[test]
    fn a_link_out_of_a_plugin_is_not_served() {
        let (dir, gate) = plugin("plugin-link");
        std::os::unix::fs::symlink(
            dir.join("plugins.json"),
            dir.join("plugins").join("p").join("out.json"),
        )
        .unwrap();

        let response = respond(
            &dir,
            &gate,
            &get("userfiles://localhost/plugins/p/out.json"),
        );

        assert_eq!(response.status(), StatusCode::NOT_FOUND);
    }

    #[test]
    fn types_follow_the_extension() {
        for (name, expected) in [
            ("a.mjs", "text/javascript; charset=utf-8"),
            ("a.json", "application/json"),
            ("a.svg", "image/svg+xml"),
            ("a.wasm", "application/wasm"),
            ("a.woff2", "font/woff2"),
            ("a.bin", "application/octet-stream"),
            ("noextension", "application/octet-stream"),
        ] {
            assert_eq!(content_type(Path::new(name)), expected, "{name}");
        }
    }
}
