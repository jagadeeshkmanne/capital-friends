// The family documents folder opens for every grown-up in Members with an email (18 or over by their date of birth;
// without one, by the relationship): the app shares it by itself, from its owner's browser, as soon as one is added,
// or the day a child turns 18. Google emails them the link. Someone taken off in Share stays off (folder.noShare);
// someone no longer in Members loses access; a new email gets it and the old one loses it (folder.sharedAs: memberId →
// the email it was shared with). It runs anywhere in the app (the layouts call it), and does nothing for anyone else,
// or when nobody needs adding or taking off.
import { useEffect } from 'react'
import { useData } from '../../../context/DataContext'
import { useAuth } from '../../../context/AuthContext'
import { readSafety, safetyValue, SAFETY_KEY, isKid } from '../../../utils/safetyPlan'
import { sharedWith, shareWith, unshare } from '../../../services/drive'

const low = (e) => String(e || '').trim().toLowerCase()
const hasEmail = (x) => low(x?.email).includes('@')
let busy = false
let tried = ''   // what was last tried this session: not tried again until something changes

/** who the folder should open for, and what to change: { add: [member], off: [memberId] } */
export function folderShareChanges(s, members, me, now = new Date()) {
  const f = s.folder || {}
  const noShare = new Set((f.noShare || []).map(low))
  const all = members || [], active = all.filter((x) => x && x.status !== 'Inactive')
  const shared = f.shared || [], as = f.sharedAs || {}
  // grown-ups with an email (not the owner), not taken off by hand; anyone ticked by hand stays (a child too)
  const add = active.filter((x) => hasEmail(x) && low(x.email) !== me && !noShare.has(low(x.email))
    && ((!isKid(x, now) && !shared.includes(x.memberId)) || (shared.includes(x.memberId) && as[x.memberId] && as[x.memberId] !== low(x.email))))
  const off = shared.filter((id) => !active.some((x) => x.memberId === id))
  return { add, off }
}

export function useFolderShare() {
  const { settings, updateSettings, members } = useData() || {}
  const { user, savedAt } = useAuth() || {}
  const me = low(user?.email)
  const s = readSafety(settings)
  const id = s.folder?.id, owner = low(s.folder?.owner)
  // only once the family's members and settings are in (null while loading: nobody is taken off by mistake)
  const mine = !!id && !!me && (!owner || owner === me) && Array.isArray(members) && !!settings
  const { add, off } = mine ? folderShareChanges(s, members, me) : { add: [], off: [] }
  const sig = mine && (add.length || off.length) ? `${id}|${add.map((x) => `${x.memberId}:${low(x.email)}`).join(',')}|${off.join(',')}` : ''

  useEffect(() => {
    if (!sig || busy || sig === tried || savedAt) return
    busy = true
    tried = sig
    ;(async () => {
      try {
        const perms = await sharedWith(id)
        const byEmail = Object.fromEntries(perms.filter((p) => p.emailAddress).map((p) => [low(p.emailAddress), p]))
        const next = readSafety(settings)
        const as = { ...(next.folder?.sharedAs || {}) }
        let shared = [...(next.folder?.shared || [])]
        for (const x of add) {
          const e = low(x.email), was = as[x.memberId]
          try {
            if (!byEmail[e]) await shareWith(id, x.email)
            if (was && was !== e && byEmail[was] && byEmail[was].role !== 'owner') await unshare(id, byEmail[was].id)   // the old email
            as[x.memberId] = e
            if (!shared.includes(x.memberId)) shared.push(x.memberId)
          } catch { /* not a Google account, or Drive did not answer: tried again when something changes */ }
        }
        for (const mid of off) {
          const e = as[mid] || low((members || []).find((x) => x.memberId === mid)?.email)
          try {
            if (e && byEmail[e] && byEmail[e].role !== 'owner') await unshare(id, byEmail[e].id)
            shared = shared.filter((x) => x !== mid)
            delete as[mid]
          } catch { /* tried again when something changes */ }
        }
        next.folder = { ...next.folder, shared, sharedAs: as }
        await updateSettings({ [SAFETY_KEY]: safetyValue(next) })
      } catch { tried = '' } finally { busy = false }
    })()
  // runs when what needs changing changes (sig says it all)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, savedAt])
}

/** where the hook lives: nothing to show */
export default function FolderShare() {
  useFolderShare()
  return null
}
