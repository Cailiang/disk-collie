import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import compressMacDmg, { compressDmg } from './compress-mac-dmg.mjs'

const directories = []
afterEach(async () => {
  await Promise.all(directories.splice(0).map(directory => rm(directory, { recursive: true, force: true })))
})

async function fixture() {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'diskcollie dmg test '))
  directories.push(directory)
  const file = path.join(directory, 'DiskCollie test.dmg')
  await writeFile(file, 'original image')
  return { directory, file }
}

function converter(file, failAt, format = 'ULMO') {
  return async (_command, args) => {
    // The original must survive every step until all checks have passed.
    expect(await readFile(file, 'utf8')).toBe('original image')
    if (args[0] === 'convert') {
      await writeFile(args[args.indexOf('-o') + 1], 'compressed')
    }
    if (args[0] === failAt) throw new Error(`${failAt} failed`)
    return { stdout: `<plist><dict><key>Format</key><string>${format}</string></dict></plist>` }
  }
}

describe('LZMA DMG finalization', () => {
  it('replaces the original only after successful conversion and validation', async () => {
    const { directory, file } = await fixture()
    expect(await compressDmg(file, converter(file))).toEqual({ before: 14, after: 10 })
    expect(await readFile(file, 'utf8')).toBe('compressed')
    expect(await readdir(directory)).toEqual([path.basename(file)])
  })

  it.each(['convert', 'verify', 'imageinfo'])('preserves the original and removes partial files when %s fails', async step => {
    const { directory, file } = await fixture()
    await expect(compressDmg(file, converter(file, step))).rejects.toThrow(`${step} failed`)
    expect(await readFile(file, 'utf8')).toBe('original image')
    expect(await readdir(directory)).toEqual([path.basename(file)])
  })

  it('rejects an unexpected format without replacing the original', async () => {
    const { directory, file } = await fixture()
    await expect(compressDmg(file, converter(file, undefined, 'UDZO'))).rejects.toThrow('not LZMA')
    expect(await readFile(file, 'utf8')).toBe('original image')
    expect(await readdir(directory)).toEqual([path.basename(file)])
  })

  it('leaves ZIPs and other platform artifacts untouched', async () => {
    for (const name of ['zip', 'nsis', 'AppImage', 'deb']) {
      await expect(compressMacDmg({ target: { name } })).resolves.toBeUndefined()
    }
  })

  it.each([
    { isWriteUpdateInfo: true },
    { updateInfo: { sha512: 'stale-hash' } },
    { packager: { config: { dmg: { sign: true } } } }
  ])('rejects ordering that would invalidate update metadata or signatures', async properties => {
    await expect(compressMacDmg({ target: { name: 'dmg' }, file: 'test.dmg', ...properties })).rejects.toThrow('signing after compression')
  })
})
