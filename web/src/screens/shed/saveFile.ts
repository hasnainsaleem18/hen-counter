/** Hands a file to the browser, which saves it or asks where. */
export function saveFile(name: string, blob: Blob) {
  const address = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = address
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  // Safari still reads the file for a while after the click.
  setTimeout(() => URL.revokeObjectURL(address), 60_000)
}
