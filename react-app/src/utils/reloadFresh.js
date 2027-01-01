import * as idb from '../services/idb'

/** The app's sheet is another one now: drop the copy of the old one that is kept on this device, and open Home again. */
export function reloadFresh() {
  return Promise.resolve().then(() => idb.clearAll()).catch(() => {}).finally(() => { window.location.replace(`${import.meta.env.BASE_URL}dashboard`) })
}
