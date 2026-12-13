// Lucide icons as plain SVG strings, for the home page's plain-HTML copy. Usage: node icons.cjs Name1 Name2 ... > icons.json
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const L = require('lucide-react')
const out = {}
for (const n of process.argv.slice(2)) {
  if (!L[n]) { console.error('missing icon', n); continue }
  out[n] = renderToStaticMarkup(React.createElement(L[n], { 'aria-hidden': true })).replace(/ class="[^"]*"/, '')
}
process.stdout.write(JSON.stringify(out))
