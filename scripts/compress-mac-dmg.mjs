import { execFile } from 'node:child_process'
import { mkdtemp, rename, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'

const execute = promisify(execFile)

export async function compressDmg(file, run = execute) {
  const original = path.resolve(file)
  const before = (await stat(original)).size
  // Keep the replacement on the same filesystem so rename is atomic. Failed
  // conversions never replace the original image.
  const temporary = await mkdtemp(path.join(path.dirname(original), '.diskcollie-lzma-'))
  const converted = path.join(temporary, 'compressed.dmg')
  try {
    await run('/usr/bin/hdiutil', ['convert', original, '-format', 'ULMO', '-o', converted, '-quiet'])
    await run('/usr/bin/hdiutil', ['verify', converted, '-quiet'])
    const { stdout } = await run('/usr/bin/hdiutil', ['imageinfo', '-plist', converted])
    if (!/<key>Format<\/key>\s*<string>ULMO<\/string>/.test(stdout)) {
      throw new Error('Converted DMG is not LZMA (ULMO)')
    }
    const after = (await stat(converted)).size
    await rename(converted, original)
    return { before, after }
  } finally {
    await rm(temporary, { recursive: true, force: true })
  }
}

export default async function compressMacDmg(event) {
  if (event.target?.name !== 'dmg') return
  if (!event.file?.endsWith('.dmg')) throw new Error('Missing DMG artifact path')
  // macOS updates use ZIPs. The final DMG is signed/notarized by the release
  // workflow after this hook; pre-conversion metadata/signatures cannot survive.
  if (event.isWriteUpdateInfo || event.updateInfo || event.packager?.config.dmg?.sign) {
    throw new Error('LZMA conversion requires dmg.writeUpdateInfo=false and signing after compression')
  }
  const { before, after } = await compressDmg(event.file)
  console.log(`LZMA DMG: ${(before / 1048576).toFixed(2)} → ${(after / 1048576).toFixed(2)} MiB (${path.basename(event.file)})`)
}
