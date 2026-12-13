// The Google permissions Capital Friends asks for when someone signs in. One list for the app's own sign-in
// (src/context/AuthContext.jsx) and for the "Sign in free" button on the free guide and calculator pages, which reads
// it from signin-config.json (written by vite.config.js at build time).
export const SCOPES = [
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/script.scriptapp',
  'https://www.googleapis.com/auth/script.external_request', // master fund data download + gold price
  'openid',
  'email',
  'profile',
].join(' ')
