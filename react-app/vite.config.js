import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import fs from 'node:fs'
import path from 'node:path'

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

export default defineConfig({
  plugins: [react(), tailwindcss(), publicFolderIndex],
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
        },
      },
    },
  },
})
