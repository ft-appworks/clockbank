/**
 * Consegna un file: menu di condivisione dove è supportato (iPhone), altrimenti download.
 * Restituisce false se l'utente ha chiuso il menu senza scegliere.
 */
export async function deliverFile(name: string, type: string, content: string): Promise<boolean> {
  const file = new File([content], name, { type })
  const touch = matchMedia('(pointer: coarse)').matches
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return true
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false
      // Condivisione non riuscita: si ripiega sul download.
    }
  }
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return true
}
