//! The app's URL scheme (SPEC §8.10, issue #108): `calepin://note/<id>`
//! (`brand.urlScheme`, written to `plugins.deep-link.desktop.schemes` by
//! scripts/tauri_config.mjs) opens that note in the main window, whether the
//! link starts the app or reaches it while it runs.
//!
//! The system hands the link over through `tauri-plugin-deep-link` (on
//! macOS an "open URLs" event; on Windows and Linux the argument of a second
//! launch, which `tauri-plugin-single-instance` forwards to this instance).
//! Anyone can send such a link, so it is checked here: the app's scheme, the
//! `note` host and one note id, nothing else. The webview is never navigated
//! to it: only the id reaches the SPA, which opens the note itself.
//!
//! The SPA may not be listening yet (cold start, sign-in page): the id waits
//! in [`PendingNote`] until the main window takes it ([`take_deep_link_note`]),
//! when it starts and each time [`OPEN_NOTE_EVENT`] says a new one arrived.

use std::sync::Mutex;

use tauri::{AppHandle, Emitter, Manager, Runtime, State, Url};

use crate::{note_window, tray};

/// Host of a link to a note: `<scheme>://note/<id>`.
pub const NOTE_HOST: &str = "note";

/// Tells the main window that a note link arrived
/// (web/src/helpers/desktop_deep_link.ts).
pub const OPEN_NOTE_EVENT: &str = "deep-link:open-note";

/// Key of the plugin's configuration (`plugins.deep-link`).
pub const CONFIG: &str = "deep-link";

/// The scheme the app registers, from the plugin's configuration
/// (`desktop.schemes`, its first entry).
pub fn configured_scheme(config: Option<&serde_json::Value>) -> Option<&str> {
    config?
        .get("desktop")?
        .get("schemes")?
        .get(0)?
        .as_str()
        .filter(|scheme| !scheme.is_empty())
}

/// The note a link opens, or `None` for anything but
/// `<scheme>://note/<id>`: another scheme or host, a user, a port, a query,
/// more than one path segment or an id the app never makes. A fragment
/// (`#L12`, a heading, as in the app's own note links) is allowed and
/// ignored: the note opens at its top.
pub fn note_id(url: &Url, scheme: &str) -> Option<String> {
    if url.scheme() != scheme
        || url.host_str() != Some(NOTE_HOST)
        || !url.username().is_empty()
        || url.password().is_some()
        || url.port().is_some()
        || url.query().is_some()
    {
        return None;
    }
    let id = url.path().strip_prefix('/')?;
    note_window::is_note_id(id).then(|| id.to_owned())
}

/// The note of the last valid link among `urls` (the system may pass
/// several at once; the last one is the user's latest).
pub fn last_note_id(urls: &[Url], scheme: &str) -> Option<String> {
    urls.iter().rev().find_map(|url| note_id(url, scheme))
}

/// The note link waiting for the main window, if any.
#[derive(Default)]
pub struct PendingNote(Mutex<Option<String>>);

impl PendingNote {
    pub fn put(&self, id: String) {
        *self.0.lock().unwrap_or_else(|poison| poison.into_inner()) = Some(id);
    }

    pub fn take(&self) -> Option<String> {
        self.0
            .lock()
            .unwrap_or_else(|poison| poison.into_inner())
            .take()
    }
}

/// Links handed over by the system: the last valid one waits for the main
/// window, which is shown and told; any other is ignored (logged only).
pub fn open<R: Runtime>(app: &AppHandle<R>, urls: &[Url], scheme: &str) {
    for url in urls.iter().filter(|url| note_id(url, scheme).is_none()) {
        eprintln!("deep link ignored, not a note link: {url}");
    }
    let Some(id) = last_note_id(urls, scheme) else {
        return;
    };
    app.state::<PendingNote>().put(id);
    tray::show_window(app);
    let _ = app.emit_to(tray::MAIN_WINDOW, OPEN_NOTE_EVENT, ());
}

/// The main window takes the note link waiting for it (once).
#[tauri::command]
pub fn take_deep_link_note(pending: State<'_, PendingNote>) -> Option<String> {
    pending.take()
}

#[cfg(test)]
mod tests {
    use super::*;

    const SCHEME: &str = "calepin";
    const ID: &str = "01890a5d-ac96-774b-bcce-b302099a8057";

    fn parse(url: &str) -> Option<String> {
        note_id(&Url::parse(url).expect("a URL"), SCHEME)
    }

    #[test]
    fn a_note_link_names_its_note() {
        assert_eq!(parse(&format!("calepin://note/{ID}")), Some(ID.to_owned()));
    }

    #[test]
    fn a_fragment_is_ignored() {
        assert_eq!(
            parse(&format!("calepin://note/{ID}#L12")),
            Some(ID.to_owned())
        );
    }

    #[test]
    fn another_scheme_is_ignored() {
        assert_eq!(parse(&format!("https://note/{ID}")), None);
        assert_eq!(parse(&format!("file:///note/{ID}")), None);
        assert_eq!(parse(&format!("other://note/{ID}")), None);
    }

    #[test]
    fn another_host_is_ignored() {
        assert_eq!(parse(&format!("calepin://notebook/{ID}")), None);
        assert_eq!(parse(&format!("calepin://NOTE/{ID}")), None);
        assert_eq!(parse(&format!("calepin:note/{ID}")), None);
        assert_eq!(parse(&format!("calepin:///note/{ID}")), None);
    }

    #[test]
    fn a_link_without_an_id_is_ignored() {
        assert_eq!(parse("calepin://note"), None);
        assert_eq!(parse("calepin://note/"), None);
    }

    #[test]
    fn more_than_one_segment_is_ignored() {
        assert_eq!(parse(&format!("calepin://note/{ID}/")), None);
        assert_eq!(parse(&format!("calepin://note/{ID}/edit")), None);
        assert_eq!(parse("calepin://note/a%2Fb"), None);
    }

    #[test]
    fn a_query_a_user_or_a_port_is_ignored() {
        assert_eq!(parse(&format!("calepin://note/{ID}?x=1")), None);
        assert_eq!(parse(&format!("calepin://user@note/{ID}")), None);
        assert_eq!(parse(&format!("calepin://user:pw@note/{ID}")), None);
        assert_eq!(parse(&format!("calepin://note:8080/{ID}")), None);
    }

    #[test]
    fn an_id_the_app_never_makes_is_ignored() {
        assert_eq!(parse("calepin://note/a_b"), None);
        assert_eq!(parse("calepin://note/%41bc"), None);
        assert_eq!(parse(&format!("calepin://note/{}", "a".repeat(65))), None);
    }

    #[test]
    fn the_last_valid_link_wins() {
        let urls = [
            Url::parse("calepin://note/first").unwrap(),
            Url::parse("calepin://note/second").unwrap(),
            Url::parse("https://example.com/").unwrap(),
        ];
        assert_eq!(last_note_id(&urls, SCHEME), Some("second".to_owned()));
    }

    #[test]
    fn no_valid_link_opens_nothing() {
        let urls = [Url::parse("https://example.com/").unwrap()];
        assert_eq!(last_note_id(&urls, SCHEME), None);
        assert_eq!(last_note_id(&[], SCHEME), None);
    }

    #[test]
    fn a_pending_note_is_taken_once() {
        let pending = PendingNote::default();
        pending.put("abc".to_owned());
        assert_eq!(pending.take(), Some("abc".to_owned()));
        assert_eq!(pending.take(), None);
    }

    #[test]
    fn a_newer_link_replaces_the_pending_one() {
        let pending = PendingNote::default();
        pending.put("old".to_owned());
        pending.put("new".to_owned());
        assert_eq!(pending.take(), Some("new".to_owned()));
    }

    #[test]
    fn the_scheme_comes_from_the_plugin_configuration() {
        let config = serde_json::json!({ "desktop": { "schemes": ["calepin"] } });
        assert_eq!(configured_scheme(Some(&config)), Some("calepin"));
    }

    #[test]
    fn no_scheme_without_its_configuration() {
        assert_eq!(configured_scheme(None), None);
        assert_eq!(configured_scheme(Some(&serde_json::json!({}))), None);
        let empty = serde_json::json!({ "desktop": { "schemes": [""] } });
        assert_eq!(configured_scheme(Some(&empty)), None);
    }
}
