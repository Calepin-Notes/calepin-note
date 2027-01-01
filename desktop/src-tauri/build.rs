fn main() {
    // Declaring the app's own commands makes them go through the
    // capabilities like plugin commands: `allow-set-tray-locale` and
    // `allow-take-deep-link-note` are granted to the main window,
    // `allow-open-note-window`, `allow-api-fetch` and `allow-api-fetch-cancel`
    // to every window, in scripts/tauri_config.mjs; the `local_api_*`
    // commands (local HTTP server) to the main window only; the
    // `assistant_keys_*` commands (AI provider keys in the keychain) to the
    // main window, `allow-assistant-keys-load` to the note windows too;
    // `allow-assistant-fetch` (the assistant's calls to its provider) and
    // `allow-set-assistant-provider` (the provider they are held to) to
    // every window; `user_files_info` (the user's `init.js` and `styles.css`)
    // to every window, `user_files_open_dir` to the main window;
    // `plugins_list` to every window, `plugins_approve`, `plugins_revoke`
    // and `plugins_open_dir` (local plugins) to the main window;
    // `available_package` (the newer version a `.deb` was told about) to the
    // main window;
    // `take_dropped_files` and `read_dropped_file` (files dropped on a window)
    // to every window, on Linux only;
    // the `outbox_backup_*` commands (copy of the changes not sent yet) to
    // the phone app only.
    let attributes =
        tauri_build::Attributes::new().app_manifest(tauri_build::AppManifest::new().commands(&[
            "set_tray_locale",
            "open_note_window",
            "api_fetch",
            "api_fetch_cancel",
            "assistant_fetch",
            "set_assistant_provider",
            "take_deep_link_note",
            "available_package",
            "local_api_start",
            "local_api_stop",
            "local_api_respond",
            "local_api_token",
            "local_api_new_token",
            "assistant_keys_load",
            "assistant_keys_save",
            "assistant_keys_clear",
            "outbox_backup_load",
            "outbox_backup_save",
            "outbox_backup_clear",
            "outbox_backup_load_image",
            "outbox_backup_save_image",
            "outbox_backup_prune_images",
            "user_files_info",
            "user_files_open_dir",
            "plugins_list",
            "plugins_approve",
            "plugins_revoke",
            "plugins_open_dir",
            "take_dropped_files",
            "read_dropped_file",
        ]));
    tauri_build::try_build(attributes).expect("failed to run tauri-build");
}
