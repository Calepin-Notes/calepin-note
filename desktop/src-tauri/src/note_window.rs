//! A note in its own window (SPEC §8.10, issue #107): Cmd+Shift+N
//! (Ctrl+Shift+N elsewhere) in the SPA, and any native entry point (tray,
//! global shortcut) through [`request`].
//!
//! The window loads the same SPA, on its `note-window` route, from the same
//! origin: it shares the local database (IndexedDB), the session (the
//! cookie jar of `server_api` is the app's) and the sync, which the SPA coordinates
//! between its windows as between browser tabs (Web Locks, Dexie's live
//! queries across contexts). Closing it only closes it: the app and the main
//! window stay as they are.

use std::sync::atomic::{AtomicU64, Ordering};

use tauri::{AppHandle, Manager, Runtime, WebviewUrl, WebviewWindowBuilder};

/// Labels of the note windows start with this (`note-*` in the capability of
/// scripts/tauri_config.mjs).
pub const LABEL_PREFIX: &str = "note-";

/// Route of the SPA (`web/src/router/index.ts`, `noteWindowPath`).
const ROUTE: &str = "note-window";

/// Longest note id accepted (ids are UUIDs, 36 characters).
const MAX_ID_LENGTH: usize = 64;

/// Numbers the windows of new notes, whose id the SPA picks.
static NEXT_NEW: AtomicU64 = AtomicU64::new(1);

/// Whether `id` may name a note in a window label and a URL path: letters,
/// digits and dashes only, as the app's ids (UUID).
pub fn is_note_id(id: &str) -> bool {
    !id.is_empty()
        && id.len() <= MAX_ID_LENGTH
        && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-')
}

/// Path of the SPA the window opens: one note, or a new one.
pub fn route(note_id: Option<&str>) -> String {
    match note_id {
        Some(id) => format!("{ROUTE}/{id}"),
        None => ROUTE.to_owned(),
    }
}

/// Label of the window of a note (one window per note), or of the `n`th new
/// note.
pub fn label(note_id: Option<&str>, n: u64) -> String {
    match note_id {
        Some(id) => format!("{LABEL_PREFIX}{id}"),
        // `_` never appears in an id: no clash with a note's window.
        None => format!("{LABEL_PREFIX}new_{n}"),
    }
}

/// Opens a note in its own window, or a new note when `note_id` is `None`.
/// A note already open in a window brings that window to the front.
///
/// Must not run in a synchronous command or event handler: on Windows,
/// creating a window there deadlocks (WebView2). Use [`request`] from those.
pub fn open<R: Runtime>(app: &AppHandle<R>, note_id: Option<&str>) -> Result<(), String> {
    if let Some(id) = note_id {
        if !is_note_id(id) {
            return Err(format!("not a note id: {id}"));
        }
    }
    let label = label(note_id, NEXT_NEW.fetch_add(1, Ordering::Relaxed));
    if let Some(window) = app.get_webview_window(&label) {
        let _ = window.unminimize();
        let _ = window.show();
        return window.set_focus().map_err(|error| error.to_string());
    }
    let window = WebviewWindowBuilder::new(app, label, WebviewUrl::App(route(note_id).into()))
        .title(&app.package_info().name)
        .inner_size(720.0, 640.0)
        .min_inner_size(360.0, 320.0)
        .focused(true)
        // Tauri takes the drops of a window for itself unless told not to:
        // an image dropped on the editor would never reach it (issue #461).
        // The main window's: `dragDropEnabled` in scripts/tauri_config.mjs.
        .disable_drag_drop_handler()
        .build()
        .map_err(|error| error.to_string())?;
    #[cfg(target_os = "linux")]
    crate::file_drop::watch(&window);
    // `focused` only makes the window key: from a global shortcut the app is
    // in the background (its main window maybe hidden), and macOS brings it
    // to the front only when asked to.
    let _ = window.set_focus();
    Ok(())
}

/// [`open`] from anywhere (a menu, a global shortcut): the window is created
/// on the async runtime, where it cannot deadlock. The quick-note global
/// shortcut's (shortcuts.rs).
pub fn request<R: Runtime>(app: &AppHandle<R>, note_id: Option<String>) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(error) = open(&app, note_id.as_deref()) {
            eprintln!("note window not opened: {error}");
        }
    });
}

/// The SPA opens a note (the one it just created) in its own window.
/// Asynchronous on purpose: see [`open`].
#[tauri::command]
pub async fn open_note_window<R: Runtime>(
    app: AppHandle<R>,
    note_id: Option<String>,
) -> Result<(), String> {
    open(&app, note_id.as_deref())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_uuid_is_a_note_id() {
        assert!(is_note_id("01890a5d-ac96-774b-bcce-b302099a8057"));
    }

    #[test]
    fn a_path_or_a_query_is_not_a_note_id() {
        assert!(!is_note_id(""));
        assert!(!is_note_id("../settings"));
        assert!(!is_note_id("a/b"));
        assert!(!is_note_id("a?b=1"));
        assert!(!is_note_id("a#b"));
        assert!(!is_note_id(&"a".repeat(MAX_ID_LENGTH + 1)));
    }

    #[test]
    fn a_note_opens_on_its_own_route() {
        assert_eq!(route(Some("abc-1")), "note-window/abc-1");
    }

    #[test]
    fn a_new_note_opens_on_the_bare_route() {
        assert_eq!(route(None), "note-window");
    }

    #[test]
    fn a_note_window_is_labelled_by_its_note() {
        assert_eq!(label(Some("abc-1"), 7), "note-abc-1");
    }

    #[test]
    fn each_new_note_gets_its_own_window() {
        assert_eq!(label(None, 1), "note-new_1");
        assert_ne!(label(None, 1), label(None, 2));
    }

    #[test]
    fn a_new_note_window_never_takes_the_label_of_a_note() {
        assert_ne!(label(None, 1), label(Some("new-1"), 1));
    }

    #[test]
    fn every_note_window_matches_the_capability_pattern() {
        assert!(label(Some("abc"), 1).starts_with(LABEL_PREFIX));
        assert!(label(None, 1).starts_with(LABEL_PREFIX));
    }

    #[test]
    fn the_main_window_is_not_a_note_window() {
        assert!(!crate::tray::MAIN_WINDOW.starts_with(LABEL_PREFIX));
    }
}
