//! The phone app's copy of the changes not sent yet (SPEC §8.10 ter, issue
//! #97): the system may erase the storage of a web view, never the app's own
//! files.
//!
//! One file per account of the app, holding what the SPA gives
//! (`web/src/db/outbox_backup.ts`): it writes the file each time the queue
//! changes, reads it when it opens an account, and erases it once all is sent
//! or when the user signs out with the local data erased. Nothing here reads
//! what it holds.
//!
//! The images still to upload have a file each, in a folder of the account
//! (issue #518): one is written once, not at each change of the queue.

use std::fs::{self, File};
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::Deserialize;

use crate::assistant_keys::{valid_user, INVALID_USER};

const INVALID_IMAGE: &str = "invalid image id";

/// Which image a message carries; its bytes follow.
#[derive(Debug, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ImageHead {
    pub user_id: String,
    pub id: String,
}

/// The copies, one file per account in `dir`.
pub struct OutboxBackup {
    /// Held while a file is read or written: one operation at a time.
    dir: Mutex<PathBuf>,
}

fn file(dir: &Path, user_id: &str) -> Result<PathBuf, String> {
    if !valid_user(user_id) {
        return Err(INVALID_USER.into());
    }
    Ok(dir.join(format!("{user_id}.json")))
}

/// The folder of the images of `user_id`.
fn images(dir: &Path, user_id: &str) -> Result<PathBuf, String> {
    if !valid_user(user_id) {
        return Err(INVALID_USER.into());
    }
    Ok(dir.join(user_id))
}

/// The file of an image: its id is a UUID, like an account's.
fn image(dir: &Path, user_id: &str, id: &str) -> Result<PathBuf, String> {
    if !valid_user(id) {
        return Err(INVALID_IMAGE.into());
    }
    Ok(images(dir, user_id)?.join(id))
}

/// Replaces `path` in one step: an app ended halfway leaves the previous
/// copy, never half of the new one.
fn replace(path: &Path, value: &[u8]) -> std::io::Result<()> {
    let partial = path.with_extension("partial");
    let mut file = File::create(&partial)?;
    file.write_all(value)?;
    file.sync_all()?;
    fs::rename(&partial, path)
}

/// `None` rather than an error for a file that does not exist.
fn existing<T>(result: std::io::Result<T>) -> Result<Option<T>, String> {
    match result {
        Ok(value) => Ok(Some(value)),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error.to_string()),
    }
}

impl OutboxBackup {
    pub fn new(dir: PathBuf) -> Self {
        Self {
            dir: Mutex::new(dir),
        }
    }

    fn dir(&self) -> std::sync::MutexGuard<'_, PathBuf> {
        self.dir.lock().unwrap_or_else(|held| held.into_inner())
    }

    /// The copy of `user_id`, `None` when there is none.
    pub fn load(&self, user_id: &str) -> Result<Option<String>, String> {
        let dir = self.dir();
        existing(fs::read_to_string(file(&dir, user_id)?))
    }

    /// Replaces the copy of `user_id`.
    pub fn save(&self, user_id: &str, value: &str) -> Result<(), String> {
        let dir = self.dir();
        let path = file(&dir, user_id)?;
        fs::create_dir_all(&*dir)
            .and_then(|()| replace(&path, value.as_bytes()))
            .map_err(|error| error.to_string())
    }

    /// The bytes of a saved image, `None` when it has no file.
    pub fn load_image(&self, user_id: &str, id: &str) -> Result<Option<Vec<u8>>, String> {
        let dir = self.dir();
        existing(fs::read(image(&dir, user_id, id)?))
    }

    /// Saves an image of `user_id`.
    pub fn save_image(&self, user_id: &str, id: &str, bytes: &[u8]) -> Result<(), String> {
        let dir = self.dir();
        let path = image(&dir, user_id, id)?;
        fs::create_dir_all(images(&dir, user_id)?)
            .and_then(|()| replace(&path, bytes))
            .map_err(|error| error.to_string())
    }

    /// Erases the images of `user_id` that are not in `keep`, and what a cut
    /// save left. Gives the ids of `keep` that have a file.
    pub fn prune_images(&self, user_id: &str, keep: &[String]) -> Result<Vec<String>, String> {
        let dir = self.dir();
        let Some(entries) = existing(fs::read_dir(images(&dir, user_id)?))? else {
            return Ok(Vec::new());
        };
        let mut kept = Vec::new();
        for entry in entries {
            let entry = entry.map_err(|error| error.to_string())?;
            match entry.file_name().into_string() {
                Ok(name) if keep.contains(&name) => kept.push(name),
                _ => {
                    existing(fs::remove_file(entry.path()))?;
                }
            }
        }
        Ok(kept)
    }

    /// Erases the copy of `user_id`, images included; none saved is not an error.
    pub fn clear(&self, user_id: &str) -> Result<(), String> {
        let dir = self.dir();
        let path = file(&dir, user_id)?;
        existing(fs::remove_file(path.with_extension("partial")))?;
        existing(fs::remove_file(path))?;
        existing(fs::remove_dir_all(images(&dir, user_id)?)).map(|_| ())
    }
}

#[cfg(mobile)]
pub use commands::*;

/// Off the main thread (`async`): a long queue must not hold the interface.
#[cfg(mobile)]
mod commands {
    use tauri::ipc::{Request, Response};
    use tauri::{Manager, State};

    use super::{ImageHead, OutboxBackup};
    use crate::server_api::{decode_frame, message_of};

    /// The copy of the account `user_id`.
    #[tauri::command(async)]
    pub fn outbox_backup_load(
        backup: State<'_, OutboxBackup>,
        user_id: String,
    ) -> Result<Option<String>, String> {
        backup.load(&user_id)
    }

    /// Replaces the copy of the account `user_id`.
    #[tauri::command(async)]
    pub fn outbox_backup_save(
        backup: State<'_, OutboxBackup>,
        user_id: String,
        value: String,
    ) -> Result<(), String> {
        backup.save(&user_id, &value).inspect_err(|error| {
            eprintln!("could not save the changes not sent yet: {error}");
        })
    }

    /// Erases the copy of the account `user_id`.
    #[tauri::command(async)]
    pub fn outbox_backup_clear(
        backup: State<'_, OutboxBackup>,
        user_id: String,
    ) -> Result<(), String> {
        backup.clear(&user_id)
    }

    /// The bytes of a saved image; none when it has no file (an image is never empty).
    #[tauri::command(async)]
    pub fn outbox_backup_load_image(
        backup: State<'_, OutboxBackup>,
        user_id: String,
        id: String,
    ) -> Result<Response, String> {
        let bytes = backup.load_image(&user_id, &id)?;
        Ok(Response::new(bytes.unwrap_or_default()))
    }

    /// Saves an image: a framed message, an [`ImageHead`] then the bytes.
    #[tauri::command(async)]
    pub fn outbox_backup_save_image(
        backup: State<'_, OutboxBackup>,
        request: Request<'_>,
    ) -> Result<(), String> {
        let message = message_of(&request)?;
        let (head, bytes) = decode_frame::<ImageHead>(&message)?;
        backup
            .save_image(&head.user_id, &head.id, bytes)
            .inspect_err(|error| eprintln!("could not save an image not sent yet: {error}"))
    }

    /// Erases the images that are not in `keep`; gives those that have a file.
    #[tauri::command(async)]
    pub fn outbox_backup_prune_images(
        backup: State<'_, OutboxBackup>,
        user_id: String,
        keep: Vec<String>,
    ) -> Result<Vec<String>, String> {
        backup.prune_images(&user_id, &keep)
    }

    /// Keeps the copies in the app's data folder, which the system never
    /// empties (unlike its caches).
    pub fn manage<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> tauri::Result<()> {
        app.manage(OutboxBackup::new(app.path().app_data_dir()?.join("outbox")));
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU32, Ordering};

    const USER: &str = "0193b6f2-7c1a-7000-8000-000000000001";
    const OTHER: &str = "0193b6f2-7c1a-7000-8000-000000000002";

    /// A folder of its own, erased at the end of the test.
    struct Folder(PathBuf);

    impl Folder {
        fn new() -> Self {
            static NEXT: AtomicU32 = AtomicU32::new(0);
            let name = format!(
                "outbox-backup-{}-{}",
                std::process::id(),
                NEXT.fetch_add(1, Ordering::Relaxed)
            );
            Self(std::env::temp_dir().join(name))
        }

        fn backup(&self) -> OutboxBackup {
            OutboxBackup::new(self.0.join("outbox"))
        }

        fn files(&self) -> Vec<String> {
            fs::read_dir(self.0.join("outbox"))
                .map(|entries| {
                    entries
                        .map(|entry| entry.unwrap().file_name().into_string().unwrap())
                        .collect()
                })
                .unwrap_or_default()
        }
    }

    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn gives_back_the_last_copy_after_a_relaunch() {
        let folder = Folder::new();
        folder.backup().save(USER, "first, longer").unwrap();
        folder.backup().save(USER, "second").unwrap();

        assert_eq!(folder.backup().load(USER), Ok(Some("second".into())));
        assert_eq!(folder.files(), vec![format!("{USER}.json")]);
    }

    #[test]
    fn has_no_copy_before_the_first_save() {
        let folder = Folder::new();

        assert_eq!(folder.backup().load(USER), Ok(None));
        assert_eq!(folder.backup().clear(USER), Ok(()));
    }

    #[test]
    fn erases_the_copy_of_one_account_only() {
        let folder = Folder::new();
        let backup = folder.backup();
        backup.save(USER, "mine").unwrap();
        backup.save(OTHER, "theirs").unwrap();

        backup.clear(USER).unwrap();

        assert_eq!(backup.load(USER), Ok(None));
        assert_eq!(backup.load(OTHER), Ok(Some("theirs".into())));
    }

    #[test]
    fn keeps_the_previous_copy_when_a_save_is_cut() {
        let folder = Folder::new();
        let backup = folder.backup();
        backup.save(USER, "whole").unwrap();
        fs::write(
            folder.0.join("outbox").join(format!("{USER}.partial")),
            "ha",
        )
        .unwrap();

        assert_eq!(backup.load(USER), Ok(Some("whole".into())));
        backup.clear(USER).unwrap();
        assert!(folder.files().is_empty());
    }

    #[test]
    fn gives_back_an_image_after_a_relaunch() {
        let folder = Folder::new();
        folder.backup().save_image(USER, "i1", &[0, 255]).unwrap();

        let backup = folder.backup();

        assert_eq!(backup.load_image(USER, "i1"), Ok(Some(vec![0, 255])));
        assert_eq!(backup.load_image(USER, "i2"), Ok(None));
        assert_eq!(backup.load_image(OTHER, "i1"), Ok(None));
    }

    #[test]
    fn prunes_the_images_sent_and_what_a_cut_save_left() {
        let folder = Folder::new();
        let backup = folder.backup();
        backup.save_image(USER, "sent", b"a").unwrap();
        backup.save_image(USER, "waiting", b"b").unwrap();
        backup.save_image(OTHER, "theirs", b"c").unwrap();
        let images = folder.0.join("outbox").join(USER);
        fs::write(images.join("cut.partial"), "ha").unwrap();

        let keep = ["waiting".to_owned(), "not-saved".to_owned()];
        let kept = backup.prune_images(USER, &keep);

        assert_eq!(kept, Ok(vec!["waiting".to_owned()]));
        assert_eq!(fs::read_dir(images).unwrap().count(), 1);
        assert_eq!(backup.load_image(OTHER, "theirs"), Ok(Some(b"c".to_vec())));
    }

    #[test]
    fn has_no_image_to_prune_before_the_first_one() {
        assert_eq!(Folder::new().backup().prune_images(USER, &[]), Ok(vec![]));
    }

    #[test]
    fn erases_the_images_with_the_copy() {
        let folder = Folder::new();
        let backup = folder.backup();
        backup.save(USER, "mine").unwrap();
        backup.save_image(USER, "i1", b"a").unwrap();

        backup.clear(USER).unwrap();

        assert!(folder.files().is_empty());
    }

    #[test]
    fn refuses_an_image_id_that_could_name_another_file() {
        let folder = Folder::new();
        let backup = folder.backup();

        for id in ["", "..", "../x", "a.b"] {
            assert_eq!(backup.save_image(USER, id, b"x"), Err(INVALID_IMAGE.into()));
            assert_eq!(backup.load_image(USER, id), Err(INVALID_IMAGE.into()));
        }
        assert!(folder.files().is_empty());
    }

    #[test]
    fn reads_the_head_the_page_writes() {
        let head: ImageHead = serde_json::from_str(r#"{"userId":"u","id":"i"}"#).unwrap();

        assert_eq!((head.user_id.as_str(), head.id.as_str()), ("u", "i"));
    }

    #[test]
    fn refuses_a_user_id_that_could_name_another_file() {
        let folder = Folder::new();
        let backup = folder.backup();

        for user in ["", "../session", "a/b", "a.b"] {
            assert_eq!(backup.save(user, "x"), Err(INVALID_USER.into()));
            assert_eq!(backup.load(user), Err(INVALID_USER.into()));
            assert_eq!(backup.clear(user), Err(INVALID_USER.into()));
            assert_eq!(
                backup.save_image(user, "i1", b"x"),
                Err(INVALID_USER.into())
            );
            assert_eq!(backup.prune_images(user, &[]), Err(INVALID_USER.into()));
        }
        assert!(folder.files().is_empty());
    }
}
