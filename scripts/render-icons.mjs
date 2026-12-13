// Renders the PNG app icons from public/icon.svg.
// Run with `npm run icons` after changing the SVG, then commit the PNGs.
import { mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const publicDir = fileURLToPath(new URL('../public/', import.meta.url))
const svg = readFileSync(`${publicDir}icon.svg`)
const outputs = [
  { size: 192, file: 'icons/icon-192.png' },
  { size: 512, file: 'icons/icon-512.png' },
  { size: 180, file: 'icons/apple-touch-icon.png' },
]

mkdirSync(`${publicDir}icons`, { recursive: true })
for (const { size, file } of outputs) {
  // Render at high density, then scale down, for smooth edges.
  await sharp(svg, { density: 300 })
    .resize(size, size)
    .flatten({ background: '#a83a17' })
    .png({ compressionLevel: 9 })
    .toFile(`${publicDir}${file}`)
  console.log(`wrote public/${file} (${size} x ${size})`)
}
