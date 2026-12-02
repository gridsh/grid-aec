/**
 * MSG-51: the draft Japanese file: a partial table of English keys with their placeholders,
 * marked a draft no person has reviewed, said in Japanese where it has a key and in English where
 * it lacks one; and the Japanese labels and words for the room uses.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { en } from '../en'
import { ja, STATUS } from '../ja'
import { DRAFT_LANGUAGES, DRAFT_STATUS, FILE_LANGUAGES, languageDecimal, languagesGridHas, LANGUAGES, readLanguage } from '../languages'
import { joined, loadLanguage, name, num, placeholders, say } from '../say'
import { foldLabel, labelOfUse, languageOfNames, roomUseOfLabel, USE_LABELS, USE_WORDS_BY_LANGUAGE } from '../uses'
import { groundFloorName } from '../words'
import { ROOM_USES, readUse } from '../../types/floorplan'

describe('the draft Japanese file (MSG-51)', () => {
  it('is a partial table: its keys are English keys, with the same placeholders, none empty', () => {
    const keys = Object.keys(ja) as (keyof typeof en)[]
    expect(keys.length).toBeGreaterThan(100)
    expect(keys.length).toBeLessThan(Object.keys(en).length)
    for (const key of keys) {
      expect(en[key], key).toBeDefined()
      expect(ja[key], key).not.toBe('')
      expect(placeholders(ja[key]!).sort(), key).toEqual(placeholders(en[key]).sort())
    }
  })

  it('is marked a draft no person has reviewed, in the file, in the status table and in the docs', () => {
    expect(DRAFT_LANGUAGES).toContain('ja')
    expect(LANGUAGES as readonly string[]).not.toContain('ja')
    expect(FILE_LANGUAGES).toContain('ja')
    expect(DRAFT_STATUS.ja).toBe('draft translation, not reviewed')
    expect(STATUS).toBe(DRAFT_STATUS.ja)
    expect(readFileSync(resolve(__dirname, '../ja.ts'), 'utf8')).toContain('Status: draft translation, not reviewed.')
    expect(readFileSync(resolve(__dirname, '../../../../../docs/languages.md'), 'utf8')).toMatch(/\| Japanese \| `ja\.ts` \| draft translation, not reviewed, in part \|/)
    expect(languagesGridHas()).toContain('ja (a draft, in part)')
  })

  it('is loaded when asked for, by its tag with or without a region', async () => {
    expect(readLanguage('ja-JP')).toBe('ja')
    await loadLanguage('ja')
    expect(say('ja', 'label')).toBe('一般的な目安であり、地域の規定ではありません')
  })

  it('says its own words in Japanese and any other key in English, without changing English', async () => {
    await loadLanguage('ja')
    expect(say('ja', 'sheet.block.scale')).toBe('縮尺')
    expect(say('ja', 'sheet.roomSchedule')).toBe('室面積表')
    expect(say('ja', 'drawing.faults.some', { count: 2 })).toBe('この階で確認すべき箇所（2 件）、チェックと同じ番号：')
    expect(say('ja', 'thing.room', { id: name('台所') })).toBe('室 "台所"')
    expect(say('ja', 'sheet.total.rooms.metric', { count: 3, area: num('12.5') })).toBe('3 室、12.5 m²')
    expect(say('ja', 'sheet.months').split(' ')).toHaveLength(12)
    expect(say('ja', 'check.noExit', { floor: name('F1') })).toBe(say('en', 'check.noExit', { floor: name('F1') }))
    expect(say('en', 'sheet.block.scale')).toBe('Scale')
  })

  it('joins a list with Japanese words and writes a decimal point', async () => {
    await loadLanguage('ja')
    expect(say('ja', 'sheet.limits', { left: joined(['a', 'b', 'c'], 'join.comma', 'join.and') })).toMatch(/^計画のデータのみから作図。/)
    expect(languageDecimal('ja')).toBe('point')
  })
})

describe('room uses in Japanese (MSG-51)', () => {
  it('labels every use, each label once, and each reads back as its use', () => {
    const labels = USE_LABELS.ja!
    expect(Object.keys(labels).sort()).toEqual([...ROOM_USES].sort())
    const folded = Object.values(labels).map(foldLabel)
    expect(new Set(folded).size).toBe(folded.length)
    for (const use of ROOM_USES) expect(roomUseOfLabel(labels[use]), use).toBe(use)
  })

  it('reads a person\'s own Japanese words for a use as that use', () => {
    for (const [word, use] of Object.entries(USE_WORDS_BY_LANGUAGE.ja!)) expect(readUse(word), word).toBe(use)
    expect(readUse('台所')).toBe('kitchen')
    expect(readUse('洋室')).toBe('bedroom')
    expect(labelOfUse('ja', 'kitchen')).toBe('キッチン')
  })

  it('names the one floor in Japanese, and hears a plan named in Japanese', () => {
    expect(groundFloorName('ja')).toBe('1階')
    expect(languageOfNames(['台所', '洋室', 'トイレ'])).toBe('ja')
  })
})
