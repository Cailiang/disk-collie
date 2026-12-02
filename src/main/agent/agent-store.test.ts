import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import type { AgentProvider } from '../../shared/agent-types'
import { TestAgentStore as AgentStore } from './test-key-protection'
import {AgentStore as SecureAgentStore} from './agent-store'
import {testKeyProtection} from './test-key-protection'

const { DatabaseSync } = require('node:sqlite') as typeof import('node:sqlite')

const temporaryDirectories: string[] = []

function temporaryDirectory(): string {
  const directory = mkdtempSync(path.join(tmpdir(), 'diskcollie-agent-store-'))
  temporaryDirectories.push(directory)
  return directory
}

function providerInput(name: string, key: string): {
  name: string
  type: 'openai-compatible'
  baseUrl: string
  model: string
  apiKey: string
} {
  return {
    name,
    type: 'openai-compatible',
    baseUrl: 'https://models.example.com/v1/',
    model: 'agent-model',
    apiKey: key
  }
}

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

describe('AgentStore', () => {
  it('retains Japanese settings and task languages after reopening the database',()=>{
    const directory=temporaryDirectory(),store=new AgentStore(directory)
    const provider=store.saveProvider(providerInput('Japanese fixture','synthetic-japanese-key'))
    store.updateAppSettings({language:'ja-JP'})
    const run=store.createRun('このファイルの用途を説明してください',provider,'ja-JP')
    store.close()
    const reopened=new AgentStore(directory)
    try{
      expect(reopened.getAppSettings().language).toBe('ja-JP')
      expect(reopened.getRun(run.id)?.language).toBe('ja-JP')
      reopened.updateAppSettings({language:'en-US'})
      expect(reopened.getRun(run.id)?.language).toBe('ja-JP')
    }finally{reopened.close()}
  })
  it('lists saved hints without unlocking or decrypting provider credentials',()=>{
    const directory=temporaryDirectory(),store=new AgentStore(directory)
    const saved=store.saveProvider(providerInput('Stored provider','synthetic-secret-1234'));store.close()
    const locked=new SecureAgentStore(directory,{...testKeyProtection,available:()=>false,decrypt:()=>{throw new Error('unexpected decryption')}})
    try{expect(locked.listProviders()[0]).toMatchObject({id:saved.id,keyPresent:true,keyHint:'••••1234'});expect(()=>locked.getPrivateProvider(saved.id)).toThrow('系统凭据存储不可用')}finally{locked.close()}
  })
  it('prunes only whole expired finished conversations while preserving cleanup context', () => {
    const directory = temporaryDirectory(), store = new AgentStore(directory)
    const provider = store.saveProvider(providerInput('Retention fixture', 'retention-secret'))
    const expired = ['completed', 'failed', 'cancelled'].map(status => {
      const run = store.createRun(status, provider)
      store.updateRun(run.id, { status: status as 'completed' | 'failed' | 'cancelled' })
      store.logToolCall(run.id, 'inspect_device', {}, {})
      return run
    })
    const active = store.createRun('Active', provider)
    const plan = store.createRun('Plan awaiting review', provider)
    store.updateRun(plan.id, { status: 'awaiting-confirmation' })
    const linked = store.createRun('Cleanup recovery context', provider)
    store.updateRun(linked.id, { status: 'completed' })
    const maintenance = store.createMaintenanceRun({ source: 'agent', agentRunId: linked.id, title: 'Keep recovery', operations: [{ operationId: 'retention-op', kind: 'delete-storage', title: 'Cleanup', reversible: false, recoveryMode: 'none' }] })
    const oldTurn = store.createRun('Old turn in recent conversation', provider)
    store.updateRun(oldTurn.id, { status: 'completed' })
    const newTurn = store.createRun('Recent turn', provider, 'zh-CN', oldTurn.conversationId)
    store.updateRun(newTurn.id, { status: 'completed' })
    const database = new DatabaseSync(path.join(directory, 'disk-collie.sqlite'))
    database.prepare('UPDATE agent_runs SET updated_at = ? WHERE id != ?').run('2025-01-01T00:00:00.000Z', newTurn.id)
    database.prepare('UPDATE agent_runs SET updated_at = ? WHERE id = ?').run('2026-11-20T00:00:00.000Z', newTurn.id)
    const timestamp = Date.parse('2026-12-01T00:00:00.000Z')
    expect(store.getAppSettings().aiHistoryRetentionDays).toBe(0)
    expect(store.pruneCompletedHistory(0, timestamp)).toBe(0)
    expect(store.pruneCompletedHistory(30, timestamp)).toBe(3)
    for (const run of expired) expect(store.getRun(run.id)).toBeNull()
    for (const run of [active, plan, linked, oldTurn, newTurn]) expect(store.getRun(run.id)).not.toBeNull()
    expect(store.getMaintenanceRun(maintenance.id)).not.toBeNull()
    expect(database.prepare('SELECT COUNT(*) AS count FROM tool_calls').get()).toEqual({ count: 0 })
    expect(store.getPrivateProvider(provider.id).apiKey).toBe('retention-secret')
    store.updateAppSettings({ aiHistoryRetentionDays: 90 })
    database.close(); store.close()
    const reopened = new AgentStore(directory)
    expect(reopened.getAppSettings().aiHistoryRetentionDays).toBe(90)
    reopened.close()
  })

  it('encrypts provider keys and keeps the master key outside SQLite', () => {
    const directory = temporaryDirectory()
    const store = new AgentStore(directory)
    const saved = store.saveProvider(providerInput('本地模型', 'secret-key-123456'))
    expect(saved.keyHint).toBe('••••3456')
    expect(store.getPrivateProvider(saved.id).apiKey).toBe('secret-key-123456')

    const database = new DatabaseSync(path.join(directory, 'disk-collie.sqlite'))
    const row = database.prepare(`
      SELECT api_key_iv, api_key_tag, api_key_ciphertext FROM ai_providers WHERE id = ?
    `).get(saved.id) as {
      api_key_iv: Uint8Array
      api_key_tag: Uint8Array
      api_key_ciphertext: Uint8Array
    }
    expect(row.api_key_iv.byteLength).toBe(12)
    expect(row.api_key_tag.byteLength).toBe(16)
    expect(Buffer.from(row.api_key_ciphertext).toString('utf8')).not.toContain('secret-key')
    database.close()
    // POSIX mode bits do not describe Windows ACLs. Encryption is checked on every platform.
    if (process.platform !== 'win32') expect(statSync(path.join(directory, 'agent-master.key')).mode & 0o777).toBe(0o600)
    expect(readFileSync(path.join(directory, 'agent-master.key')).toString('utf8')).toContain('DiskCollie protected key v1')
    expect(store.resolveModelDiscoveryInput({
      id: saved.id,
      type: 'openai-compatible',
      baseUrl: 'https://code.tczor.cn'
    })).toEqual({
      type: 'openai-compatible',
      baseUrl: 'https://code.tczor.cn/v1',
      apiKey: 'secret-key-123456'
    })
    store.close()
  })

  it('supports multiple providers, one default, and stable connection state', () => {
    const directory = temporaryDirectory()
    const store = new AgentStore(directory)
    const first = store.saveProvider(providerInput('供应商一', 'first-secret'))
    const second = store.saveProvider(providerInput('供应商二', 'second-secret'))
    expect(first.isDefault).toBe(true)
    expect(second.isDefault).toBe(false)

    store.markProviderConnection(first.id, 'connected')
    const renamed = store.saveProvider({
      ...providerInput('供应商一（重命名）', ''),
      id: first.id,
      apiKey: undefined
    })
    expect(renamed.connectionState).toBe('connected')

    store.setDefaultProvider(second.id)
    const providers = store.listProviders()
    expect(providers.find((provider) => provider.id === second.id)?.isDefault).toBe(true)
    expect(providers.filter((provider) => provider.isDefault)).toHaveLength(1)
    expect(() => store.deleteProvider(second.id)).toThrow('另一个供应商')
    store.deleteProvider(first.id)
    expect(store.listProviders().map((provider: AgentProvider) => provider.id)).toEqual([second.id])
    store.close()
  })

  it('migrates existing Antigravity Gemini proxies to the dedicated provider type', () => {
    const directory = temporaryDirectory()
    const store = new AgentStore(directory)
    const saved = store.saveProvider({
      name: 'Antigravity proxy',
      type: 'google',
      baseUrl: 'https://code.tczor.cn/antigravity',
      model: 'gemini-3.1-pro-high',
      apiKey: 'antigravity-secret'
    })
    store.close()

    const database = new DatabaseSync(path.join(directory, 'disk-collie.sqlite'))
    database.prepare('UPDATE ai_providers SET type = ? WHERE id = ?').run('google', saved.id)
    database.exec('PRAGMA user_version = 2')
    database.close()

    const migrated = new AgentStore(directory)
    expect(migrated.listProviders()[0]).toMatchObject({
      type: 'antigravity',
      baseUrl: 'https://code.tczor.cn/antigravity/v1beta'
    })
    migrated.close()
  })

  it('imports external providers idempotently and de-duplicates matching manual providers', () => {
    const directory = temporaryDirectory()
    const store = new AgentStore(directory)
    store.saveProvider(providerInput('Existing provider', 'same-secret'))
    const imported = store.syncImportedProviders([
      {
        id: 'cc-switch-claude-source',
        name: 'Duplicate external provider',
        type: 'openai-compatible',
        baseUrl: 'https://models.example.com/v1',
        model: 'agent-model',
        apiKey: 'same-secret'
      },
      {
        id: 'cc-switch-codex-source',
        name: 'CC Switch provider',
        type: 'openai',
        baseUrl: 'https://codex.example.com',
        model: 'gpt-test',
        apiKey: 'external-secret'
      }
    ])
    expect(imported).toBe(1)
    expect(store.listProviders()).toHaveLength(2)
    expect(store.getPrivateProvider('cc-switch-codex-source').apiKey).toBe('external-secret')
    expect(store.syncImportedProviders([{
      id: 'cc-switch-codex-source',
      name: 'CC Switch provider',
      type: 'openai',
      baseUrl: 'https://codex.example.com',
      model: 'gpt-test',
      apiKey: 'external-secret'
    }])).toBe(0)
    store.close()
  })

  it('removes rejected local imports and promotes a remaining provider when needed', () => {
    const directory = temporaryDirectory()
    const store = new AgentStore(directory)
    const claude = {
      id: 'local-config-claude-source',
      name: 'Claude local',
      type: 'anthropic' as const,
      baseUrl: 'https://claude.example.com',
      model: 'claude-test',
      apiKey: 'claude-secret'
    }
    const gemini = {
      id: 'local-config-gemini-source',
      name: 'Gemini local',
      type: 'google' as const,
      baseUrl: 'https://gemini.example.com',
      model: 'gemini-test',
      apiKey: 'gemini-secret'
    }

    expect(store.syncLocalImportedProviders([claude, gemini])).toEqual({ imported: 2, removed: 0 })
    expect(store.listProviders().find((provider) => provider.id === claude.id)?.isDefault).toBe(true)

    expect(store.syncLocalImportedProviders([gemini])).toEqual({ imported: 0, removed: 1 })
    expect(store.listProviders()).toEqual([
      expect.objectContaining({ id: gemini.id, isDefault: true })
    ])
    store.close()
  })

  it('keeps CC Switch imports as independent editable copies', () => {
    const directory = temporaryDirectory()
    const store = new AgentStore(directory)
    const claude = {
      id: 'cc-switch-claude-source',
      name: 'Claude relay',
      type: 'anthropic' as const,
      baseUrl: 'https://claude.example.com',
      model: 'claude-test',
      apiKey: 'claude-secret'
    }
    const gemini = {
      id: 'cc-switch-gemini-source',
      name: 'Gemini relay',
      type: 'google' as const,
      baseUrl: 'https://gemini.example.com',
      model: 'gemini-test',
      apiKey: 'gemini-secret'
    }

    expect(store.syncCcSwitchImportedProviders([claude, gemini])).toEqual({
      imported: 2,
      removed: 0
    })
    expect(store.listProviders().find((provider) => provider.id === claude.id)?.isDefault).toBe(true)

    expect(store.syncCcSwitchImportedProviders([gemini])).toEqual({ imported: 0, removed: 0 })
    expect(store.listProviders()).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: claude.id, name: 'Claude relay', isDefault: true }),
      expect.objectContaining({ id: gemini.id, name: 'Gemini relay', isDefault: false })
    ]))

    const edited = store.saveProvider({
      id: claude.id,
      name: 'My editable relay',
      type: 'anthropic',
      baseUrl: 'https://diskcollie.example.com/v1',
      model: 'edited-model',
      apiKey: ''
    })
    expect(edited.name).toBe('My editable relay')
    expect(store.syncCcSwitchImportedProviders([])).toEqual({ imported: 0, removed: 0 })
    expect(store.getPrivateProvider(claude.id)).toMatchObject({
      name: 'My editable relay',
      baseUrl: 'https://diskcollie.example.com/v1',
      model: 'edited-model'
    })
    store.close()
  })

  it('persists completion of the one-time local AI configuration import', () => {
    const directory = temporaryDirectory()
    const store = new AgentStore(directory)
    expect(store.hasCompletedLocalAiConfigImport()).toBe(false)
    store.markLocalAiConfigImportCompleted()
    expect(store.hasCompletedLocalAiConfigImport()).toBe(true)
    store.close()

    const reopened = new AgentStore(directory)
    expect(reopened.hasCompletedLocalAiConfigImport()).toBe(true)
    reopened.close()
  })

  it('persists the one-time CC Switch import prompt independently from copied providers', () => {
    const directory = temporaryDirectory()
    const store = new AgentStore(directory)
    expect(store.hasCompletedCcSwitchImportPrompt()).toBe(false)
    store.markCcSwitchImportPromptCompleted()
    expect(store.hasCompletedCcSwitchImportPrompt()).toBe(true)
    store.close()

    const reopened = new AgentStore(directory)
    expect(reopened.hasCompletedCcSwitchImportPrompt()).toBe(true)
    reopened.close()
  })

  it('persists scan exclusions independently from legacy ignored candidates',()=>{
    const directory=temporaryDirectory(),store=new AgentStore(directory)
    expect(store.getAppSettings().scanExcludedDirectories).toEqual([])
    store.updateAppSettings({scanExcludedDirectories:['/Users/alex/Private/','/Users/alex/Private','relative'],storageWhitelist:['/old/cache']})
    store.close()
    const reopened=new AgentStore(directory)
    expect(reopened.getAppSettings()).toMatchObject({scanExcludedDirectories:['/Users/alex/Private'],storageWhitelist:['/old/cache']})
    reopened.updateAppSettings({scanExcludedDirectories:[]});reopened.close()
    const final=new AgentStore(directory);expect(final.getAppSettings().scanExcludedDirectories).toEqual([]);final.close()
  })

  it('migrates legacy settings and persists runs in SQLite', () => {
    const directory = temporaryDirectory()
    writeFileSync(path.join(directory, 'app-settings.json'), JSON.stringify({
      language: 'en-US',
      theme: 'graphite',
      launchAtLogin: true,
      storageWhitelist: ['/tmp/cache']
    }))
    const store = new AgentStore(directory)
    expect(store.getAppSettings()).toMatchObject({
      language: 'en-US',
      theme: 'graphite',
      launchAtLogin: true,
      storageWhitelist: ['/tmp/cache']
    })
    const provider = store.saveProvider(providerInput('Provider', 'history-secret'))
    const created = store.createRun('检查存储空间', provider)
    const completed = store.updateRun(created.id, {
      status: 'completed',
      response: '没有需要处理的内容'
    })
    store.logToolCall(created.id, 'inspect_storage', {}, [])
    expect(store.listRuns()).toEqual([completed])
    store.deleteRun(created.id)
    expect(store.listRuns()).toEqual([])

    const database = new DatabaseSync(path.join(directory, 'disk-collie.sqlite'))
    expect(database.prepare('PRAGMA user_version').get()).toEqual({ user_version: 5 })
    expect(database.prepare('SELECT COUNT(*) AS count FROM tool_calls').get()).toEqual({ count: 0 })
    database.close()
    store.close()
  })

  it('deletes multiple runs in one transaction', () => {
    const store = new AgentStore(temporaryDirectory())
    const provider = store.saveProvider(providerInput('Provider', 'batch-secret'))
    const first = store.createRun('First task', provider)
    const second = store.createRun('Second task', provider)
    const retained = store.createRun('Retained task', provider)
    store.logToolCall(first.id, 'inspect_device', {}, { ok: true })

    store.deleteRuns([first.id, second.id, first.id])

    expect(store.getRun(first.id)).toBeNull()
    expect(store.getRun(second.id)).toBeNull()
    expect(store.getRun(retained.id)).not.toBeNull()
    expect(() => store.deleteRuns([])).toThrow()
    store.close()
  })

  it('records maintenance operations independently from Agent conversations', () => {
    const store = new AgentStore(temporaryDirectory())
    const run = store.createMaintenanceRun({
      source: 'direct',
      scanId: 'scan-1',
      title: 'Clean rebuildable cache',
      operations: [{
        operationId: 'operation-1',
        kind: 'delete-storage',
        title: 'Xcode DerivedData · Clean permanently',
        reversible: false,
        estimatedBytes: 4096,
        recoveryMode: 'none'
      }, {
        operationId: 'operation-2',
        kind: 'trash-home-artifact',
        title: '.legacy · Move to Trash',
        reversible: true,
        estimatedBytes: 1024,
        recoveryMode: 'trash'
      }]
    })
    store.completeMaintenanceOperation(run.operations[0].id, {
      status: 'completed',
      actualBytes: 4000,
      message: 'Completed'
    })
    store.completeMaintenanceOperation(run.operations[1].id, {
      status: 'failed',
      errorCode: 'operation.execution_failed',
      message: 'Target changed'
    })

    expect(store.completeMaintenanceRun(run.id)).toMatchObject({
      source: 'direct',
      scanId: 'scan-1',
      status: 'partial',
      operations: [{
        operationId: 'operation-1',
        status: 'completed',
        actualBytes: 4000,
        recoveryAvailable: false
      }, {
        operationId: 'operation-2',
        status: 'failed',
        errorCode: 'operation.execution_failed'
      }]
    })
    store.deleteMaintenanceRuns([run.id])
    expect(store.listMaintenanceRuns()).toEqual([])
    store.close()
  })

  it('keeps local recovery references private while exposing availability', () => {
    const store = new AgentStore(temporaryDirectory())
    const run = store.createMaintenanceRun({
      source: 'terminal',
      title: 'Terminal optimization',
      operations: [{
        operationId: 'terminal-1',
        kind: 'dedupe-path',
        title: 'Deduplicate PATH',
        reversible: true,
        recoveryMode: 'backup'
      }]
    })
    store.completeMaintenanceOperation(run.operations[0].id, {
      status: 'completed',
      recoveryRef: '/private/local/.zshrc.diskcollie-backup',
      message: 'Completed'
    })
    store.completeMaintenanceRun(run.id)

    const listed = store.listMaintenanceRuns()[0]
    expect(listed.operations[0].recoveryAvailable).toBe(true)
    expect(JSON.stringify(listed)).not.toContain('/private/local')
    expect(store.getMaintenanceRecovery(listed.operations[0].id)).toEqual({
      mode: 'backup',
      reference: '/private/local/.zshrc.diskcollie-backup'
    })
    store.close()
  })
})

it('uses the system preference only for a fresh profile and preserves migrated or saved choices',()=>{
  const directory=temporaryDirectory()
  const store=new SecureAgentStore(directory,testKeyProtection,'ja-JP')
  expect(store.getAppSettings().language).toBe('ja-JP')
  store.updateAppSettings({language:'en-US'});store.close()
  const reopened=new SecureAgentStore(directory,testKeyProtection,'zh-CN')
  expect(reopened.getAppSettings().language).toBe('en-US');reopened.close()
  const legacy=temporaryDirectory()
  writeFileSync(path.join(legacy,'app-settings.json'),JSON.stringify({language:'zh-CN'}))
  const migrated=new SecureAgentStore(legacy,testKeyProtection,'ja-JP')
  expect(migrated.getAppSettings().language).toBe('zh-CN');migrated.close()
})
