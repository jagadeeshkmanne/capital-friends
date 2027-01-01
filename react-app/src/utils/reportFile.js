// Tables (reportTables.js, spendTables.js) as a PDF or an Excel file, given to the person: a phone gets its share sheet, a laptop a download.
// Returns the words to show, or '' when it was closed. The code that makes the file loads only now.
import { saveFile } from './saveFile'

/** kind: 'pdf' | 'xlsx'; head: { title, who, what }; top, mix: the first lines of the PDF; file: its name, without the ending; real: amounts are hidden on the screen now */
export async function reportFile(kind, { tables, head, top = [], mix = [], file, real = false, now = new Date() }) {
  const { dayText, reportPdf } = await import('./reportPdf'), h = { ...head, day: dayText(now) }, name = file.replace(/[^\p{L}\p{N} ._-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 90)
  const how = kind === 'pdf' ? await saveFile((await reportPdf({ tables, head: h, now, top, mix })).output('blob'), `${name}.pdf`)
    : await saveFile(new Blob([await (await import('./reportXlsx')).reportXlsx({ tables, head: h, now })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${name}.xlsx`)
  return how === 'closed' ? '' : `${kind === 'pdf' ? 'PDF' : 'Excel file'} ${how === 'shared' ? 'shared' : 'saved in your downloads'}.${real ? ' It has the real amounts.' : ''}`
}
