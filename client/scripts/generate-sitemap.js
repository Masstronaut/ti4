#!/usr/bin/env node
/**
 * Generates sitemap.xml from factions.csv and known routes.
 * Run before build so sitemap is included in dist.
 */
import { readFileSync, writeFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const BASE_URL = 'https://ti4lookup.com'

const COMPONENT_SLUGS = [
  'strategy-cards',
  'action-cards',
  'agendas',
  'public-objectives',
  'secret-objectives',
  'planets',
  'exploration',
  'relics',
  'faction-abilities',
  'faction-leaders',
  'promissory-notes',
  'breakthroughs',
  'technologies',
  'galactic-events',
  'plots',
  'units',
]

const COMPANION_ROUTES = ['/now', '/game', '/map', '/explore', '/objectives', '/combat']

function escapeXml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function urlEntry(loc, changefreq = 'weekly', priority = '0.8') {
  return `  <url>
    <loc>${escapeXml(loc)}</loc>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`
}

function getFactionIds() {
  const csvPath = join(__dirname, '../public/factions.csv')
  const csv = readFileSync(csvPath, 'utf-8')
  const lines = csv.trim().split('\n').slice(1)
  return lines.map((line) => line.split(',')[1]?.trim()).filter(Boolean)
}

const urls = []

// Home
urls.push(urlEntry(`${BASE_URL}/`, 'weekly', '1.0'))
urls.push(urlEntry(`${BASE_URL}/search`, 'weekly', '0.9'))

// Component routes
for (const slug of COMPONENT_SLUGS) {
  urls.push(urlEntry(`${BASE_URL}/components/${slug}`, 'weekly', '0.8'))
}

// Companion routes
for (const route of COMPANION_ROUTES) {
  urls.push(urlEntry(`${BASE_URL}${route}`, 'weekly', '0.8'))
}

// Faction reference pages
for (const id of getFactionIds()) {
  urls.push(urlEntry(`${BASE_URL}/game/faction/${encodeURIComponent(id)}`, 'weekly', '0.8'))
}

// Faction filtered component routes
for (const id of getFactionIds()) {
  urls.push(urlEntry(`${BASE_URL}/components/faction-abilities?factionId=${encodeURIComponent(id)}`, 'weekly', '0.7'))
}

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`

const outPath = join(__dirname, '../public/sitemap.xml')
writeFileSync(outPath, sitemap)
console.log(`Wrote sitemap.xml with ${urls.length} URLs`)
