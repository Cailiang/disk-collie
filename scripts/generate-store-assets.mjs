import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'

// Rasterize the existing project-owned vector mark; no new brand artwork.
const mark = await readFile('src/renderer/src/assets/mascot/collie-mark.svg', 'utf8')
// Only regenerating assets needs librsvg (rsvg-convert); builds use checked-in PNGs.
await mkdir('build/appx', { recursive: true })
for (const [name, width, height] of [['StoreLogo', 50, 50], ['Square44x44Logo', 44, 44], ['Square150x150Logo', 150, 150], ['Wide310x150Logo', 310, 150]]) {
  const size = Math.floor(height * .8)
  const nested = mark.replace('<svg ', `<svg x="${(width - size) / 2}" y="${(height - size) / 2}" `).replace('width="96" height="96"', `width="${size}" height="${size}"`)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#f1f5eb"/>${nested}</svg>`
  const result = spawnSync('rsvg-convert', ['--format=png'], { input: svg })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(result.stderr.toString())
  await writeFile(`build/appx/${name}.png`, result.stdout)
}
