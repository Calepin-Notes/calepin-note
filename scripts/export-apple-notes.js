// Exports the notes of the macOS Notes app as HTML files that Calepin Notes
// imports (Settings > Import > Choose a folder). Run on a Mac:
//
//   osascript -l JavaScript scripts/export-apple-notes.js ~/Desktop/notes-export
//
// One directory per Notes folder (nested like in Notes), one `.html` file per
// note with its title and dates in the head. Images embedded in a note are
// saved next to it, in `<note>.assets/`. Usage and limits:
// docs/export-apple-notes.md.
//
// JavaScript for Automation (JXA), no dependency. The pure functions below
// are tested on any platform (scripts/export-apple-notes.test.mjs); only
// `run` and what it calls talk to Notes and the file system.

/* global Application, ObjC, $ */

// --- Pure functions ---------------------------------------------------------

/** Names of the trash folder, by system language: never exported. */
var DELETED_FOLDER_NAMES = [
  'Recently Deleted',
  'Suppressions récentes',
  'Zuletzt gelöscht',
  'Eliminados recientemente',
  'Eliminati di recente',
  'Apagadas recentemente',
  'Recent verwijderd',
  'Senast raderade',
  'Slettet for nylig',
  'Nylig slettet',
  'Äskettäin poistetut',
  'Ostatnio usunięte',
  'Недавно удаленные',
  'Son Silinenler',
  '最近削除した項目',
  '最近删除',
  '最近刪除',
  '최근 삭제된 항목',
]

var UNTITLED = 'untitled'
// File systems allow 255 bytes per name: room is left for ` (2)` and `.assets`.
var MAX_NAME_BYTES = 200

function utf8Length(character) {
  var code = character.codePointAt(0)
  if (code < 0x80) return 1
  if (code < 0x800) return 2
  return code < 0x10000 ? 3 : 4
}

/** Start of `text` within `maxBytes` of UTF-8, never cutting a character in two. */
function truncateBytes(text, maxBytes) {
  var bytes = 0
  var kept = []
  for (var character of Array.from(text)) {
    bytes += utf8Length(character)
    if (bytes > maxBytes) break
    kept.push(character)
  }
  return kept.join('')
}

/** File or folder name valid on macOS, Windows and Linux. */
function safeName(name) {
  var cleaned = String(name || '')
    .replace(/[\/\\:*?"<>|]/g, '-')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+/, '')
  return truncateBytes(cleaned, MAX_NAME_BYTES).replace(/[\s.]+$/, '') || UNTITLED
}

/**
 * `name`, or `name (2)`, `name (3)`… when already taken (case-insensitive,
 * like the macOS file system). `taken` is a Set of lower-cased names, updated.
 */
function uniqueName(name, taken) {
  var candidate = name
  for (var count = 2; taken.has(candidate.toLowerCase()); count += 1) {
    candidate = name + ' (' + count + ')'
  }
  taken.add(candidate.toLowerCase())
  return candidate
}

function escapeHtml(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

/** ISO 8601 date, or an empty string for a missing or invalid date. */
function isoDate(date) {
  var isDate = Object.prototype.toString.call(date) === '[object Date]'
  return isDate && !isNaN(date.getTime()) ? date.toISOString() : ''
}

/**
 * Full HTML document of a note. The importer reads the title from `<title>`
 * and the dates from the `created` and `modified` meta tags.
 */
function noteDocument(note) {
  return [
    '<!doctype html>',
    '<html>',
    '<head>',
    '<meta charset="utf-8">',
    '<title>' + escapeHtml(note.title) + '</title>',
    '<meta name="created" content="' + escapeHtml(isoDate(note.created)) + '">',
    '<meta name="modified" content="' + escapeHtml(isoDate(note.modified)) + '">',
    '</head>',
    '<body>',
    String(note.body || '').trim(),
    '</body>',
    '</html>',
    '',
  ].join('\n')
}

var IMAGE_EXTENSIONS = { jpeg: 'jpg', 'svg+xml': 'svg', 'x-icon': 'ico' }

/**
 * Replaces the images embedded as `data:` URIs by files of `assetsDir`
 * (`image-1.png`…, the directory name escaped for the attribute). Returns the new body and the files to write (base64).
 */
function extractDataImages(body, assetsDir) {
  var images = []
  var pattern = /(<img\b[^>]*?\bsrc\s*=\s*)(["'])data:image\/([a-z0-9.+-]+);base64,([^"']*)\2/gi
  var rewritten = String(body || '').replace(pattern, function (_match, before, quote, type, base64) {
    var subtype = type.toLowerCase()
    var file = 'image-' + (images.length + 1) + '.' + (IMAGE_EXTENSIONS[subtype] || subtype)
    images.push({ file: file, base64: base64 })
    return before + quote + escapeHtml(assetsDir) + '/' + file + quote
  })
  return { body: rewritten, images: images }
}

/**
 * Path of each folder as a list of names, outermost first, from a flat list
 * of `{ id, name, parentId }` (`parentId` unknown or null: top level).
 * Returns a Map of id to names. A parent cycle stops at the repeated folder.
 */
function folderPaths(folders) {
  var byId = new Map(
    folders.map(function (folder) {
      return [folder.id, folder]
    })
  )
  function pathOf(folder, seen) {
    var parent = byId.get(folder.parentId)
    if (!parent || seen.has(parent.id)) return [folder.name]
    return pathOf(parent, new Set(seen).add(folder.id)).concat([folder.name])
  }
  return new Map(
    folders.map(function (folder) {
      return [folder.id, pathOf(folder, new Set([folder.id]))]
    })
  )
}

/**
 * Directory of each folder as a list of safe names, outermost first, from the
 * same flat list as `folderPaths`. Two folders of one parent never share a
 * directory: names that become equal once made safe (`A/B` and `A:B`), or
 * that differ only by case, get ` (2)`, ` (3)`…
 */
function outputDirectories(folders) {
  var byId = new Map(
    folders.map(function (folder) {
      return [folder.id, folder]
    })
  )
  var takenByParent = new Map()
  var directoryOf = new Map(
    folders.map(function (folder) {
      var parentKey = byId.has(folder.parentId) ? folder.parentId : ''
      if (!takenByParent.has(parentKey)) takenByParent.set(parentKey, new Set())
      return [folder.id, uniqueName(safeName(folder.name), takenByParent.get(parentKey))]
    })
  )
  function pathOf(folder, seen) {
    var parent = byId.get(folder.parentId)
    if (!parent || seen.has(parent.id)) return [directoryOf.get(folder.id)]
    return pathOf(parent, new Set(seen).add(folder.id)).concat([directoryOf.get(folder.id)])
  }
  return new Map(
    folders.map(function (folder) {
      return [folder.id, pathOf(folder, new Set([folder.id]))]
    })
  )
}

/** Reads `<output directory> [--skip <folder name>]…`. */
function parseArgs(argv) {
  var options = { output: '', skip: [] }
  for (var index = 0; index < argv.length; index += 1) {
    if (argv[index] === '--skip') {
      index += 1
      if (argv[index]) options.skip.push(argv[index])
    } else if (!options.output) {
      options.output = argv[index]
    }
  }
  return options
}

function isSkippedFolder(path, skip) {
  var names = DELETED_FOLDER_NAMES.concat(skip).map(function (name) {
    return name.toLowerCase()
  })
  return path.some(function (name) {
    return names.indexOf(name.toLowerCase()) >= 0
  })
}

function summary(counts) {
  var lines = [
    counts.notes + ' note(s) exported to ' + counts.output,
    counts.images + ' image(s) saved next to their note',
  ]
  if (counts.attachments > 0) lines.push(counts.attachments + ' other attachment(s) not exported (PDF, scans, drawings…)')
  if (counts.locked.length > 0) lines.push('Locked notes skipped (unlock them in Notes to export them): ' + counts.locked.join(', '))
  if (counts.failedImages > 0) lines.push(counts.failedImages + ' image(s) could not be saved')
  if (counts.failed.length > 0) lines.push('Notes or folders that could not be exported: ' + counts.failed.join(', '))
  return lines.join('\n')
}

// --- Notes and file system (macOS only) ---------------------------------------

function fileManager() {
  return $.NSFileManager.defaultManager
}

/** Throws when a write reported a failure (disk full, access refused, invalid name). */
function ensureWritten(ok, path) {
  if (!ok) throw new Error('Could not write ' + path)
}

function makeDirectory(path) {
  ensureWritten(fileManager().createDirectoryAtPathWithIntermediateDirectoriesAttributesError(path, true, $(), null), path)
}

function setFileDates(path, created, modified) {
  var attributes = {}
  if (isoDate(created)) attributes.NSFileCreationDate = $.NSDate.dateWithTimeIntervalSince1970(created.getTime() / 1000)
  if (isoDate(modified)) attributes.NSFileModificationDate = $.NSDate.dateWithTimeIntervalSince1970(modified.getTime() / 1000)
  fileManager().setAttributesOfItemAtPathError($(attributes), path, null)
}

function writeText(path, text) {
  ensureWritten($(text).writeToFileAtomicallyEncodingError(path, true, $.NSUTF8StringEncoding, null), path)
}

function writeBase64(path, base64) {
  var data = $.NSData.alloc.initWithBase64EncodedStringOptions($(base64), $.NSDataBase64DecodingIgnoreUnknownCharacters)
  ensureWritten(data && !data.isNil() && data.writeToFileAtomically(path, true), path)
}

function attempt(read, fallback) {
  try {
    return read()
  } catch (error) {
    return fallback
  }
}

/** Every folder of an account (nested ones included, once each). */
function listFolders(account) {
  var seen = new Map()
  function visit(folder) {
    var id = folder.id()
    if (seen.has(id)) return
    var parentId = attempt(function () {
      return folder.container().id()
    }, null)
    seen.set(id, { id: id, name: folder.name(), parentId: parentId, ref: folder })
    var children = attempt(function () {
      return folder.folders()
    }, [])
    for (var child of children) visit(child)
  }
  for (var top of account.folders()) visit(top)
  return Array.from(seen.values())
}

/** Writes the images of a note next to it; returns how many were saved. */
function writeImages(images, directory) {
  if (images.length === 0) return 0
  var saved = 0
  try {
    makeDirectory(directory)
  } catch (error) {
    return 0
  }
  for (var image of images) {
    saved += attempt(function () {
      writeBase64(directory + '/' + image.file, image.base64)
      return 1
    }, 0)
  }
  return saved
}

/** Writes one note; returns `{ images, failedImages, attachments }`, or throws when the note itself is not written. */
function exportNote(note, directory, taken) {
  var title = note.name()
  var base = uniqueName(safeName(title), taken)
  var extracted = extractDataImages(note.body(), base + '.assets')
  var created = note.creationDate()
  var modified = note.modificationDate()
  var path = directory + '/' + base + '.html'
  writeText(path, noteDocument({ title: title, created: created, modified: modified, body: extracted.body }))
  var saved = writeImages(extracted.images, directory + '/' + base + '.assets')
  var attachments = attempt(function () {
    return note.attachments().length
  }, 0)
  // Last, and never failing the note: the file is written whatever its dates.
  attempt(function () {
    setFileDates(path, created, modified)
  }, null)
  return {
    images: saved,
    failedImages: extracted.images.length - saved,
    attachments: Math.max(0, attachments - extracted.images.length),
  }
}

/** Adds the outcome of one note to the counts. */
function exportCounted(note, directory, taken, counts) {
  var label = attempt(function () {
    return note.name()
  }, '?')
  var locked = attempt(function () {
    return note.passwordProtected()
  }, false)
  if (locked) {
    counts.locked.push(label)
    return
  }
  try {
    var result = exportNote(note, directory, taken)
    counts.notes += 1
    counts.images += result.images
    counts.failedImages += result.failedImages
    counts.attachments += result.attachments
  } catch (error) {
    counts.failed.push(label)
  }
}

function exportFolder(folder, directory, counts) {
  try {
    makeDirectory(directory)
  } catch (error) {
    counts.failed.push(directory)
    return
  }
  var taken = new Set()
  for (var note of folder.ref.notes()) exportCounted(note, directory, taken, counts)
}

/** Entry point of `osascript`: its return value is printed. */
// eslint-disable-next-line no-unused-vars
function run(argv) {
  var options = parseArgs(argv)
  if (!options.output) return 'Usage: osascript -l JavaScript export-apple-notes.js <output directory> [--skip <folder name>]'
  ObjC.import('Foundation')
  var output = $(options.output).stringByStandardizingPath.js
  var notes = Application('Notes')
  var accounts = notes.accounts()
  var counts = { output: output, notes: 0, images: 0, failedImages: 0, attachments: 0, locked: [], failed: [] }
  var accountNames = new Set()
  for (var account of accounts) {
    var root = accounts.length > 1 ? output + '/' + uniqueName(safeName(account.name()), accountNames) : output
    var folders = listFolders(account)
    var paths = folderPaths(folders)
    var directories = outputDirectories(folders)
    for (var folder of folders) {
      if (isSkippedFolder(paths.get(folder.id), options.skip)) continue
      exportFolder(folder, root + '/' + directories.get(folder.id).join('/'), counts)
    }
  }
  return summary(counts)
}
