function isTouchDevice(): boolean {
  return window.matchMedia('(pointer: coarse)').matches
}

/** Phones and tablets get the share sheet; computers get an ordinary download. */
export function prefersSharing(): boolean {
  return (
    isTouchDevice() &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [new File([], 'label.pdf', { type: 'application/pdf' })] })
  )
}

export function isAppleMobile(): boolean {
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    // iPadOS reports itself as a Mac, but no Mac has a touchscreen.
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  )
}

function download(file: File): void {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  // Safari may still be reading the blob after click() returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export async function saveFile(file: File): Promise<void> {
  if (!prefersSharing() || !navigator.canShare({ files: [file] })) {
    download(file)
    return
  }
  try {
    await navigator.share({ files: [file] })
  } catch (error) {
    // Closing the share sheet is a choice, not a failure.
    if (error instanceof DOMException && error.name === 'AbortError') return
    download(file)
  }
}
