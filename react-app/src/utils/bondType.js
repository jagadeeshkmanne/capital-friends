/** a bond or debenture (a gold bond is gold: utils/otherKinds.js) */
export const isBondType = (t) => /bond|debenture|\bncd\b/i.test(t || '') && !/gold/i.test(t || '')
