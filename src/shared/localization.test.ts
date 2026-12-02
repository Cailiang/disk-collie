import { describe,expect,it } from 'vitest'
import { localeCatalogs,supportedLocales,translate,normalizeLocale,localizeText,preferredLocale } from './localization'
import {normalizeAppSettings} from './app-settings'
describe('language resources',()=>{
  it('ships complete catalogs with matching interpolation variables',()=>{
    const reference=localeCatalogs['en-US']
    for(const locale of supportedLocales){
      const catalog=localeCatalogs[locale.id]
      expect(Object.keys(catalog).sort()).toEqual(Object.keys(reference).sort())
      for(const key of Object.keys(reference)){
        expect(catalog[key].trim().length,key).toBeGreaterThan(0)
        const slots=(v:string):string[]=>[...v.matchAll(/\{(\w+)\}/g)].map((v)=>v[1]).sort()
        expect(slots(catalog[key]),key).toEqual(slots(reference[key]))
      }
    }
  })
  it('interpolates values without interpreting markup or losing zero',()=>{
    expect(translate('en-US','common.selected',{count:0})).toBe('0 selected')
    expect(translate('zh-CN','common.selected',{count:2})).toBe('已选 2 项')
    expect(translate('ja-JP','common.selected',{count:0})).toBe('0 件選択中')
    expect(translate('en-US','missing.key')).toBe('missing.key')
  })
  it('accepts Japanese settings and localizes scanner copy and AI language instructions',()=>{
    expect(normalizeLocale('ja-JP')).toBe('ja-JP')
    expect(normalizeLocale('invalid')).toBe('zh-CN')
    expect(normalizeAppSettings({language:'ja-JP'}).language).toBe('ja-JP')
    expect(localizeText('ja-JP','NVM 在启动阶段加载','NVM loads during shell startup')).toBe('シェル起動時に NVM を読み込んでいます')
    expect(translate('ja-JP','runtime.write_every_user_visible_summary_title_explanati.857d7a')).toContain('すべて日本語')
  })
})

it('selects supported system languages with English fallback',()=>{
  expect(preferredLocale(['ja-JP','en-US'])).toBe('ja-JP')
  expect(preferredLocale(['zh-TW'])).toBe('zh-CN')
  expect(preferredLocale(['en-GB','ja'])).toBe('en-US')
  expect(preferredLocale(['de-DE'])).toBe('en-US')
  expect(preferredLocale([])).toBe('en-US')
})
