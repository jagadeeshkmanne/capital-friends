// Gives the person a file made in the browser: it is saved in the downloads, on a phone as on a laptop. Only the app on an
// iPhone's Home Screen has no downloads of its own (navigator.standalone is there alone): its share sheet has "Save to Files".
export async function saveFile(blob, name) {
  const file = navigator.standalone === true && typeof File === 'function' ? new File([blob], name, { type: blob.type }) : null
  if (file && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name.replace(/\.[a-z]+$/, '') }); return 'shared' } catch (e) { if (e?.name === 'AbortError') return 'closed' /* not allowed here: download it */ }
  }
  const url = URL.createObjectURL(blob), a = document.createElement('a')
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000)
  return 'saved'
}
