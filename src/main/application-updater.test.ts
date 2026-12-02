import {execFileSync} from 'node:child_process'
import {copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync} from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {describe, expect, it} from 'vitest'
import {installSparkleUpdate, sparkleUpdaterCommand} from './application-updater'

describe('application update authorization',()=>{
  it.skipIf(process.platform!=='darwin')('rejects a real ad-hoc bundle before downloading any replacement',async()=>{
    const root=mkdtempSync(path.join(os.tmpdir(),'diskcollie-adhoc-')),bundle=path.join(root,'Fixture.app')
    try{
      mkdirSync(path.join(bundle,'Contents/MacOS'),{recursive:true});copyFileSync('/usr/bin/true',path.join(bundle,'Contents/MacOS/Fixture'))
      writeFileSync(path.join(bundle,'Contents/Info.plist'),'<?xml version="1.0"?><plist version="1.0"><dict><key>CFBundleIdentifier</key><string>local.audit.fixture</string><key>CFBundleExecutable</key><string>Fixture</string><key>CFBundlePackageType</key><string>APPL</string></dict></plist>')
      execFileSync('/usr/bin/codesign',['--force','--sign','-',bundle],{stdio:'pipe'})
      await expect(installSparkleUpdate({target:bundle,downloadUrl:'https://invalid.example/update.zip'})).rejects.toThrow('无法验证当前应用身份')
      await expect(installSparkleUpdate({target:bundle,downloadUrl:'https://invalid.example/update.zip'},'ja-JP')).rejects.toThrow('アプリの識別情報')
    }finally{rmSync(root,{recursive:true,force:true})}
  })
  it.skipIf(process.platform==='win32')('rejects a framework updater symlink escaping the target bundle',()=>{
    const root=mkdtempSync(path.join(os.tmpdir(),'diskcollie-helper-')),bundle=path.join(root,'Fixture.app'),directory=path.join(bundle,'Contents/Frameworks/Sparkle.framework/Versions/Current')
    try{
      mkdirSync(directory,{recursive:true});writeFileSync(path.join(root,'sparkle'),'fixture');symlinkSync(path.join(root,'sparkle'),path.join(directory,'sparkle'))
      expect(sparkleUpdaterCommand(bundle)).toBeNull()
    }finally{rmSync(root,{recursive:true,force:true})}
  })
})
