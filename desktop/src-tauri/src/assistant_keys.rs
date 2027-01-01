//! The AI assistant's provider keys (SPEC §8.7, §8.10, issue #111), kept in
//! the system's keychain (`keychain`) instead of the webview's storage.
//!
//! One keychain item per account of the app ([`account`]), holding the keys
//! as the SPA sends them (a JSON object, one key per provider): the SPA
//! reads them when an account opens, writes them when the user changes one
//! and forgets them on sign-out with local data erased
//! (`web/src/composables/useKeychainRef.ts`). Nothing here talks to a
//! provider: the calls still leave from the SPA.
//!
//! Without a secure store (a Linux session with no Secret Service, or a
//! keychain that cannot be opened) every command fails with
//! [`NO_KEYCHAIN`]; the SPA then keeps the keys in its storage, as the web
//! app does.

use tauri::Manager;

use crate::keychain::secure_store;
use crate::session_jar::SecretStore;

/// Error of every command when this system has no secure store.
pub const NO_KEYCHAIN: &str = "no_keychain";
/// Error of a user id that cannot name a keychain item.
pub const INVALID_USER: &str = "invalid_user";
/// Error of keys that are not a JSON object of at most [`MAX_KEYS`] bytes.
pub const INVALID_KEYS: &str = "invalid_keys";

/// Largest saved value: eleven providers with keys of 500 characters take
/// about 6 KB of JSON (up to three bytes a character).
pub const MAX_KEYS: usize = 32 * 1024;

/// Opens the store of a keychain account, `None` when there is no secure store.
pub type OpenStore = Box<dyn Fn(&str) -> Option<Box<dyn SecretStore>> + Send + Sync>;

/// The keychain items of the assistant's keys.
pub struct AssistantKeys {
    open: OpenStore,
}

/// Whether `user_id` (a UUID from the server) may name a keychain item:
/// it cannot reach the session cookie or the local server's token. Nor can it
/// reach another file (`outbox_backup`).
pub fn valid_user(user_id: &str) -> bool {
    (1..=64).contains(&user_id.len())
        && user_id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-')
}

/// The keychain account of `user_id`'s keys.
pub fn account(user_id: &str) -> Result<String, String> {
    if !valid_user(user_id) {
        return Err(INVALID_USER.into());
    }
    Ok(format!("assistant-keys:{user_id}"))
}

impl AssistantKeys {
    pub fn new(open: OpenStore) -> Self {
        Self { open }
    }

    /// The keys of the system's keychain, under the app's `identifier`.
    pub fn system(identifier: String) -> Self {
        Self::new(Box::new(move |account| secure_store(&identifier, account)))
    }

    fn store(&self, user_id: &str) -> Result<Box<dyn SecretStore>, String> {
        let account = account(user_id)?;
        (self.open)(&account).ok_or_else(|| NO_KEYCHAIN.into())
    }

    /// The saved keys of `user_id`, `None` when there are none.
    pub fn load(&self, user_id: &str) -> Result<Option<String>, String> {
        Ok(self.store(user_id)?.load())
    }

    /// Replaces the saved keys of `user_id`.
    pub fn save(&self, user_id: &str, keys: &str) -> Result<(), String> {
        let store = self.store(user_id)?;
        let object = keys.len() <= MAX_KEYS
            && serde_json::from_str::<serde_json::Value>(keys).is_ok_and(|value| value.is_object());
        if !object {
            return Err(INVALID_KEYS.into());
        }
        store.save(keys)
    }

    /// Forgets the saved keys of `user_id`; none saved is not an error.
    pub fn clear(&self, user_id: &str) -> Result<(), String> {
        self.store(user_id)?.clear()
    }
}

/// The saved keys of the account `user_id`.
#[tauri::command]
pub fn assistant_keys_load(
    keys: tauri::State<'_, AssistantKeys>,
    user_id: String,
) -> Result<Option<String>, String> {
    keys.load(&user_id)
}

/// Saves the keys of the account `user_id` (a JSON object).
#[tauri::command]
pub fn assistant_keys_save(
    keys: tauri::State<'_, AssistantKeys>,
    user_id: String,
    value: String,
) -> Result<(), String> {
    keys.save(&user_id, &value)
}

/// Forgets the keys of the account `user_id`.
#[tauri::command]
pub fn assistant_keys_clear(
    keys: tauri::State<'_, AssistantKeys>,
    user_id: String,
) -> Result<(), String> {
    keys.clear(&user_id)
}

/// Registers the keychain items under the app's identifier.
pub fn manage<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
    app.manage(AssistantKeys::system(app.config().identifier.clone()));
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;
    use std::sync::{Arc, Mutex};

    type Items = Arc<Mutex<HashMap<String, String>>>;

    /// One keychain item in memory, among `items`.
    struct MemoryItem {
        items: Items,
        account: String,
    }

    impl SecretStore for MemoryItem {
        fn load(&self) -> Option<String> {
            self.items.lock().unwrap().get(&self.account).cloned()
        }
        fn save(&self, secret: &str) -> Result<(), String> {
            self.items
                .lock()
                .unwrap()
                .insert(self.account.clone(), secret.to_owned());
            Ok(())
        }
        fn clear(&self) -> Result<(), String> {
            self.items.lock().unwrap().remove(&self.account);
            Ok(())
        }
    }

    fn keychain() -> (AssistantKeys, Items) {
        let items: Items = Arc::default();
        let shared = items.clone();
        let keys = AssistantKeys::new(Box::new(move |account| {
            Some(Box::new(MemoryItem {
                items: shared.clone(),
                account: account.to_owned(),
            }) as Box<dyn SecretStore>)
        }));
        (keys, items)
    }

    const USER: &str = "0193b6f2-7c1a-7000-8000-000000000001";
    const OTHER: &str = "0193b6f2-7c1a-7000-8000-000000000002";
    const KEYS: &str = r#"{"anthropic":"sk-ant-test","openai":""}"#;

    #[test]
    fn keeps_the_keys_of_an_account_in_its_own_item() {
        let (keys, items) = keychain();

        keys.save(USER, KEYS).unwrap();

        assert_eq!(keys.load(USER).unwrap().as_deref(), Some(KEYS));
        assert_eq!(
            items.lock().unwrap().keys().cloned().collect::<Vec<_>>(),
            vec![format!("assistant-keys:{USER}")]
        );
    }

    #[test]
    fn gives_nothing_before_any_key_is_saved() {
        let (keys, _) = keychain();

        assert_eq!(keys.load(USER).unwrap(), None);
    }

    #[test]
    fn never_gives_the_keys_of_another_account() {
        let (keys, _) = keychain();
        keys.save(USER, KEYS).unwrap();

        assert_eq!(keys.load(OTHER).unwrap(), None);
    }

    #[test]
    fn forgets_the_keys_of_an_account_only() {
        let (keys, _) = keychain();
        keys.save(USER, KEYS).unwrap();
        keys.save(OTHER, KEYS).unwrap();

        keys.clear(USER).unwrap();

        assert_eq!(keys.load(USER).unwrap(), None);
        assert_eq!(keys.load(OTHER).unwrap().as_deref(), Some(KEYS));
    }

    #[test]
    fn refuses_a_user_id_that_could_name_another_item() {
        let (keys, items) = keychain();

        for user in ["", "../session-cookies", "a:b", &"a".repeat(65)] {
            assert_eq!(keys.save(user, KEYS), Err(INVALID_USER.into()));
            assert_eq!(keys.load(user), Err(INVALID_USER.into()));
        }
        assert!(items.lock().unwrap().is_empty());
    }

    #[test]
    fn refuses_keys_that_are_not_a_json_object() {
        let (keys, items) = keychain();

        for value in ["not json", "[]", "\"sk\"", "null"] {
            assert_eq!(keys.save(USER, value), Err(INVALID_KEYS.into()));
        }
        assert!(items.lock().unwrap().is_empty());
    }

    #[test]
    fn refuses_oversized_keys() {
        let (keys, _) = keychain();
        let value = format!(r#"{{"anthropic":"{}"}}"#, "k".repeat(MAX_KEYS));

        assert_eq!(keys.save(USER, &value), Err(INVALID_KEYS.into()));
    }

    #[test]
    fn says_when_there_is_no_keychain() {
        let keys = AssistantKeys::new(Box::new(|_| None));

        assert_eq!(keys.load(USER), Err(NO_KEYCHAIN.into()));
        assert_eq!(keys.save(USER, KEYS), Err(NO_KEYCHAIN.into()));
        assert_eq!(keys.clear(USER), Err(NO_KEYCHAIN.into()));
    }
}
