/** Browser file helpers (downloads and reading uploads). */
export function downloadBlob(data: Blob, filename: string): void {
  const url = URL.createObjectURL(data)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function downloadText(text: string, filename: string, type = 'application/json'): void {
  downloadBlob(new Blob([text], { type }), filename)
}

export function readAsText(file: Blob): Promise<string> {
  return file.text()
}

export function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(r.error ?? new Error('read failed'))
    r.readAsDataURL(file)
  })
}

/** REQ-EXP-10: keep letters, digits, space, underscore, hyphen and æøå; replace others with _. */
export function safeFileName(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9 _\-æøåÆØÅ]/g, '_').trim()
  return cleaned.length > 0 ? cleaned : 'pamphlet'
}

/** Natural pixel size of an image URL; falls back to 4:3 if it cannot be decoded. */
export function measureImage(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image()
    const fallback = () => resolve({ width: 4, height: 3 })
    const timer = setTimeout(fallback, 3000)
    img.onload = () => {
      clearTimeout(timer)
      if (img.naturalWidth > 0 && img.naturalHeight > 0) resolve({ width: img.naturalWidth, height: img.naturalHeight })
      else fallback()
    }
    img.onerror = () => {
      clearTimeout(timer)
      fallback()
    }
    img.src = url
  })
}
