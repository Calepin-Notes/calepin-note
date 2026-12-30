//! Files dropped on a window, on Linux only (issue #468). WebKitGTK gives the
//! page no file of the computer: it hides them on purpose, since a page can
//! write a `file://` address in a drag of its own and would read any file by
//! having it dropped back. macOS and Windows give the page real files, and
//! never run this.
//!
//! The paths are noted here, from GTK's own signals ([`watch`]), and the page
//! still gets its `drop` event, which carries no path. It then asks what was
//! dropped ([`take_dropped_files`]) and reads those files one by one
//! ([`read_dropped_file`]). It never names a path, only the number a listed
//! file was given:
//! - a drag that started in the app is ignored, whatever address it carries;
//! - a drop is listed once, within [`WAITING_TIME`], by the window it fell on;
//! - in a dropped folder, symbolic links are not followed: they may lead out
//!   of it. One dropped itself is what the user picked, and is followed;
//! - a file is read only if it is still the regular file that was listed, and
//!   at most [`MAX_FILE_BYTES`] long.
//!
//! The files stay readable until the page reloads or its window closes, like
//! a file dropped on any web page.

use std::collections::HashMap;
use std::fs::{self, File, Metadata, OpenOptions};
use std::io::Read;
use std::os::unix::fs::{MetadataExt, OpenOptionsExt};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant, UNIX_EPOCH};

use serde::Serialize;
use tauri::ipc::Response;
use tauri::{AppHandle, Manager, Runtime, Webview, WebviewWindow};

/// Longest file read: the largest archive the import takes
/// (`maxArchiveBytes`, web/src/helpers/import_files.ts).
const MAX_FILE_BYTES: u64 = 500 * 1024 * 1024;

/// How long a drop waits for the page, which asks as soon as it gets its event.
const WAITING_TIME: Duration = Duration::from_secs(10);

/// One thing found in a drop, as the page sees it.
#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct DroppedEntry {
    /// Rank of the dropped item it comes from: a folder has many files.
    item: usize,
    /// Path below what was dropped, its own name first.
    path: String,
    #[serde(flatten)]
    kind: EntryKind,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
enum EntryKind {
    File {
        id: u32,
        size: u64,
        /// Last change, in milliseconds since 1970.
        modified: u64,
    },
    /// A folder that was not opened.
    Folder,
    /// Neither a file nor a folder the app may read.
    Unreadable,
}

/// What tells that a file is still the one that was listed.
#[derive(Clone, Copy, Debug, PartialEq)]
struct Identity {
    device: u64,
    inode: u64,
    size: u64,
    modified: (i64, i64),
}

impl Identity {
    fn of(metadata: &Metadata) -> Self {
        Self {
            device: metadata.dev(),
            inode: metadata.ino(),
            size: metadata.len(),
            modified: (metadata.mtime(), metadata.mtime_nsec()),
        }
    }
}

/// A file the page may read.
#[derive(Clone, Debug)]
struct ReadableFile {
    path: PathBuf,
    identity: Identity,
}

#[derive(Default)]
struct WindowDrops {
    /// The last drop, until the page asks for it.
    waiting: Option<(Instant, Vec<PathBuf>)>,
    readable: HashMap<u32, ReadableFile>,
}

#[derive(Default)]
struct Drops {
    windows: HashMap<String, WindowDrops>,
    last_id: u32,
}

/// What the user dropped on each window.
#[derive(Default)]
pub struct DroppedFiles(Mutex<Drops>);

impl DroppedFiles {
    fn drops(&self) -> std::sync::MutexGuard<'_, Drops> {
        self.0.lock().unwrap_or_else(|poison| poison.into_inner())
    }

    /// The user dropped `paths` on the window `label`.
    fn put(&self, label: &str, paths: Vec<PathBuf>, now: Instant) {
        let mut drops = self.drops();
        drops.windows.entry(label.to_owned()).or_default().waiting = Some((now, paths));
    }

    /// The paths waiting for the window, once.
    fn take(&self, label: &str, now: Instant) -> Vec<PathBuf> {
        self.drops()
            .windows
            .get_mut(label)
            .and_then(|window| window.waiting.take())
            .filter(|(since, _)| now.duration_since(*since) <= WAITING_TIME)
            .map(|(_, paths)| paths)
            .unwrap_or_default()
    }

    /// Lets the window read a listed file; returns its number.
    fn allow(&self, label: &str, file: ReadableFile) -> u32 {
        let mut drops = self.drops();
        drops.last_id += 1;
        let id = drops.last_id;
        let window = drops.windows.entry(label.to_owned()).or_default();
        window.readable.insert(id, file);
        id
    }

    fn readable(&self, label: &str, id: u32) -> Option<ReadableFile> {
        self.drops().windows.get(label)?.readable.get(&id).cloned()
    }

    /// The page of the window is gone.
    pub fn forget(&self, label: &str) {
        self.drops().windows.remove(label);
    }

    /// What `paths` hold; folders are read down to their last sub-folder
    /// when `into_folders`.
    fn list(&self, label: &str, paths: Vec<PathBuf>, into_folders: bool) -> Vec<DroppedEntry> {
        let mut entries = Vec::new();
        for (item, dropped) in paths.into_iter().enumerate() {
            let name = display_name(&dropped);
            // A link the user dropped is what they picked: followed, once.
            match dropped.canonicalize() {
                Ok(path) => self.list_path(
                    &Walk {
                        label,
                        item,
                        into_folders,
                    },
                    &path,
                    name,
                    &mut entries,
                ),
                Err(_) => entries.push(DroppedEntry {
                    item,
                    path: name,
                    kind: EntryKind::Unreadable,
                }),
            }
        }
        entries
    }

    fn list_path(&self, walk: &Walk, path: &Path, shown: String, entries: &mut Vec<DroppedEntry>) {
        // Not followed: a link is neither a file nor a folder.
        let kind = match fs::symlink_metadata(path) {
            Ok(metadata) if metadata.is_file() => {
                let identity = Identity::of(&metadata);
                let file = ReadableFile {
                    path: path.to_owned(),
                    identity,
                };
                EntryKind::File {
                    id: self.allow(walk.label, file),
                    size: identity.size,
                    modified: modified_ms(&metadata),
                }
            }
            Ok(metadata) if metadata.is_dir() && walk.into_folders => {
                // Hidden folders (`.git`…) may hold thousands of files, which
                // the import leaves out (`isIgnoredPath`): never opened.
                if is_hidden(path) {
                    return;
                }
                if let Ok(children) = fs::read_dir(path) {
                    let mut children: Vec<_> =
                        children.flatten().map(|child| child.path()).collect();
                    children.sort();
                    for child in children {
                        let shown = format!("{shown}/{}", display_name(&child));
                        self.list_path(walk, &child, shown, entries);
                    }
                    return;
                }
                EntryKind::Unreadable
            }
            Ok(metadata) if metadata.is_dir() => EntryKind::Folder,
            _ => EntryKind::Unreadable,
        };
        entries.push(DroppedEntry {
            item: walk.item,
            path: shown,
            kind,
        });
    }

    /// The bytes of a file listed for this window, at most `max` of them.
    fn read(&self, label: &str, id: u32, max: u64) -> Result<Vec<u8>, String> {
        let file = self.readable(label, id).ok_or("not a dropped file")?;
        read_same_file(&file, max)
    }
}

/// Where a listing stands.
struct Walk<'a> {
    label: &'a str,
    item: usize,
    into_folders: bool,
}

fn display_name(path: &Path) -> String {
    path.file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_default()
}

fn is_hidden(path: &Path) -> bool {
    let name = display_name(path);
    name.starts_with('.') || name == "__MACOSX"
}

fn modified_ms(metadata: &Metadata) -> u64 {
    metadata
        .modified()
        .ok()
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .map_or(0, |since| since.as_millis() as u64)
}

/// Reads `file` if it is still the one listed. The checks are made on the
/// open file: nothing can take its place between them and the reading.
fn read_same_file(file: &ReadableFile, max: u64) -> Result<Vec<u8>, String> {
    let opened = open_without_following(&file.path).map_err(|error| error.to_string())?;
    let metadata = opened.metadata().map_err(|error| error.to_string())?;
    if !metadata.is_file() || Identity::of(&metadata) != file.identity {
        return Err("the file changed since it was dropped".into());
    }
    if metadata.len() > max {
        return Err("the file is too large".into());
    }
    let mut bytes = Vec::with_capacity(metadata.len() as usize);
    // One more byte than allowed: a file that grows meanwhile is refused.
    opened
        .take(max + 1)
        .read_to_end(&mut bytes)
        .map_err(|error| error.to_string())?;
    if bytes.len() as u64 > max {
        return Err("the file is too large".into());
    }
    Ok(bytes)
}

/// A link that took the place of the file is refused, and a pipe that did
/// never blocks the app.
fn open_without_following(path: &Path) -> std::io::Result<File> {
    OpenOptions::new()
        .read(true)
        .custom_flags(libc::O_NOFOLLOW | libc::O_NONBLOCK)
        .open(path)
}

/// The files of this computer among dropped addresses.
fn local_paths<S: AsRef<str>>(uris: &[S]) -> Vec<PathBuf> {
    uris.iter()
        .filter_map(|uri| gtk::glib::filename_from_uri(uri.as_ref()).ok())
        .filter(|(_, host)| {
            host.as_ref()
                .is_none_or(|host| host.is_empty() || host.as_str() == "localhost")
        })
        .map(|(path, _)| path)
        .collect()
}

/// Notes the files dropped on `window`, next to WebKit's own handling of the
/// drag, which goes on as before. To be called once per window.
pub fn watch<R: Runtime>(window: &WebviewWindow<R>) {
    let app = window.app_handle().clone();
    let label = window.label().to_owned();
    let watched = window.with_webview(move |webview| connect(&webview.inner(), app, label));
    if let Err(error) = watched {
        eprintln!("dropped files not available: {error}");
    }
}

fn connect<R: Runtime>(
    webview: &impl gtk::glib::object::IsA<gtk::Widget>,
    app: AppHandle<R>,
    label: String,
) {
    use gtk::prelude::*;
    use std::{cell::RefCell, rc::Rc};

    /// The files a drag holds. The drag itself is kept too: a later one
    /// cannot pass for it.
    type Held = Option<(gtk::gdk::DragContext, Vec<PathBuf>)>;
    let held: Rc<RefCell<Held>> = Rc::default();

    // WebKit asks what a drag holds as soon as it enters the page.
    webview.connect_drag_data_received({
        let held = held.clone();
        move |_, drag, _, _, data, _, _| {
            // A drag of the app: its page may have written any address.
            if drag.drag_get_source_widget().is_some() {
                return;
            }
            let paths = local_paths(&data.uris());
            if !paths.is_empty() {
                held.replace(Some((drag.clone(), paths)));
            }
        }
    });
    // Runs before the page gets its `drop` event.
    webview.connect_drag_drop(move |_, drag, _, _, _| {
        if let Some((from, paths)) = held.take() {
            if &from == drag {
                app.state::<DroppedFiles>()
                    .put(&label, paths, Instant::now());
            }
        }
        false
    });
}

/// What the user just dropped on this window; empty when there is nothing,
/// or when it was already asked. Folders are opened when `into_folders`.
#[tauri::command]
pub async fn take_dropped_files<R: Runtime>(
    webview: Webview<R>,
    into_folders: bool,
) -> Result<Vec<DroppedEntry>, String> {
    // A large folder takes time: read off the async runtime.
    tauri::async_runtime::spawn_blocking(move || {
        let dropped = webview.state::<DroppedFiles>();
        let paths = dropped.take(webview.label(), Instant::now());
        dropped.list(webview.label(), paths, into_folders)
    })
    .await
    .map_err(|error| error.to_string())
}

/// The content of a file [`take_dropped_files`] listed for this window.
#[tauri::command]
pub async fn read_dropped_file<R: Runtime>(
    webview: Webview<R>,
    id: u32,
) -> Result<Response, String> {
    tauri::async_runtime::spawn_blocking(move || {
        webview
            .state::<DroppedFiles>()
            .read(webview.label(), id, MAX_FILE_BYTES)
    })
    .await
    .map_err(|error| error.to_string())?
    .map(Response::new)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::os::unix::fs::symlink;
    use std::sync::atomic::{AtomicU32, Ordering};

    const WINDOW: &str = "main";

    /// A folder of its own, removed at the end of the test.
    struct Folder(PathBuf);

    impl Folder {
        fn new() -> Self {
            static NEXT: AtomicU32 = AtomicU32::new(0);
            let name = format!(
                "file-drop-{}-{}",
                std::process::id(),
                NEXT.fetch_add(1, Ordering::Relaxed)
            );
            let path = std::env::temp_dir().join(name);
            fs::create_dir_all(&path).expect("a folder");
            Self(path.canonicalize().expect("its path"))
        }

        fn file(&self, name: &str, content: &str) -> PathBuf {
            let path = self.0.join(name);
            fs::create_dir_all(path.parent().expect("a parent")).expect("a folder");
            fs::write(&path, content).expect("a file");
            path
        }
    }

    impl Drop for Folder {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    /// Drops `paths` and lists them, as the page does.
    fn drop_on(dropped: &DroppedFiles, paths: &[&Path], into_folders: bool) -> Vec<DroppedEntry> {
        let now = Instant::now();
        let paths = paths.iter().map(|path| path.to_path_buf()).collect();
        dropped.put(WINDOW, paths, now);
        let taken = dropped.take(WINDOW, now);
        dropped.list(WINDOW, taken, into_folders)
    }

    fn id_of(entry: &DroppedEntry) -> u32 {
        match entry.kind {
            EntryKind::File { id, .. } => id,
            _ => panic!("not a file: {entry:?}"),
        }
    }

    fn paths_of(entries: &[DroppedEntry]) -> Vec<&str> {
        entries.iter().map(|entry| entry.path.as_str()).collect()
    }

    fn read(dropped: &DroppedFiles, id: u32) -> Result<Vec<u8>, String> {
        dropped.read(WINDOW, id, MAX_FILE_BYTES)
    }

    #[test]
    fn a_dropped_file_is_read() {
        let folder = Folder::new();
        let dropped = DroppedFiles::default();
        let entries = drop_on(&dropped, &[&folder.file("a.md", "hello")], true);
        assert_eq!(paths_of(&entries), ["a.md"]);
        assert_eq!(read(&dropped, id_of(&entries[0])), Ok(b"hello".to_vec()));
    }

    #[test]
    fn a_file_that_was_not_dropped_has_no_number() {
        let folder = Folder::new();
        let dropped = DroppedFiles::default();
        folder.file("secret.md", "secret");
        let entries = drop_on(&dropped, &[&folder.file("a.md", "hello")], true);
        assert_eq!(entries.len(), 1);
        for id in [0, id_of(&entries[0]) + 1, u32::MAX] {
            assert!(read(&dropped, id).is_err(), "{id}");
        }
    }

    #[test]
    fn nothing_is_listed_without_a_drop() {
        let dropped = DroppedFiles::default();
        assert!(dropped.take(WINDOW, Instant::now()).is_empty());
    }

    #[test]
    fn a_drop_is_listed_once() {
        let dropped = DroppedFiles::default();
        let now = Instant::now();
        dropped.put(WINDOW, vec!["/a".into()], now);
        assert_eq!(dropped.take(WINDOW, now).len(), 1);
        assert!(dropped.take(WINDOW, now).is_empty());
    }

    #[test]
    fn a_drop_no_one_asked_for_is_lost() {
        let dropped = DroppedFiles::default();
        let now = Instant::now();
        dropped.put(WINDOW, vec!["/a".into()], now);
        let late = now + WAITING_TIME + Duration::from_secs(1);
        assert!(dropped.take(WINDOW, late).is_empty());
    }

    #[test]
    fn a_window_neither_lists_nor_reads_the_drop_of_another() {
        let folder = Folder::new();
        let dropped = DroppedFiles::default();
        let entries = drop_on(&dropped, &[&folder.file("a.md", "hello")], true);
        dropped.put(WINDOW, vec!["/a".into()], Instant::now());
        assert!(dropped.take("note-1", Instant::now()).is_empty());
        let id = id_of(&entries[0]);
        assert!(dropped.read("note-1", id, MAX_FILE_BYTES).is_err());
    }

    #[test]
    fn a_page_that_is_gone_leaves_nothing_readable() {
        let folder = Folder::new();
        let dropped = DroppedFiles::default();
        let entries = drop_on(&dropped, &[&folder.file("a.md", "hello")], true);
        dropped.forget(WINDOW);
        assert!(read(&dropped, id_of(&entries[0])).is_err());
    }

    #[test]
    fn a_folder_is_read_down_to_its_last_sub_folder() {
        let folder = Folder::new();
        let dropped = DroppedFiles::default();
        folder.file("work/b/c/deep.md", "deep");
        folder.file("work/a.md", "a");
        let entries = drop_on(&dropped, &[&folder.0.join("work")], true);
        assert_eq!(paths_of(&entries), ["work/a.md", "work/b/c/deep.md"]);
        assert_eq!(read(&dropped, id_of(&entries[1])), Ok(b"deep".to_vec()));
    }

    #[test]
    fn a_folder_is_left_closed_when_not_asked_to_open_it() {
        let folder = Folder::new();
        let dropped = DroppedFiles::default();
        folder.file("work/a.md", "a");
        let entries = drop_on(&dropped, &[&folder.0.join("work")], false);
        assert_eq!(paths_of(&entries), ["work"]);
        assert_eq!(entries[0].kind, EntryKind::Folder);
    }

    #[test]
    fn hidden_folders_are_not_opened() {
        let folder = Folder::new();
        let dropped = DroppedFiles::default();
        folder.file("work/.git/config", "x");
        folder.file("work/a.md", "a");
        let entries = drop_on(&dropped, &[&folder.0.join("work")], true);
        assert_eq!(paths_of(&entries), ["work/a.md"]);
    }

    #[test]
    fn each_file_names_the_dropped_item_it_comes_from() {
        let folder = Folder::new();
        let dropped = DroppedFiles::default();
        folder.file("work/a.md", "a");
        let alone = folder.file("b.md", "b");
        let entries = drop_on(&dropped, &[&folder.0.join("work"), &alone], true);
        let items: Vec<_> = entries.iter().map(|entry| entry.item).collect();
        assert_eq!(items, [0, 1]);
    }

    #[test]
    fn links_in_a_dropped_folder_are_not_followed() {
        let folder = Folder::new();
        let dropped = DroppedFiles::default();
        let secret = folder.file("secret/key.md", "secret");
        folder.file("work/a.md", "a");
        symlink(&secret, folder.0.join("work/file_link.md")).expect("a link");
        symlink(folder.0.join("secret"), folder.0.join("work/folder_link")).expect("a link");
        let entries = drop_on(&dropped, &[&folder.0.join("work")], true);
        assert_eq!(
            paths_of(&entries),
            ["work/a.md", "work/file_link.md", "work/folder_link"]
        );
        assert_eq!(entries[1].kind, EntryKind::Unreadable);
        assert_eq!(entries[2].kind, EntryKind::Unreadable);
    }

    #[test]
    fn a_link_the_user_dropped_is_followed_under_its_own_name() {
        let folder = Folder::new();
        let dropped = DroppedFiles::default();
        let target = folder.file("target.md", "hello");
        let link = folder.0.join("link.md");
        symlink(target, &link).expect("a link");
        let entries = drop_on(&dropped, &[&link], true);
        assert_eq!(paths_of(&entries), ["link.md"]);
        assert_eq!(read(&dropped, id_of(&entries[0])), Ok(b"hello".to_vec()));
    }

    #[test]
    fn a_file_replaced_by_a_link_is_not_read() {
        let folder = Folder::new();
        let dropped = DroppedFiles::default();
        let path = folder.file("a.md", "hello");
        let entries = drop_on(&dropped, &[&path], true);
        fs::remove_file(&path).expect("removed");
        symlink(folder.file("secret.md", "hello"), &path).expect("a link");
        assert!(read(&dropped, id_of(&entries[0])).is_err());
    }

    #[test]
    fn a_file_changed_since_the_drop_is_not_read() {
        let folder = Folder::new();
        let dropped = DroppedFiles::default();
        let path = folder.file("a.md", "hello");
        let entries = drop_on(&dropped, &[&path], true);
        fs::write(&path, "something else").expect("written");
        assert!(read(&dropped, id_of(&entries[0])).is_err());
    }

    #[test]
    fn a_file_too_large_is_not_read() {
        let folder = Folder::new();
        let dropped = DroppedFiles::default();
        let entries = drop_on(&dropped, &[&folder.file("a.md", "hello")], true);
        let id = id_of(&entries[0]);
        assert!(dropped.read(WINDOW, id, 4).is_err());
        assert_eq!(dropped.read(WINDOW, id, 5), Ok(b"hello".to_vec()));
    }

    #[test]
    fn what_is_missing_or_no_regular_file_is_unreadable() {
        let folder = Folder::new();
        let dropped = DroppedFiles::default();
        let missing = folder.0.join("missing.md");
        let entries = drop_on(&dropped, &[&missing, Path::new("/dev/null")], true);
        assert_eq!(paths_of(&entries), ["missing.md", "null"]);
        assert!(entries
            .iter()
            .all(|entry| entry.kind == EntryKind::Unreadable));
    }

    #[test]
    fn only_addresses_of_files_of_this_computer_are_kept() {
        let uris = [
            "file:///tmp/a%20b/%C3%A9t%C3%A9.md",
            "file://localhost/tmp/c.md",
            "file://elsewhere/tmp/d.md",
            "https://example.test/e.md",
            "/tmp/f.md",
        ];
        assert_eq!(
            local_paths(&uris),
            [PathBuf::from("/tmp/a b/été.md"), "/tmp/c.md".into()]
        );
    }

    #[test]
    fn the_page_gets_flat_entries() {
        let entry = DroppedEntry {
            item: 0,
            path: "a.md".into(),
            kind: EntryKind::File {
                id: 1,
                size: 5,
                modified: 7,
            },
        };
        assert_eq!(
            serde_json::to_value(entry).expect("JSON"),
            serde_json::json!({ "item": 0, "path": "a.md", "kind": "file", "id": 1, "size": 5, "modified": 7 })
        );
    }
}
