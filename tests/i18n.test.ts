import {test} from 'node:test'
import assert from 'node:assert/strict'
import {browserLocale} from '../src/i18n'

test('match the first supported browser language, including regional variants',()=>{
  assert.equal(browserLocale(['fr-FR','ja-JP','en-US']),'ja')
  assert.equal(browserLocale(['zh-Hant-TW','en']),'zh-CN')
  assert.equal(browserLocale(['en-GB','zh-CN']),'en')
})

test('default to English without a supported language',()=>{
  assert.equal(browserLocale([]),'en')
  assert.equal(browserLocale(['es','de-DE']),'en')
})
