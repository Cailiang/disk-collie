import {renderToStaticMarkup} from 'react-dom/server'
import type {ComponentProps} from 'react'
import {describe,expect,it} from 'vitest'
import {DEFAULT_APP_SETTINGS} from '../../../shared/app-settings'
import {I18nProvider} from '../i18n'
import {demoResult} from '../demo'
import {HealthPage} from './HealthPage'
import {supportedLocales,translate} from '../../../shared/localization'

const noop=():void=>{}
function render(overrides:Partial<ComponentProps<typeof HealthPage>>={}){
  const props:ComponentProps<typeof HealthPage>={standaloneTerminal:true,result:null,settings:DEFAULT_APP_SETTINGS,scanBusy:false,progress:null,storageMode:'safe',restoreTarget:null,selectedIds:new Set(),onRestoreComplete:noop,onScan:noop,onStorageModeChange:noop,onRevealCandidate:noop,onAgentPrompt:noop,onDirectAction:noop,onDirectActions:noop,onSelectedIdsChange:noop,onDirectTerminalFixes:noop,onRevealTerminalFinding:noop,onIgnore:noop,onManageIgnored:noop,...overrides}
  return renderToStaticMarkup(<I18nProvider language={props.settings.language}><HealthPage {...props}/></I18nProvider>)
}

describe('terminal scan states',()=>{
  it('does not present an unscanned configuration as a completed empty result',()=>{
    const html=render()
    expect(html).toContain('尚未扫描终端启动项')
    expect(html).toContain('开始扫描')
    expect(html).not.toContain('重新扫描')
    expect(html).not.toContain('cleanup-summary-band')
    expect(html).not.toContain('cleanup-workspace')
  })
  it('shows failure and retry without inventing scan results in every language',()=>{
    for(const {id:language} of supportedLocales){
      const html=render({scanError:'Owned scan failure',settings:{...DEFAULT_APP_SETTINGS,language}})
      expect(html).toContain('data-scan-state="failed"')
      expect(html).toContain('Owned scan failure')
      expect(html).toContain(translate(language,'common.retry'))
      expect(html).not.toContain('cleanup-workspace')
    }
  })
  it('shows only progress on the first scan and empty results only after completion',()=>{
    const scanning=render({scanBusy:true})
    expect(scanning).toContain('terminal-scan-area')
    expect(scanning).not.toContain('cleanup-empty')
    expect(scanning).not.toContain('cleanup-summary-band')
    const complete=render({result:{...demoResult,terminal:{...demoResult.terminal,findings:[]}}})
    expect(complete).toContain('cleanup-summary-band')
    expect(complete).toContain('cleanup-workspace')
    expect(complete).toContain('重新扫描')
    expect(complete).not.toContain('data-scan-state')
  })
})
