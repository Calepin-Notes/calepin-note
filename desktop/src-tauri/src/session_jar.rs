//! The cookies of the server (the session cookie above all), kept out of
//! any plain file (issue #113).
//!
//! They live in memory while the app runs. The persistent ones (the session
//! cookie lasts 90 days) are also written to a [`SecretStore`]: the macOS
//! keychain, or nothing on the other systems for now (the session then ends
//! with the app). The store is rewritten only when the cookies themselves
//! change (sign-in, sign-out, a new session id), and once more on exit to
//! keep their expiry fresh; it is emptied when no persistent cookie is left
//! (sign-out, a session the server expired).
//!
//! The webview never sees these cookies: `server_api` attaches them to the
//! requests and reads them from the answers on the native side.

use std::sync::Mutex;

use cookie_store::{CookieStore, RawCookie};
use reqwest::Url;

/// Where the persistent cookies are kept between two launches.
pub trait SecretStore: Send + Sync {
    /// The saved cookies, `None` when there are none (or they cannot be read).
    fn load(&self) -> Option<String>;
    /// Replaces the saved cookies.
    fn save(&self, secret: &str) -> Result<(), String>;
    /// Forgets the saved cookies; nothing to forget is not an error.
    fn clear(&self) -> Result<(), String>;
}

/// The cookies the jar saved last, to tell a real change from a renewal.
type Snapshot = Vec<(String, String, String, String)>;

struct State {
    cookies: CookieStore,
    saved: Snapshot,
}

/// The cookie jar of the server's requests.
pub struct SessionJar {
    state: Mutex<State>,
    store: Box<dyn SecretStore>,
}

/// Name, value, domain and path of the persistent cookies, in a stable order.
fn snapshot(cookies: &CookieStore) -> Snapshot {
    let mut entries: Snapshot = cookies
        .iter_unexpired()
        .filter(|cookie| cookie.is_persistent())
        .map(|cookie| {
            (
                cookie.name().to_owned(),
                cookie.value().to_owned(),
                String::from(&cookie.domain),
                String::from(&cookie.path),
            )
        })
        .collect();
    entries.sort();
    entries
}

impl SessionJar {
    /// The jar, with the cookies `store` kept from the last run (expired
    /// ones dropped). Unreadable saved cookies are forgotten.
    pub fn load(store: Box<dyn SecretStore>) -> Self {
        let cookies = store
            .load()
            .and_then(|saved| cookie_store::serde::json::load(saved.as_bytes()).ok())
            .unwrap_or_default();
        let saved = snapshot(&cookies);
        Self {
            state: Mutex::new(State { cookies, saved }),
            store,
        }
    }

    /// The `Cookie` header of a request to `url`, if any cookie matches.
    pub fn request_header(&self, url: &Url) -> Option<String> {
        let state = self.state.lock().expect("cookie jar poisoned");
        let pairs: Vec<String> = state
            .cookies
            .get_request_values(url)
            .map(|(name, value)| format!("{name}={value}"))
            .collect();
        (!pairs.is_empty()).then(|| pairs.join("; "))
    }

    /// Takes the `Set-Cookie` headers of an answer from `url`, then saves
    /// the persistent cookies if they changed.
    pub fn store_response<'a>(&self, url: &Url, set_cookies: impl Iterator<Item = &'a str>) {
        let mut state = self.state.lock().expect("cookie jar poisoned");
        let parsed = set_cookies.filter_map(|header| RawCookie::parse(header.to_owned()).ok());
        state.cookies.store_response_cookies(parsed, url);
        if snapshot(&state.cookies) != state.saved {
            self.persist(&mut state);
        }
    }

    /// Saves the persistent cookies now (on exit: their expiry moved with
    /// each answer of the server).
    pub fn flush(&self) {
        let mut state = self.state.lock().expect("cookie jar poisoned");
        self.persist(&mut state);
    }

    fn persist(&self, state: &mut State) {
        let current = snapshot(&state.cookies);
        let result = if current.is_empty() {
            self.store.clear()
        } else {
            let mut json = Vec::new();
            match cookie_store::serde::json::save(&state.cookies, &mut json) {
                Ok(()) => self.store.save(&String::from_utf8_lossy(&json)),
                Err(error) => Err(error.to_string()),
            }
        };
        match result {
            Ok(()) => state.saved = current,
            // Kept in memory: the session still works until the app quits.
            Err(error) => eprintln!("could not save the session cookie: {error}"),
        }
    }
}

/// The macOS keychain: one generic password item, named after the app.
#[cfg(target_os = "macos")]
pub struct KeychainStore {
    entry: keyring_core::Entry,
}

#[cfg(target_os = "macos")]
impl KeychainStore {
    /// The keychain item `account` of the app whose identifier is `service`.
    pub fn new(service: &str, account: &str) -> Result<Self, String> {
        let store: std::sync::Arc<keyring_core::CredentialStore> =
            apple_native_keyring_store::keychain::Store::new().map_err(|e| e.to_string())?;
        let entry = keyring_core::Entry::new_in_store(&store, service, account)
            .map_err(|e| e.to_string())?;
        Ok(Self { entry })
    }
}

#[cfg(target_os = "macos")]
impl SecretStore for KeychainStore {
    fn load(&self) -> Option<String> {
        match self.entry.get_password() {
            Ok(secret) => Some(secret),
            Err(keyring_core::Error::NoEntry) => None,
            Err(error) => {
                eprintln!("could not read a keychain item: {error}");
                None
            }
        }
    }

    fn save(&self, secret: &str) -> Result<(), String> {
        self.entry.set_password(secret).map_err(|e| e.to_string())
    }

    fn clear(&self) -> Result<(), String> {
        match self.entry.delete_credential() {
            Ok(()) | Err(keyring_core::Error::NoEntry) => Ok(()),
            Err(error) => Err(error.to_string()),
        }
    }
}

/// No store: the cookies live as long as the app (systems other than
/// macOS for now, or a keychain that cannot be opened).
pub struct NoStore;

impl SecretStore for NoStore {
    fn load(&self) -> Option<String> {
        None
    }
    fn save(&self, _secret: &str) -> Result<(), String> {
        Ok(())
    }
    fn clear(&self) -> Result<(), String> {
        Ok(())
    }
}

/// Account of the keychain item holding the server's cookies.
pub const SESSION_ACCOUNT: &str = "session-cookies";

/// The system's secret store for the secret `account` of the app
/// `identifier` (the keychain item's service), `None` when this system has
/// none the app can use (systems other than macOS for now, or a keychain
/// that cannot be opened).
pub fn secure_store(identifier: &str, account: &str) -> Option<Box<dyn SecretStore>> {
    #[cfg(target_os = "macos")]
    match KeychainStore::new(identifier, account) {
        Ok(store) => return Some(Box::new(store)),
        Err(error) => eprintln!("no keychain for {account}: {error}"),
    }
    let _ = (identifier, account);
    None
}

/// The store of this system for the secret `account` of the app
/// `identifier`: `SESSION_ACCOUNT`, or the local HTTP server's token
/// (`local_api::TOKEN_ACCOUNT`); without a secure store the secret lasts as
/// long as the app.
pub fn system_store(identifier: &str, account: &str) -> Box<dyn SecretStore> {
    secure_store(identifier, account).unwrap_or_else(|| Box::new(NoStore))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{Arc, Mutex as StdMutex};

    /// A store in memory that counts its writes.
    #[derive(Clone, Default)]
    struct MemoryStore {
        secret: Arc<StdMutex<Option<String>>>,
        writes: Arc<StdMutex<usize>>,
    }

    impl MemoryStore {
        fn secret(&self) -> Option<String> {
            self.secret.lock().unwrap().clone()
        }
        fn writes(&self) -> usize {
            *self.writes.lock().unwrap()
        }
    }

    impl SecretStore for MemoryStore {
        fn load(&self) -> Option<String> {
            self.secret()
        }
        fn save(&self, secret: &str) -> Result<(), String> {
            *self.secret.lock().unwrap() = Some(secret.to_owned());
            *self.writes.lock().unwrap() += 1;
            Ok(())
        }
        fn clear(&self) -> Result<(), String> {
            *self.secret.lock().unwrap() = None;
            *self.writes.lock().unwrap() += 1;
            Ok(())
        }
    }

    fn server() -> Url {
        Url::parse("https://notes.example.test/api/auth/me").unwrap()
    }

    const SESSION: &str = "app-session=s1; Path=/; Max-Age=7776000; HttpOnly; Secure";

    #[test]
    fn sends_back_the_cookies_of_the_server() {
        let jar = SessionJar::load(Box::new(MemoryStore::default()));

        jar.store_response(&server(), [SESSION, "XSRF-TOKEN=t; Path=/"].into_iter());

        let header = jar.request_header(&server()).unwrap();
        assert!(header.contains("app-session=s1"));
        assert!(header.contains("XSRF-TOKEN=t"));
    }

    #[test]
    fn sends_no_cookie_header_without_cookies() {
        let jar = SessionJar::load(Box::new(MemoryStore::default()));

        assert_eq!(jar.request_header(&server()), None);
    }

    #[test]
    fn keeps_the_cookies_of_the_server_to_itself() {
        let jar = SessionJar::load(Box::new(MemoryStore::default()));
        jar.store_response(&server(), [SESSION].into_iter());

        let other = Url::parse("https://elsewhere.example.test/").unwrap();

        assert_eq!(jar.request_header(&other), None);
    }

    #[test]
    fn saves_the_persistent_session_cookie_to_the_store() {
        let store = MemoryStore::default();
        let jar = SessionJar::load(Box::new(store.clone()));

        jar.store_response(&server(), [SESSION].into_iter());

        assert!(store.secret().unwrap().contains("s1"));
    }

    #[test]
    fn does_not_save_a_cookie_that_ends_with_the_app() {
        let store = MemoryStore::default();
        let jar = SessionJar::load(Box::new(store.clone()));

        jar.store_response(&server(), ["XSRF-TOKEN=t; Path=/"].into_iter());

        assert_eq!(store.writes(), 0);
        assert_eq!(store.secret(), None);
    }

    #[test]
    fn does_not_rewrite_the_store_when_the_server_only_renews_the_cookie() {
        let store = MemoryStore::default();
        let jar = SessionJar::load(Box::new(store.clone()));
        jar.store_response(&server(), [SESSION].into_iter());

        jar.store_response(&server(), [SESSION].into_iter());

        assert_eq!(store.writes(), 1);
    }

    #[test]
    fn saves_a_new_session_id() {
        let store = MemoryStore::default();
        let jar = SessionJar::load(Box::new(store.clone()));
        jar.store_response(&server(), [SESSION].into_iter());

        jar.store_response(
            &server(),
            ["app-session=s2; Path=/; Max-Age=7776000; HttpOnly"].into_iter(),
        );

        assert!(store.secret().unwrap().contains("s2"));
    }

    #[test]
    fn clears_the_store_when_the_server_expires_the_session() {
        let store = MemoryStore::default();
        let jar = SessionJar::load(Box::new(store.clone()));
        jar.store_response(&server(), [SESSION].into_iter());

        jar.store_response(&server(), ["app-session=; Path=/; Max-Age=0"].into_iter());

        assert_eq!(store.secret(), None);
        assert_eq!(jar.request_header(&server()), None);
    }

    #[test]
    fn restores_the_session_of_the_last_run() {
        let store = MemoryStore::default();
        SessionJar::load(Box::new(store.clone())).store_response(&server(), [SESSION].into_iter());

        let jar = SessionJar::load(Box::new(store.clone()));

        assert_eq!(
            jar.request_header(&server()).as_deref(),
            Some("app-session=s1")
        );
    }

    #[test]
    fn forgets_unreadable_saved_cookies() {
        let store = MemoryStore::default();
        store.save("not json").unwrap();

        let jar = SessionJar::load(Box::new(store));

        assert_eq!(jar.request_header(&server()), None);
    }

    #[test]
    fn saves_again_on_flush() {
        let store = MemoryStore::default();
        let jar = SessionJar::load(Box::new(store.clone()));
        jar.store_response(&server(), [SESSION].into_iter());

        jar.flush();

        assert_eq!(store.writes(), 2);
        assert!(store.secret().unwrap().contains("s1"));
    }

    #[test]
    fn the_empty_store_saves_nothing() {
        let jar = SessionJar::load(Box::new(NoStore));
        jar.store_response(&server(), [SESSION].into_iter());

        assert_eq!(NoStore.load(), None);
        assert_eq!(
            jar.request_header(&server()).as_deref(),
            Some("app-session=s1")
        );
    }
}
