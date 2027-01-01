/** when Gemini starts again, in words: "at 1:30 pm", "tomorrow at 1:30 pm" */
export function clock(v, now = new Date()) {
  const d = new Date(v); if (!v || Number.isNaN(d.getTime())) return 'tomorrow'
  const h = d.getHours(), m = d.getMinutes(), t = `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`, days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5)
  return days > 0 ? `tomorrow at ${t}` : `at ${t}`
}
