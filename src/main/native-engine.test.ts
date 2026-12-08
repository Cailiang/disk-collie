import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ spawn: vi.fn(), logs: '' }))
vi.mock('node:child_process', () => ({ spawn: state.spawn }))
vi.mock('electron', () => ({ app: {
  isPackaged: false, getAppPath: () => '/test-app', getVersion: () => 'test-version',
  getPath: () => state.logs, commandLine: { hasSwitch: () => false }
} }))
import { NativeEngine } from './native-engine'

function child() {
  return Object.assign(new EventEmitter(), {
    stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), kill: vi.fn()
  })
}

describe('Native engine failures', () => {
  beforeEach(async () => {
    state.logs = await mkdtemp(path.join(os.tmpdir(), 'diskcollie-engine-test-'))
    state.spawn.mockReset()
  })
  afterEach(async () => { await rm(state.logs, { recursive: true, force: true }) })

  it('records a Windows loader status and bounded final stderr, rejects pending work and allows a retry', async () => {
    const first = child(), second = child()
    state.spawn.mockReturnValueOnce(first).mockReturnValueOnce(second)
    const engine = new NativeEngine()
    const scan = expect(engine.request('scan')).rejects.toThrow('Storage engine stopped')
    const other = expect(engine.request('system')).rejects.toThrow('Storage engine stopped')
    first.stderr.write('x'.repeat(10000))
    first.emit('exit', -1073741515, null) // STATUS_DLL_NOT_FOUND (0xc0000135)
    first.stderr.write('final loader diagnostic')
    first.emit('close', -1073741515, null)
    await Promise.all([scan, other])
    const report = JSON.parse(await readFile(path.join(state.logs, 'native-engine-failure.json'), 'utf8'))
    expect(report).toMatchObject({ exitCode: -1073741515, exitCodeHex: '0xc0000135', signal: null, version: 'test-version' })
    expect(Buffer.byteLength(report.stderr)).toBe(8192)
    expect(report.stderr.endsWith('final loader diagnostic')).toBe(true)
    expect(report).not.toHaveProperty('args')
    const retry = engine.request('scan')
    second.stdout.write(JSON.stringify({ request: 3, result: { entries: 2 } }) + '\n')
    await expect(retry).resolves.toEqual({ entries: 2 })
    engine.stop()
  })

  it('does not treat cancellation or a late close from the cancelled child as failure of a new scan', async () => {
    const first = child(), second = child()
    state.spawn.mockReturnValueOnce(first).mockReturnValueOnce(second)
    const engine = new NativeEngine()
    const cancelled = expect(engine.request('scan')).rejects.toThrow('Scan cancelled')
    engine.stop()
    await cancelled
    const retry = engine.request('scan')
    first.emit('close', null, 'SIGTERM')
    second.stdout.write(JSON.stringify({ request: 2, result: 'complete' }) + '\n')
    await expect(retry).resolves.toBe('complete')
    expect(await readdir(state.logs)).toEqual([])
    engine.stop()
  })

  it('records spawn errors and safely consumes stdin errors while the loader exits', async () => {
    const first = child(), second = child()
    state.spawn.mockReturnValueOnce(first).mockReturnValueOnce(second)
    const engine = new NativeEngine()
    const missing = expect(engine.request('scan')).rejects.toThrow('spawn ENOENT')
    first.emit('error', Object.assign(new Error('spawn ENOENT'), { code: 'ENOENT' }))
    await missing
    expect(JSON.parse(await readFile(path.join(state.logs, 'native-engine-failure.json'), 'utf8'))).toMatchObject({ errorCode: 'ENOENT' })
    const failed = expect(engine.request('scan')).rejects.toThrow('Storage engine stopped')
    expect(() => second.stdin.emit('error', new Error('EPIPE'))).not.toThrow()
    second.emit('close', 3221225781, null)
    await failed
    expect(JSON.parse(await readFile(path.join(state.logs, 'native-engine-failure.json'), 'utf8'))).toMatchObject({ exitCodeHex: '0xc0000135' })
  })
})
