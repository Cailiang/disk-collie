import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { createInterface } from 'node:readline'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { app } from 'electron'
import type { StorageProgress } from '../shared/storage-types'

export class NativeEngine {
  private child: ChildProcessWithoutNullStreams | null = null
  private sequence = 0
  private pending = new Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>()
  constructor(private readonly progress: (progress: StorageProgress) => void = () => undefined) {}
  private start(): ChildProcessWithoutNullStreams {
    if (this.child) return this.child
    const executable = process.platform === 'win32' ? 'disk-collie-engine.exe' : 'disk-collie-engine'
    const binary = app.isPackaged ? path.join(process.resourcesPath, 'native', executable) : path.join(app.getAppPath(), 'build/native', executable)
    const child = spawn(binary, [], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
    this.child = child
    const lines = createInterface({ input: child.stdout })
    lines.on('line', (line) => {
      try {
        const message = JSON.parse(line)
        if (message.event === 'progress') { this.progress(message); return }
        const request = this.pending.get(message.request)
        if (!request) return
        this.pending.delete(message.request)
        if (message.error) request.reject(new Error(message.error))
        else request.resolve(message.result)
      } catch { this.stop('Invalid native engine response') }
    })
    // Keep only the last diagnostic bytes; never retain scan requests or results.
    let stderr = Buffer.alloc(0)
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = Buffer.concat([stderr, chunk]).subarray(-8192)
    })
    // write's callback handles EPIPE. Consuming the stream error also prevents
    // an engine startup failure from becoming an unhandled main-process error.
    child.stdin.on('error', () => undefined)
    const failed = (message: string, details: Record<string, unknown>): void => {
      if (this.child !== child) return
      this.child = null
      const diagnostic = { timestamp: new Date().toISOString(), version: app.getVersion(), binary, ...details, stderr: stderr.toString('utf8') }
      try {
        const directory = app.commandLine.hasSwitch('user-data-dir') ? path.join(app.getPath('userData'), 'logs') : app.getPath('logs')
        mkdirSync(directory, { recursive: true })
        // A single bounded report preserves the latest failure without log growth.
        writeFileSync(path.join(directory, 'native-engine-failure.json'), JSON.stringify(diagnostic, null, 2), { mode: 0o600 })
      } catch { console.error('Native engine failure:', diagnostic) }
      for (const p of this.pending.values()) p.reject(new Error(message))
      this.pending.clear()
    }
    child.on('error', (e: NodeJS.ErrnoException) => failed(e.message, { error: e.message, errorCode: e.code }))
    // close follows stdio completion, so the report includes final panic output.
    child.on('close', (code, signal) => failed('Storage engine stopped; scan again', {
      exitCode: code, exitCodeHex: code === null ? null : `0x${(code >>> 0).toString(16).padStart(8, '0')}`, signal
    }))
    return child
  }
  request<T>(command: string, args: unknown = {}): Promise<T> {
    return new Promise((resolve, reject) => {
      const child = this.start()
      const request = ++this.sequence
      this.pending.set(request, { resolve, reject })
      child.stdin.write(`${JSON.stringify({ request, command, args })}\n`, (error) => {
        if (error) { this.pending.delete(request); reject(error) }
      })
    })
  }
  stop(message = 'Scan cancelled'): void {
    const child = this.child; this.child = null
    for (const p of this.pending.values()) p.reject(new Error(message))
    this.pending.clear(); child?.kill()
  }
}
