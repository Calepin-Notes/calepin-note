//! The system's own secret store, one item per secret: the macOS or iOS
//! keychain, the Windows Credential Manager, or the Secret Service on Linux (GNOME
//! Keyring, KWallet, KeePassXC…). It keeps the session cookie
//! (`session_jar`), the local HTTP server's token (`local_api`) and the AI
//! assistant's keys (`assistant_keys`) between two launches, never in a
//! plain file (issues #113, #197).
//!
//! A system without one (a Linux session with no Secret Service) gets
//! [`NoStore`], or `None` from [`secure_store`]: the secrets then last as
//! long as the app.

use std::sync::Arc;

use keyring_core::{CredentialStore, Entry, Error};

use crate::session_jar::{NoStore, SecretStore};

/// One item of the system's store, holding a text of any length.
#[cfg(not(windows))]
struct KeychainStore {
    entry: Entry,
}

#[cfg(not(windows))]
impl SecretStore for KeychainStore {
    fn load(&self) -> Option<String> {
        match self.entry.get_password() {
            Ok(secret) => Some(secret),
            Err(Error::NoEntry) => None,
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
        delete(&self.entry)
    }
}

/// Deletes an item; none to delete is not an error.
fn delete(entry: &Entry) -> Result<(), String> {
    match entry.delete_credential() {
        Ok(()) | Err(Error::NoEntry) => Ok(()),
        Err(error) => Err(error.to_string()),
    }
}

/// The store of this system.
#[cfg(target_os = "macos")]
fn credential_store() -> Result<Arc<CredentialStore>, Error> {
    Ok(apple_native_keyring_store::keychain::Store::new()?)
}

/// The store of this system: the app's own items, readable once the phone is
/// unlocked.
#[cfg(target_os = "ios")]
fn credential_store() -> Result<Arc<CredentialStore>, Error> {
    Ok(apple_native_keyring_store::protected::Store::new()?)
}

/// Android has no store yet (docs/mobile-app-plan.md): the secrets last as
/// long as the app.
#[cfg(target_os = "android")]
fn credential_store() -> Result<Arc<CredentialStore>, Error> {
    Err(Error::NoDefaultStore)
}

/// The store of this system: fails when no Secret Service answers.
#[cfg(target_os = "linux")]
fn credential_store() -> Result<Arc<CredentialStore>, Error> {
    Ok(zbus_secret_service_keyring_store::Store::new()?)
}

/// The store of this system.
#[cfg(windows)]
fn credential_store() -> Result<Arc<CredentialStore>, Error> {
    Ok(windows_native_keyring_store::Store::new()?)
}

/// The item `account` of the app whose identifier is `service`.
#[cfg(not(windows))]
fn open(service: &str, account: &str) -> Result<Box<dyn SecretStore>, Error> {
    let entry = Entry::new_in_store(&credential_store()?, service, account)?;
    Ok(Box::new(KeychainStore { entry }))
}

/// The item `account` of the app whose identifier is `service`, in as many
/// credentials as its length needs.
#[cfg(windows)]
fn open(service: &str, account: &str) -> Result<Box<dyn SecretStore>, Error> {
    let items = parts::Credentials::new(credential_store()?, service);
    Ok(Box::new(parts::PartedStore::new(items, account)))
}

/// The system's secret store for the secret `account` of the app
/// `identifier` (the item's service), `None` when this system has none the
/// app can use.
pub fn secure_store(identifier: &str, account: &str) -> Option<Box<dyn SecretStore>> {
    match open(identifier, account) {
        Ok(store) => Some(store),
        Err(error) => {
            eprintln!("no keychain for {account}: {error}");
            None
        }
    }
}

/// The store of this system for the secret `account` of the app
/// `identifier`: `session_jar::SESSION_ACCOUNT`, or the local HTTP server's
/// token (`local_api::TOKEN_ACCOUNT`); without a secure store the secret
/// lasts as long as the app.
pub fn system_store(identifier: &str, account: &str) -> Box<dyn SecretStore> {
    secure_store(identifier, account).unwrap_or_else(|| Box::new(NoStore))
}

/// Windows holds at most 2560 bytes in a credential, less than the AI
/// assistant's keys may take: a secret is cut into numbered credentials.
/// Compiled for the tests of every system, used on Windows only.
#[cfg(any(windows, test))]
mod parts {
    use sha2::{Digest, Sha256};

    use crate::session_jar::SecretStore;

    /// Largest value of a credential (`CRED_MAX_CREDENTIAL_BLOB_SIZE`).
    pub const PART_BYTES: usize = 5 * 512;
    /// Bytes of the first part's header: the number of parts (little
    /// endian), then the SHA-256 of the whole secret.
    const HEADER_BYTES: usize = 4 + 32;
    /// More parts than any secret of the app needs: a damaged header never
    /// asks for thousands of reads.
    const MAX_PARTS: usize = 64;

    /// Small values under a name.
    pub trait Items: Send + Sync {
        fn get(&self, name: &str) -> Result<Option<Vec<u8>>, String>;
        fn set(&self, name: &str, value: &[u8]) -> Result<(), String>;
        /// Nothing to delete is not an error.
        fn delete(&self, name: &str) -> Result<(), String>;
    }

    /// A secret cut into items of at most [`PART_BYTES`]: `account`, then
    /// `account#1`, `account#2`…
    pub struct PartedStore<I> {
        items: I,
        account: String,
    }

    impl<I: Items> PartedStore<I> {
        pub fn new(items: I, account: &str) -> Self {
            Self {
                items,
                account: account.to_owned(),
            }
        }

        fn name(&self, part: usize) -> String {
            match part {
                0 => self.account.clone(),
                part => format!("{}#{part}", self.account),
            }
        }

        /// Deletes the parts from `first` on, up to the first missing one.
        fn delete_from(&self, first: usize) -> Result<(), String> {
            for part in first..MAX_PARTS {
                let name = self.name(part);
                if self.items.get(&name)?.is_none() {
                    break;
                }
                self.items.delete(&name)?;
            }
            Ok(())
        }

        /// The secret, `None` when there is none or when its parts do not
        /// belong together (a save cut short).
        fn read(&self) -> Result<Option<String>, String> {
            let Some(first) = self.items.get(&self.account)? else {
                return Ok(None);
            };
            let Some((header, start)) = first.split_at_checked(HEADER_BYTES) else {
                return Ok(None);
            };
            let (count, digest) = header.split_at(4);
            let count = u32::from_le_bytes(count.try_into().expect("four bytes")) as usize;
            if !(1..=MAX_PARTS).contains(&count) {
                return Ok(None);
            }
            let mut secret = start.to_vec();
            for part in 1..count {
                match self.items.get(&self.name(part))? {
                    Some(bytes) => secret.extend(bytes),
                    None => return Ok(None),
                }
            }
            if Sha256::digest(&secret).as_slice() != digest {
                return Ok(None);
            }
            Ok(String::from_utf8(secret).ok())
        }
    }

    impl<I: Items> SecretStore for PartedStore<I> {
        fn load(&self) -> Option<String> {
            self.read().unwrap_or_else(|error| {
                eprintln!("could not read a credential: {error}");
                None
            })
        }

        fn save(&self, secret: &str) -> Result<(), String> {
            let bytes = secret.as_bytes();
            let (start, rest) = bytes.split_at(bytes.len().min(PART_BYTES - HEADER_BYTES));
            let rest: Vec<&[u8]> = rest.chunks(PART_BYTES).collect();
            let count = rest.len() + 1;
            if count > MAX_PARTS {
                return Err("secret too long".into());
            }
            for (index, chunk) in rest.iter().enumerate() {
                self.items.set(&self.name(index + 1), chunk)?;
            }
            // Last: it is what makes the other parts count.
            let mut first = Vec::with_capacity(HEADER_BYTES + start.len());
            first.extend((count as u32).to_le_bytes());
            first.extend(Sha256::digest(bytes));
            first.extend(start);
            self.items.set(&self.account, &first)?;
            // What a longer secret left behind.
            self.delete_from(count)
        }

        fn clear(&self) -> Result<(), String> {
            self.items.delete(&self.account)?;
            self.delete_from(1)
        }
    }

    /// The Windows Credential Manager, under the app's identifier.
    #[cfg(windows)]
    pub struct Credentials {
        store: std::sync::Arc<keyring_core::CredentialStore>,
        service: String,
    }

    #[cfg(windows)]
    impl Credentials {
        pub fn new(store: std::sync::Arc<keyring_core::CredentialStore>, service: &str) -> Self {
            Self {
                store,
                service: service.to_owned(),
            }
        }

        /// Kept on this device: by default a credential would follow the
        /// user's roaming profile to the other computers of a domain.
        fn entry(&self, name: &str) -> Result<keyring_core::Entry, String> {
            let modifiers = std::collections::HashMap::from([("persistence", "local")]);
            self.store
                .build(&self.service, name, Some(&modifiers))
                .map_err(|e| e.to_string())
        }
    }

    #[cfg(windows)]
    impl Items for Credentials {
        fn get(&self, name: &str) -> Result<Option<Vec<u8>>, String> {
            match self.entry(name)?.get_secret() {
                Ok(value) => Ok(Some(value)),
                Err(keyring_core::Error::NoEntry) => Ok(None),
                Err(error) => Err(error.to_string()),
            }
        }

        fn set(&self, name: &str, value: &[u8]) -> Result<(), String> {
            self.entry(name)?
                .set_secret(value)
                .map_err(|e| e.to_string())
        }

        fn delete(&self, name: &str) -> Result<(), String> {
            super::delete(&self.entry(name)?)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::parts::{Items, PartedStore, PART_BYTES};
    use super::*;
    use std::collections::BTreeMap;
    use std::sync::Mutex;

    /// Items in memory, as small as Windows credentials.
    #[derive(Clone, Default)]
    struct MemoryItems(Arc<Mutex<BTreeMap<String, Vec<u8>>>>);

    impl MemoryItems {
        fn names(&self) -> Vec<String> {
            self.0.lock().unwrap().keys().cloned().collect()
        }
    }

    impl Items for MemoryItems {
        fn get(&self, name: &str) -> Result<Option<Vec<u8>>, String> {
            Ok(self.0.lock().unwrap().get(name).cloned())
        }
        fn set(&self, name: &str, value: &[u8]) -> Result<(), String> {
            if value.len() > PART_BYTES {
                return Err("too long".into());
            }
            self.0.lock().unwrap().insert(name.into(), value.to_vec());
            Ok(())
        }
        fn delete(&self, name: &str) -> Result<(), String> {
            self.0.lock().unwrap().remove(name);
            Ok(())
        }
    }

    fn parted() -> (PartedStore<MemoryItems>, MemoryItems) {
        let items = MemoryItems::default();
        (PartedStore::new(items.clone(), "keys"), items)
    }

    /// `length` bytes that no two parts share, accents across the cuts.
    fn secret(length: usize) -> String {
        let mut text: String = (0..)
            .flat_map(|n| format!("é{n}").chars().collect::<Vec<_>>())
            .take(length)
            .collect();
        while text.len() > length {
            text.pop();
        }
        text
    }

    #[test]
    fn keeps_a_short_secret_in_one_item() {
        let (store, items) = parted();

        store.save("s1").unwrap();

        assert_eq!(store.load().as_deref(), Some("s1"));
        assert_eq!(items.names(), ["keys"]);
    }

    #[test]
    fn has_nothing_before_the_first_save() {
        let (store, _) = parted();

        assert_eq!(store.load(), None);
    }

    #[test]
    fn cuts_a_secret_longer_than_an_item() {
        for length in [PART_BYTES - 36, PART_BYTES, 3 * PART_BYTES, 32 * 1024] {
            let (store, _) = parted();
            let long = secret(length);

            store.save(&long).unwrap();

            assert_eq!(store.load(), Some(long));
        }
    }

    #[test]
    fn leaves_no_part_of_a_longer_secret_behind() {
        let (store, items) = parted();
        store.save(&secret(4 * PART_BYTES)).unwrap();

        store.save("short").unwrap();

        assert_eq!(store.load().as_deref(), Some("short"));
        assert_eq!(items.names(), ["keys"]);
    }

    #[test]
    fn clears_every_part() {
        let (store, items) = parted();
        store.save(&secret(4 * PART_BYTES)).unwrap();

        store.clear().unwrap();

        assert_eq!(store.load(), None);
        assert!(items.names().is_empty());
        assert_eq!(store.clear(), Ok(()));
    }

    #[test]
    fn never_gives_parts_of_two_secrets_mixed() {
        let (store, items) = parted();
        store.save(&secret(2 * PART_BYTES)).unwrap();

        // A save cut short after its first write.
        items.set("keys#1", b"newer").unwrap();

        assert_eq!(store.load(), None);
    }

    #[test]
    fn ignores_an_item_it_cannot_read() {
        let (store, items) = parted();

        for value in [&b"short"[..], &[0; 36], &[255; 36]] {
            items.set("keys", value).unwrap();
            assert_eq!(store.load(), None);
        }
    }

    #[test]
    fn refuses_a_secret_of_too_many_parts() {
        let (store, items) = parted();

        assert!(store.save(&secret(65 * PART_BYTES)).is_err());
        assert!(items.names().is_empty());
    }

    /// The real store of this system, from a task of the async runtime as
    /// `api_fetch` uses it. Needs an unlocked store: see desktop/README.md.
    #[tokio::test(flavor = "multi_thread")]
    #[ignore = "writes to the system's keychain"]
    async fn keeps_secrets_in_the_systems_keychain() {
        const SERVICE: &str = "app.example.keychain-test";
        let open = |account| secure_store(SERVICE, account).expect("no keychain on this system");
        let long = secret(32 * 1024);

        open("session").save("s1").unwrap();
        open("session").save("s2").unwrap();
        open("keys").save(&long).unwrap();

        assert_eq!(open("session").load().as_deref(), Some("s2"));
        assert_eq!(open("keys").load(), Some(long));

        open("session").clear().unwrap();
        open("keys").clear().unwrap();

        assert_eq!(open("session").load(), None);
        assert_eq!(open("keys").load(), None);
        assert_eq!(open("session").clear(), Ok(()));
    }
}
