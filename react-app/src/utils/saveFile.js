// Gives the person a file made in the browser. A phone gets its share sheet (WhatsApp, Files, Mail …) where it can share a
// file; everything else downloads it.
export async function saveFile(blob, name) {
  const file = typeof File === 'function' ? new File([blob], name, { type: blob.type }) : null
  if (file && window.matchMedia?.('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name.replace(/\.[a-z]+$/, '') }); return 'shared' } catch (e) { if (e?.name === 'AbortError') return 'closed' /* not allowed here: download it */ }
  }
  const url = URL.createObjectURL(blob), a = document.createElement('a')
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000)
  return 'saved'
}
