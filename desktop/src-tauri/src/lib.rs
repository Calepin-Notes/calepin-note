/// The web SPA in one native window. Everything the webview may ask of the
/// native side is listed in the capability of the generated configuration
/// (see `scripts/tauri_config.mjs`): HTTP requests to the server and
/// opening links in the system browser.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_opener::init())
        .run(tauri::generate_context!())
        .expect("error while running the application");
}
