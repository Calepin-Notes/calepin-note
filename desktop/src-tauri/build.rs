fn main() {
    // Declaring the app's own commands makes them go through the
    // capabilities like plugin commands: `allow-set-tray-locale` and
    // `allow-take-deep-link-note` are granted to the main window,
    // `allow-open-note-window`, `allow-api-fetch` and `allow-api-fetch-cancel`
    // to every window, in scripts/tauri_config.mjs.
    let attributes =
        tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(&[
            "set_tray_locale",
            "open_note_window",
            "api_fetch",
            "api_fetch_cancel",
            "take_deep_link_note",
        ]));
    tauri_build::try_build(attributes).expect("failed to run tauri-build");
}
