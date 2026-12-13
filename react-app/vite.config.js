import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import fs from 'node:fs'
import path from 'node:path'
import { SCOPES } from './src/auth/scopes.js'

// npm run dev: open a guide or calculator folder (/guides/, /sip-calculator/) the way GitHub Pages does, from
// public/<folder>/index.html, instead of falling back to the React app. Only the dev server uses this.
const publicFolderIndex = {
  name: 'public-folder-index',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const [p, q] = (req.url || '').split('?')
      const dir = p.length > 1 ? path.join(server.config.publicDir, decodeURIComponent(p)) : ''
      if (dir && fs.existsSync(path.join(dir, 'index.html'))) {
        if (!p.endsWith('/')) { res.statusCode = 301; res.setHeader('Location', p + '/' + (q ? '?' + q : '')); return res.end() }
        req.url = p + 'index.html' + (q ? '?' + q : '')
      }
      next()
    })
  },
}

// The "Sign in free" button on the guide and calculator pages (public/seo/signin.js) signs people in with the app's own
// Google client, right there, then opens the app. It reads the client ID (.env) and the permissions (src/auth/scopes.js)
// from /signin-config.json, written here at build time (and answered by the dev server).
let signinCfg = '{}'
const signinConfig = {
  name: 'signin-config',
  configResolved(c) { signinCfg = JSON.stringify({ clientId: c.env.VITE_GOOGLE_CLIENT_ID || '', scopes: SCOPES }) },
  configureServer(server) {
    server.middlewares.use('/signin-config.json', (req, res) => { res.setHeader('Content-Type', 'application/json'); res.end(signinCfg) })
  },
  generateBundle() { this.emitFile({ type: 'asset', fileName: 'signin-config.json', source: signinCfg }) },
}

export default defineConfig({
  plugins: [react(), tailwindcss(), publicFolderIndex, signinConfig],
  // these test files use Node's own test runner (node --test, see "npm test"); vitest skips them
  test: {
    exclude: ['**/node_modules/**', 'demo/**', 'src/data/bucketDemo.test.js', 'src/data/glidePath.test.js', 'src/utils/bucketCheck.test.js',
      'src/utils/bucketRefill.test.js', 'src/utils/buyOpportunities.test.js', 'src/utils/fundsDashboard.test.js', 'src/utils/goalProjection.test.js',
      'src/utils/goalWithdrawal.test.js', 'src/utils/incomePlan.test.js', 'src/utils/mfMetrics.test.js', 'src/utils/retirementBuckets.test.js'],
  },
  base: '/',
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    rollupOptions: {
      input: { main: 'index.html', goalPlanner: 'goal-planner/app/index.html' },   // second page: the goal planner shown inside /goal-planner/
      output: {
        manualChunks: {
          'ag-grid': ['ag-grid-community', 'ag-grid-react'],
          // React itself in a file of its own: it changes only when React is upgraded, so after a deploy the browser
          // keeps it and downloads just the app's own code again
          react: ['react', 'react-dom', 'react-dom/client', 'react-router', 'react-router-dom', 'scheduler'],
        },
      },
    },
  },
})
