#!/usr/bin/env node
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const distDir = path.join(rootDir, 'dist')

function loadDotEnv() {
  const envPath = path.join(rootDir, '.env')
  if (!fs.existsSync(envPath)) return
  const content = fs.readFileSync(envPath, 'utf8')
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eqIndex = trimmed.indexOf('=')
    if (eqIndex === -1) continue
    const key = trimmed.slice(0, eqIndex).trim()
    let val = trimmed.slice(eqIndex + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    if (!(key in process.env)) {
      process.env[key] = val
    }
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function escapeCssUrl(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/"/g, '\\"')
}

function normalizeOrigin(raw) {
  const value = String(raw || '').trim()
  if (!value || /[\s;"']/.test(value)) return ''
  try {
    const u = new URL(value)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return ''
    return u.origin
  } catch {
    return ''
  }
}

function parseOrigins(raw) {
  return [...new Set(String(raw || '').split(',').map(normalizeOrigin).filter(Boolean))]
}

function buildBackgroundStyle(url) {
  const trimmed = String(url || '').trim()
  if (!trimmed) return ''
  const safe = escapeCssUrl(trimmed)
  const desktopRule = `body{background-image:url('${safe}') !important;background-size:cover !important;background-attachment:fixed !important;background-position:center !important;background-repeat:no-repeat !important;}`
  const mobileRule = `@media (max-width: 767px){body{position:relative;min-height:100vh;background-image:none !important;background-color:transparent !important;background-attachment:scroll !important;}body::after{content:"";position:fixed;top:0;left:0;width:100%;height:100vh;height:100lvh;pointer-events:none;z-index:-1;background-image:url('${safe}') !important;background-size:cover !important;background-position:center !important;background-repeat:no-repeat !important;}}`
  return `<style>${desktopRule}${mobileRule}</style>`
}

function buildStaticCspMeta(apiOrigins, cspApiOrigins, cspStaticOrigins) {
  if (cspApiOrigins.length === 0 && cspStaticOrigins.length === 0) return ''
  const turnstile = 'https://challenges.cloudflare.com'
  const insights = 'https://static.cloudflareinsights.com'
  const connectDomains = []
  for (const origin of [...new Set([...apiOrigins, ...cspApiOrigins])]) {
    connectDomains.push(origin)
    if (origin.startsWith('https://')) connectDomains.push(origin.replace('https://', 'wss://'))
    if (origin.startsWith('http://')) connectDomains.push(origin.replace('http://', 'ws://'))
  }
  const imgSrc = ["'self'", 'data:', turnstile, 'https://raw.githubusercontent.com', ...cspStaticOrigins].join(' ')
  const directives = [
    `default-src 'self'`,
    `script-src 'self' 'unsafe-inline' ${turnstile} ${insights} ${cspStaticOrigins.join(' ')}`.trim(),
    `style-src 'self' 'unsafe-inline' ${turnstile} ${cspStaticOrigins.join(' ')}`.trim(),
    `img-src ${imgSrc}`,
    `font-src 'self' data: ${turnstile} ${cspStaticOrigins.join(' ')}`.trim(),
    `connect-src 'self' ${turnstile} ${insights} ${connectDomains.join(' ')}`.trim(),
    `frame-src ${turnstile}`,
    `object-src 'none'`,
    `base-uri 'self'`
  ].join('; ')
  return `<meta http-equiv="Content-Security-Policy" content="${escapeHtml(directives)}" />`
}

loadDotEnv()

const apiOrigins = parseOrigins(process.env.API_BASE || '')
const title = String(process.env.TITLE || '').trim()
const backgroundImage = String(process.env.BACKGROUND_IMAGE || '').trim()
const cspApiOrigins = parseOrigins(process.env.CSP_API || '')
const cspStaticOrigins = parseOrigins(process.env.CSP_STATIC || '')

console.log('[build] Cleaning dist directory...')
fs.rmSync(distDir, { recursive: true, force: true })

console.log('[build] Running Vite production build...')
execSync('npx vite build', {
  cwd: rootDir,
  stdio: 'inherit',
  env: { ...process.env }
})

const indexHtmlPath = path.join(distDir, 'index.html')
if (!fs.existsSync(indexHtmlPath)) {
  throw new Error('Build failed: dist/index.html was not generated.')
}

let html = fs.readFileSync(indexHtmlPath, 'utf8')

if (title) {
  html = html.replace(/<title>.*?<\/title>/is, `<title>${escapeHtml(title)}</title>`)
}

if (apiOrigins.length > 0) {
  const metaTag = `<meta name="apiBase" content="${escapeHtml(apiOrigins.join(','))}" />`
  if (/<meta\b[^>]*\bname=["']apiBase["'][^>]*>/i.test(html)) {
    html = html.replace(/<meta\b[^>]*\bname=["']apiBase["'][^>]*>/i, metaTag)
  } else {
    html = html.replace(/<\/head>/i, `  ${metaTag}\n</head>`)
  }
}

const cspMeta = buildStaticCspMeta(apiOrigins, cspApiOrigins, cspStaticOrigins)
if (cspMeta) {
  html = html.replace(/<\/head>/i, `  ${cspMeta}\n</head>`)
}

if (backgroundImage) {
  const bgStyle = buildBackgroundStyle(backgroundImage)
  html = html.replace(/<\/head>/i, `  ${bgStyle}\n</head>`)
}

fs.writeFileSync(indexHtmlPath, html, 'utf8')

// Enforce strict output artifact check: ONLY index.html and assets/
const entries = fs.readdirSync(distDir).sort()
const allowed = ['assets', 'index.html']
const unexpected = entries.filter((name) => !allowed.includes(name))
if (unexpected.length > 0) {
  throw new Error(`Unexpected build artifacts in dist/: ${unexpected.join(', ')}. Only index.html and assets/ are allowed.`)
}

console.log('[build] Verified dist/ contains ONLY:', entries.join(', '))
