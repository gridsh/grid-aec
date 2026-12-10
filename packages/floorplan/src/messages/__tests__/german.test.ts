/**
 * MSG-42: the German message file, a draft first slice: every key it has is an English key with
 * the same placeholders; a key it lacks is said in English; its labels and ground floor are whole.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { de, STATUS } from '../de'
import { en } from '../en'
import { DRAFT_LANGUAGES, DRAFT_STATUS, GROUND_FLOOR_NAME, LANGUAGE_DECIMAL, LANGUAGES, readLanguage } from '../languages'
import { loadLanguage, name, num, placeholders, say, type MessageKey } from '../say'
import { groundFloorName } from '../words'
import { labelOfUse, languageOfNames, roomUseOfLabel, USE_LABELS } from '../uses'
import { ROOM_USES } from '../../types/floorplan'

describe('the German message file (MSG-42)', () => {
  it('has only English keys, with the English placeholders, and no empty wording', () => {
    const bad: string[] = []
    for (const [key, text] of Object.entries(de)) {
      const want = (en as Record<string, string>)[key]
      if (want === undefined) bad.push(`${key}: no such key`)
      else if (JSON.stringify(placeholders(text!).sort()) !== JSON.stringify(placeholders(want).sort())) bad.push(`${key}: placeholders`)
      if (text === '') bad.push(`${key}: empty`)
    }
    expect(bad).toEqual([])
    expect(Object.keys(de).length).toBeGreaterThan(80)
  })

  it('is a draft, in the file, the status table and the docs', () => {
    expect(DRAFT_LANGUAGES).toContain('de')
    expect(LANGUAGES).not.toContain('de')
    expect(DRAFT_STATUS.de).toBe('draft translation, not reviewed')
    expect(STATUS).toBe(DRAFT_STATUS.de)
    expect(readFileSync(resolve(__dirname, '../de.ts'), 'utf8')).toContain('Status: draft translation, not reviewed.')
    expect(readFileSync(resolve(__dirname, '../../../../../docs/languages.md'), 'utf8')).toMatch(/\| German \| `de\.ts` \| draft translation, not reviewed/)
  })

  it('says its words in German with a decimal comma, and a key it lacks in English', async () => {
    await loadLanguage('de')
    expect(readLanguage('de-DE')).toBe('de')
    expect(LANGUAGE_DECIMAL.de).toBe('comma')
    expect(say('de', 'check.passage.door.width', { size: num('0.80') })).toBe('Die Tür ist 0,80 m breit')
    const lacking = Object.keys(en).find((key) => !(key in de)) as MessageKey
    expect(say('de', lacking)).toBe(say('en', lacking))
  })

  it('labels every use and the ground floor in German, and reads the labels back', () => {
    for (const use of ROOM_USES) {
      expect(USE_LABELS.de?.[use], use).toBeTruthy()
      expect(roomUseOfLabel(labelOfUse('de', use)), use).toBe(use)
    }
    expect(labelOfUse('de', 'bedroom')).toBe('Schlafzimmer')
    expect(GROUND_FLOOR_NAME.de).toBe('Erdgeschoss')
    expect(groundFloorName('de')).toBe('Erdgeschoss')
    expect(languageOfNames(['Küche', 'Schlafzimmer', 'Flur'])).toBe('de')
  })
})
