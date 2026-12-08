import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** Inspect both PE import tables, without relying on a build machine's DLLs. */
export function importedLibraries(bytes) {
  const check = (at, size) => assert(Number.isSafeInteger(at) && at >= 0 && at + size <= bytes.length, 'Truncated PE image')
  const u16 = at => { check(at, 2); return bytes.readUInt16LE(at) }
  const u32 = at => { check(at, 4); return bytes.readUInt32LE(at) }
  assert.equal(u16(0), 0x5a4d, 'Missing MZ header')
  const pe = u32(0x3c)
  assert.equal(u32(pe), 0x4550, 'Missing PE header')
  const optional = pe + 24, optionalSize = u16(pe + 20), magic = u16(optional)
  assert([0x10b, 0x20b].includes(magic), 'Unsupported PE optional header')
  const directoryStart = magic === 0x20b ? 112 : 96
  assert(optionalSize >= directoryStart + 14 * 8, 'Missing PE import directories')
  assert(u32(optional + directoryStart - 4) >= 14, 'Missing PE directory count')
  const sections = optional + optionalSize, count = u16(pe + 6)
  check(sections, count * 40)
  const offset = (rva, size = 1) => {
    for (let i = 0; i < count; i++) {
      const section = sections + i * 40, start = u32(section + 12), rawSize = u32(section + 16)
      if (rva >= start && rva - start + size <= rawSize) {
        const at = u32(section + 20) + rva - start
        check(at, size)
        return at
      }
    }
    throw new Error(`Unmapped PE import RVA: 0x${rva.toString(16)}`)
  }
  const libraryName = rva => {
    let name = ''
    for (let i = 0; i < 260; i++) {
      const byte = bytes[offset(rva + i)]
      if (byte === 0) { assert(name, 'Empty PE library name'); return name }
      assert(byte >= 32 && byte <= 126, 'Invalid PE library name')
      name += String.fromCharCode(byte)
    }
    throw new Error('Unterminated PE library name')
  }
  const imports = []
  for (const [index, recordSize, nameAt] of [[1, 20, 12], [13, 32, 4]]) {
    const directory = optional + directoryStart + index * 8, rva = u32(directory), size = u32(directory + 4)
    if (!rva) { assert.equal(size, 0, 'Invalid empty PE import directory'); continue }
    let terminated = false
    for (let relative = 0; relative + recordSize <= size; relative += recordSize) {
      const at = offset(rva + relative, recordSize)
      if (bytes.subarray(at, at + recordSize).every(byte => byte === 0)) { terminated = true; break }
      if (index === 13) assert.equal(u32(at), 1, 'Only RVA-based delay imports are supported')
      imports.push(libraryName(u32(at + nameAt)))
    }
    assert(terminated, 'Unterminated PE import directory')
  }
  assert(imports.length, 'No PE imports found')
  return [...new Set(imports)]
}

export function verifyNativeRuntime(bytes) {
  const imports = importedLibraries(bytes)
  const externalRuntime = imports.filter(name => /^(?:vcruntime\d[^.]*|msvcp\d[^.]*|msvcr\d[^.]*|concrt\d[^.]*|ucrtbase[d]?|api-ms-win-crt-[^.]+)\.dll$/i.test(name))
  assert.equal(externalRuntime.length, 0, `Scanner requires external C/C++ runtime: ${externalRuntime.join(', ')}. Rebuild with +crt-static.`)
  return imports
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert(process.argv[2], 'Usage: node scripts/verify-native-runtime.mjs <engine.exe>')
  console.log(JSON.stringify({ binary: process.argv[2], imports: verifyNativeRuntime(readFileSync(process.argv[2])) }))
}
