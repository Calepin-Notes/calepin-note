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
]

var UNTITLED = 'untitled'
var MAX_NAME_LENGTH = 100

/** File or folder name valid on macOS, Windows and Linux. */
function safeName(name) {
  var cleaned = String(name || '')
    .replace(/[\/\\:*?"<>|]/g, '-')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+/, '')
    .slice(0, MAX_NAME_LENGTH)
    .replace(/[\s.]+$/, '')
  return cleaned || UNTITLED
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
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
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
  if (counts.failed.length > 0) lines.push('Notes that could not be read: ' + counts.failed.join(', '))
  return lines.join('\n')
}

// --- Notes and file system (macOS only) ---------------------------------------

function fileManager() {
  return $.NSFileManager.defaultManager
}

function makeDirectory(path) {
  fileManager().createDirectoryAtPathWithIntermediateDirectoriesAttributesError(path, true, $(), null)
}

function setFileDates(path, created, modified) {
  var attributes = {}
  if (isoDate(created)) attributes.NSFileCreationDate = $.NSDate.dateWithTimeIntervalSince1970(created.getTime() / 1000)
  if (isoDate(modified)) attributes.NSFileModificationDate = $.NSDate.dateWithTimeIntervalSince1970(modified.getTime() / 1000)
  fileManager().setAttributesOfItemAtPathError($(attributes), path, null)
}

function writeText(path, text) {
  $(text).writeToFileAtomicallyEncodingError(path, true, $.NSUTF8StringEncoding, null)
}

function writeBase64(path, base64) {
  var data = $.NSData.alloc.initWithBase64EncodedStringOptions($(base64), $.NSDataBase64DecodingIgnoreUnknownCharacters)
  if (data && !data.isNil()) data.writeToFileAtomically(path, true)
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

/** Writes one note; returns `{ images, attachments }` or throws. */
function exportNote(note, directory, taken) {
  var title = note.name()
  var base = uniqueName(safeName(title), taken)
  var extracted = extractDataImages(note.body(), base + '.assets')
  var created = note.creationDate()
  var modified = note.modificationDate()
  var path = directory + '/' + base + '.html'
  writeText(path, noteDocument({ title: title, created: created, modified: modified, body: extracted.body }))
  setFileDates(path, created, modified)
  if (extracted.images.length > 0) makeDirectory(directory + '/' + base + '.assets')
  for (var image of extracted.images) {
    writeBase64(directory + '/' + base + '.assets/' + image.file, image.base64)
  }
  var attachments = attempt(function () {
    return note.attachments().length
  }, 0)
  return { images: extracted.images.length, attachments: Math.max(0, attachments - extracted.images.length) }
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
    counts.attachments += result.attachments
  } catch (error) {
    counts.failed.push(label)
  }
}

function exportFolder(folder, directory, counts) {
  makeDirectory(directory)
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
  var counts = { output: output, notes: 0, images: 0, attachments: 0, locked: [], failed: [] }
  for (var account of accounts) {
    var root = accounts.length > 1 ? output + '/' + safeName(account.name()) : output
    var folders = listFolders(account)
    var paths = folderPaths(folders)
    for (var folder of folders) {
      var path = paths.get(folder.id)
      if (isSkippedFolder(path, options.skip)) continue
      exportFolder(folder, root + '/' + path.map(safeName).join('/'), counts)
    }
  }
  return summary(counts)
}
