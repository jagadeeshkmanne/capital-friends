// The chat is open or not (laptop: a panel over any page), and what was said: kept while the app is open, never saved.
import { useSyncExternalStore } from 'react'
let S = { open: false, talk: [] }; const heard = new Set(), put = (x) => { S = { ...S, ...x }; heard.forEach((f) => f()) }, listen = (f) => { heard.add(f); return () => heard.delete(f) }
export const useAsk = () => useSyncExternalStore(listen, () => S)
export const openAsk = () => put({ open: true }), closeAsk = () => put({ open: false }), clearAsk = () => put({ talk: [] })
/** one more question: { key, amount, q (as it was typed) } */
export const askIt = (x) => put({ talk: [...S.talk, { ...x, id: (S.talk[S.talk.length - 1]?.id || 0) + 1 }].slice(-30) })
