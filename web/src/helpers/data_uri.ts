/** A file as a `data:` URI (base64), for HTML exports that must stand alone. */
export function blobToDataUri(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.addEventListener('load', () => resolve(String(reader.result)))
    reader.addEventListener('error', () => reject(reader.error ?? new Error('Could not read the file')))
    reader.readAsDataURL(blob)
  })
}
