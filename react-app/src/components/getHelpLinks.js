// Get help: where people reach Jagadeesh (the Capital Friends Instagram). Introduced 21 Dec 2026, replacing Donate.
export const INSTAGRAM_HANDLE = 'capitalfriends.in'
export const INSTAGRAM_URL = 'https://www.instagram.com/capitalfriends.in/'
export const INSTAGRAM_DM = 'https://ig.me/m/capitalfriends.in'   // opens a chat with the account

const NEW_UNTIL = '2027-01-21'      // the "New" marks: a month from 21 Dec 2026
export const CARD_UNTIL = '2027-01-31'
export const CARD_KEY = 'cf_gethelp_card'

// today's date on the phone or laptop (YYYY-MM-DD), not UTC
export const todayIso = () => new Date().toLocaleDateString('en-CA')
export const helpIsNew = () => todayIso() < NEW_UNTIL

/** opens the Get help panel from anywhere (GetHelpHost listens) */
export function openGetHelp() { window.dispatchEvent(new CustomEvent('cf:gethelp')) }
