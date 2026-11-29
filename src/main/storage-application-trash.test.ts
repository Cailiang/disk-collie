import {afterEach,describe,expect,it,vi} from 'vitest'
import {mkdtemp,mkdir,writeFile,readFile,rm,realpath,readdir,rename,lstat,symlink,chmod} from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {trashRegisteredApplication} from './storage-application-trash'
import {command} from './startup/common'

const fixtures:string[]=[]
afterEach(async()=>{await Promise.all(fixtures.splice(0).map(root=>rm(root,{recursive:true,force:true})))})
async function fixture(){
  const home=await realpath(await mkdtemp(path.join(os.tmpdir(),'diskcollie-app-trash-')));fixtures.push(home)
  const target=path.join(home,'Applications',"DingTalk ' $(printf injected).app")
  await mkdir(path.join(target,'Contents/DiagnosticReports'),{recursive:true})
  await writeFile(path.join(target,'Contents/Info.plist'),'owned app identity')
  const privateReport=path.join(target,'Contents/DiagnosticReports/private.diag');await writeFile(privateReport,'owned private report');await chmod(privateReport,0)
  const outside=path.join(home,'keep-personal-file');await writeFile(outside,'keep outside data');await symlink(outside,path.join(target,'Contents/link'))
  const original=await lstat(target)
  const validate=vi.fn(async()=>{const current=await lstat(target);if(current.ino!==original.ino||current.isSymbolicLink())throw new Error('storage.applicationTrashChanged')})
  const trash=vi.fn(async()=>{throw new Error('未能将“钉钉”移到废纸篓，因为您没有权限来访问该诊断报告。')})
  return {home,target,outside,original,validate,trash}
}
const permission=()=>Object.assign(new Error('Owned permission failure'),{stderr:'DiskCollieApplicationMovePermission\n'})
async function trashed(home:string,target:string):Promise<string>{
  const names=await readdir(path.join(home,'.Trash'))
  expect(names).toHaveLength(1)
  return path.join(home,'.Trash',names[0],path.basename(target))
}

describe.skipIf(process.platform!=='darwin')('registered macOS application Trash',()=>{
  it('uses a physical whole-bundle move after the misleading diagnostic-report error, preserving private entries and outside files',async()=>{
    const owned=await fixture(),run=vi.fn<typeof command>(command)
    await trashRegisteredApplication(owned.target,owned.validate,'zh-CN',{...owned,run})
    const moved=await trashed(owned.home,owned.target)
    expect((await lstat(moved)).ino).toBe(owned.original.ino)
    expect((await lstat(path.join(moved,'Contents/DiagnosticReports/private.diag'))).mode&0o777).toBe(0)
    expect((await lstat(path.join(moved,'Contents/link'))).isSymbolicLink()).toBe(true)
    expect(await readFile(owned.outside,'utf8')).toBe('keep outside data')
    await expect(lstat(owned.target)).rejects.toMatchObject({code:'ENOENT'})
    expect(run.mock.calls.every(([file])=>file==='/usr/bin/perl')).toBe(true)
  })
  it('requests one explained administrator authorization only after a real move permission failure',async()=>{
    const owned=await fixture()
    const run=vi.fn<typeof command>(async(file,args)=>{
      if(file==='/usr/bin/perl')throw permission()
      expect(args[3]).toContain('DiskCollie');expect(args[3]).toContain(path.basename(owned.target))
      return command('/bin/sh',['-c',args[2]])
    })
    await trashRegisteredApplication(owned.target,owned.validate,'zh-CN',{...owned,run})
    expect(run.mock.calls.map(([file])=>file)).toEqual(['/usr/bin/perl','/usr/bin/osascript'])
    expect((await lstat(await trashed(owned.home,owned.target))).ino).toBe(owned.original.ino)
    expect(await readFile(owned.outside,'utf8')).toBe('keep outside data')
  })
  it('preserves the application when authorization is cancelled and removes only the empty reserved directory',async()=>{
    const owned=await fixture(),run=vi.fn<typeof command>(async(file)=>{if(file==='/usr/bin/perl')throw permission();throw new Error('User cancelled (-128)')})
    await expect(trashRegisteredApplication(owned.target,owned.validate,'en-US',{...owned,run})).rejects.toThrow('storage.applicationTrashCancelled')
    expect((await lstat(owned.target)).ino).toBe(owned.original.ino)
    expect(await readdir(path.join(owned.home,'.Trash'))).toEqual([])
    expect(run.mock.calls.filter(([file])=>file==='/usr/bin/osascript')).toHaveLength(1)
  })
  it('rejects a replacement application introduced while the system authorization dialog is open',async()=>{
    const owned=await fixture(),retained=path.join(owned.home,'retained.app')
    const run:typeof command=async(file,args)=>{
      if(file==='/usr/bin/perl')throw permission()
      await rename(owned.target,retained);await mkdir(owned.target)
      return command('/bin/sh',['-c',args[2]])
    }
    await expect(trashRegisteredApplication(owned.target,owned.validate,'en-US',{...owned,run})).rejects.toThrow('storage.applicationTrashChanged')
    expect((await lstat(retained)).ino).toBe(owned.original.ino)
    expect(await readdir(owned.target)).toEqual([])
    expect(await readdir(path.join(owned.home,'.Trash'))).toEqual([])
  })
  it('never overwrites a destination that appeared after reservation, and does not elevate a collision',async()=>{
    const owned=await fixture(),run=vi.fn<typeof command>(async(file,args)=>{
      const destination=path.join(args[6],args[7]);await writeFile(destination,'keep existing Trash item')
      return command(file,args)
    })
    await expect(trashRegisteredApplication(owned.target,owned.validate,'en-US',{...owned,run})).rejects.toThrow('storage.applicationTrashMoveFailed')
    expect(await readFile(await trashed(owned.home,owned.target),'utf8')).toBe('keep existing Trash item')
    expect((await lstat(owned.target)).ino).toBe(owned.original.ino)
    expect(run).toHaveBeenCalledOnce()
  })
  it('requires actual source disappearance and the original inode in Trash before reporting success',async()=>{
    const owned=await fixture(),run=vi.fn<typeof command>(async()=> 'DiskCollieApplicationMoved\n')
    await expect(trashRegisteredApplication(owned.target,owned.validate,'en-US',{...owned,run})).rejects.toThrow('storage.applicationTrashVerificationFailed')
    expect((await lstat(owned.target)).ino).toBe(owned.original.ino)
  })
  it('does not retry a cancelled native Trash action or authorize paths outside application roots',async()=>{
    const owned=await fixture(),run=vi.fn<typeof command>()
    await expect(trashRegisteredApplication(owned.target,owned.validate,'en-US',{...owned,trash:async()=>{throw new Error('NSUserCancelledError 3072')},run})).rejects.toThrow('storage.applicationTrashCancelled')
    const invalid=path.join(owned.home,'outside.app');await mkdir(invalid)
    await expect(trashRegisteredApplication(invalid,async()=>undefined,'en-US',{...owned,run})).rejects.toThrow('storage.applicationTrashUnavailable')
    expect(run).not.toHaveBeenCalled();expect(await readFile(owned.outside,'utf8')).toBe('keep outside data')
  })
})
