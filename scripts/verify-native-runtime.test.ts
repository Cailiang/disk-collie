import { describe, expect, it } from 'vitest'
import { importedLibraries, verifyNativeRuntime } from './verify-native-runtime.mjs'

// Minimal PE32+ fixtures with independent normal/delay import tables. The name
// lives outside the descriptor table, as in real x64 and ARM64 executable images.
function image(library: string, delay = false, machine = 0x8664) {
  const data = Buffer.alloc(1024)
  data.writeUInt16LE(0x5a4d, 0)
  data.writeUInt32LE(0x80, 0x3c)
  data.writeUInt32LE(0x4550, 0x80)
  data.writeUInt16LE(machine, 0x84)
  data.writeUInt16LE(1, 0x86)
  data.writeUInt16LE(240, 0x94)
  data.writeUInt16LE(0x20b, 0x98)
  data.writeUInt32LE(16, 0x104)
  const directory = 0x108 + (delay ? 13 : 1) * 8
  data.writeUInt32LE(0x1000, directory)
  data.writeUInt32LE(delay ? 64 : 40, directory + 4)
  data.writeUInt32LE(512, 0x188 + 8)
  data.writeUInt32LE(0x1000, 0x188 + 12)
  data.writeUInt32LE(512, 0x188 + 16)
  data.writeUInt32LE(512, 0x188 + 20)
  if (delay) data.writeUInt32LE(1, 512)
  data.writeUInt32LE(0x1100, 512 + (delay ? 4 : 12))
  data.write(library + '\0', 768, 'ascii')
  return data
}

describe('Standalone Windows scanner runtime', () => {
  it.each([0x8664, 0xaa64])('allows system imports for machine %i', machine => {
    expect(verifyNativeRuntime(image('KERNEL32.dll', false, machine))).toEqual(['KERNEL32.dll'])
  })
  it.each(['VCRUNTIME140.dll', 'vcruntime140_1.DLL', 'MSVCP140.dll', 'ucrtbase.dll', 'api-ms-win-crt-heap-l1-1-0.dll'])('rejects external runtime %s in either import table', library => {
    for (const delay of [false, true]) {
      expect(importedLibraries(image(library, delay))).toEqual([library])
      expect(() => verifyNativeRuntime(image(library, delay))).toThrow('external C/C++ runtime')
    }
  })
  it('rejects truncated and malformed PE imports instead of passing an unreadable binary', () => {
    const valid = image('KERNEL32.dll')
    for (const length of [0, 63, 256, 511, 780]) expect(() => verifyNativeRuntime(valid.subarray(0, length))).toThrow()
    const badName = Buffer.from(valid)
    badName.writeUInt32LE(0x5000, 524)
    expect(() => verifyNativeRuntime(badName)).toThrow('Unmapped')
    const unterminated = Buffer.from(valid)
    unterminated.writeUInt32LE(20, 0x108 + 8 + 4)
    expect(() => verifyNativeRuntime(unterminated)).toThrow('Unterminated')
  })
})
