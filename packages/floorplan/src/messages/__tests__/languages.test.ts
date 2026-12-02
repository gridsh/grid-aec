/**
 * MSG-11: one message file per language, with the same keys and the same placeholders; the room
 * uses with one label per language, read back in any of them; and `say`, which fills a wording
 * with figures in the language's decimal mark and names as the plan writes them.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { en } from '../en'
import { es, STATUS } from '../es'
import { zh, STATUS as ZH_STATUS } from '../zh'
import { fr, STATUS as FR_STATUS, UNTRANSLATED } from '../fr'
import { DRAFT_LANGUAGES, DRAFT_STATUS, FILE_LANGUAGES, languagesGridHas, LANGUAGE_DECIMAL, LANGUAGE_STATUS, LANGUAGES, readLanguage } from '../languages'
import { joined, name, num, placeholders, registerMessages, said, say, sayParts, valuesData } from '../say'
import { foldLabel, labelOfUse, roomUseOfLabel, USE_LABELS } from '../uses'
import { groundFloorName } from '../words'
import { FloorPlanSchema, ROOM_USES, readUse } from '../../types/floorplan'
import { statedDisplay } from '../../types/units'

const TABLES = { en, es } as const
registerMessages('es', es)
registerMessages('fr', fr)

describe('the message files (MSG-11)', () => {
  it('have the same keys in every language', () => {
    const keys = Object.keys(en).sort()
    expect(keys.length).toBeGreaterThan(1000)
    for (const language of LANGUAGES) expect(Object.keys(TABLES[language]).sort(), language).toEqual(keys)
  })

  it('give each key the same placeholders in every language', () => {
    const differ: string[] = []
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      const want = placeholders(en[key]).sort()
      for (const language of LANGUAGES) {
        const got = placeholders(TABLES[language][key]).sort()
        if (JSON.stringify(got) !== JSON.stringify(want)) differ.push(`${language} ${key}: ${got.join(',')} for ${want.join(',')}`)
      }
    }
    expect(differ).toEqual([])
  })

  it('leave no wording empty', () => {
    for (const language of LANGUAGES) {
      const empty = Object.entries(TABLES[language]).filter(([, text]) => text === '')
      expect(empty, language).toEqual([])
    }
  })

  it('mark Spanish as a draft translation no person has reviewed, in the file and in the docs', () => {
    expect(LANGUAGE_STATUS.en).toBe('source')
    expect(LANGUAGE_STATUS.es).toBe('draft translation, not reviewed')
    expect(STATUS).toBe(LANGUAGE_STATUS.es)
    const file = readFileSync(resolve(__dirname, '../es.ts'), 'utf8')
    expect(file).toContain('Status: draft translation, not reviewed.')
    const docs = readFileSync(resolve(__dirname, '../../../../../docs/languages.md'), 'utf8')
    expect(docs).toMatch(/\| Spanish \| `es\.ts` \| draft translation, not reviewed \|/)
  })

  it('reads a language from a word, a capital or a region tag, and nothing that is no language tag', () => {
    expect(readLanguage('es')).toBe('es')
    expect(readLanguage('ES')).toBe('es')
    expect(readLanguage('es-MX')).toBe('es')
    // MSG-24: any BCP-47 tag is its primary language, Grid ships a file for it or not.
    expect(readLanguage('fr')).toBe('fr')
    expect(readLanguage('pt-BR')).toBe('pt')
    expect(readLanguage('zh-Hant-TW')).toBe('zh')
    expect(readLanguage('Deutsch')).toBeNull()
    expect(readLanguage('d')).toBeNull()
    expect(readLanguage(3)).toBeNull()
  })
})

describe('say (MSG-11)', () => {
  it('writes a figure with the language\'s decimal mark, and a name as the plan writes it', () => {
    const values = { room: name('Sala 0.5'), size: num('0.80') }
    expect(say('en', 'check.passage.door.width', { size: num('0.80') })).toBe('The door is 0.80 m wide')
    expect(say('es', 'check.passage.door.width', { size: num('0.80') })).toBe('La puerta tiene 0,80 m de ancho')
    expect(say('es', 'check.roomTooSmall', { room: values.room, minimum: num('6.5') })).toBe('"Sala 0.5" tiene menos de 6,5 m²')
    expect(say('es', 'check.roomTooSmall', { room: values.room, minimum: num('6.5') }, { decimal: 'point' })).toBe('"Sala 0.5" tiene menos de 6.5 m²')
    expect(LANGUAGE_DECIMAL.es).toBe('comma')
  })

  it('says a sentence made of parts in one language throughout', () => {
    const rooms = joined([name('A'), name('B')], 'join.and')
    expect(say('en', 'check.outOfLine.stair', { upper: rooms, upperFloors: name('1'), lower: name('C'), lowerFloors: name('0') })).toBe(
      'The stair "A" and "B" on "1" does not lie over "C" on "0", so it does not join the two floors'
    )
    expect(say('es', 'line.part.figureUsed.one', { what: said('line.part.atLeast', { what: said('line.part.area', { area: num('6.5') }) }), bases: 'X', statuses: 'ai-found' })).toBe(
      'el valor que se usa aquí, al menos 6,5 m² (X, estado ai-found)'
    )
  })

  it('sets the names apart for the notes, unquoted', () => {
    expect(sayParts('es', 'check.noExit', { floor: name('Planta baja') })).toEqual([{ text: 'Planta baja', name: true }, { text: ' no tiene ninguna puerta al exterior' }])
  })

  it('keeps the values as data: figures as numbers, names as written', () => {
    expect(valuesData({ size: num('0.80'), room: name('Cocina'), count: 2, part: said('thing.plan') })).toEqual({ size: 0.8, room: 'Cocina', count: 2 })
  })
})

describe('room uses, one list with a label per language (MSG-11)', () => {
  it('labels every use in every language, each label once', () => {
    for (const [language, labels] of Object.entries(USE_LABELS)) {
      expect(Object.keys(labels).sort(), language).toEqual([...ROOM_USES].sort())
      const folded = Object.values(labels).map(foldLabel)
      expect(new Set(folded).size, language).toBe(folded.length)
    }
  })

  it('never gives two uses one label across the languages', () => {
    for (const use of ROOM_USES) {
      for (const [language, labels] of Object.entries(USE_LABELS)) expect(roomUseOfLabel(labels[use]), `${language} ${use}`).toBe(use)
    }
  })

  it('reads "dormitorio" as bedroom, whatever its capitals and accents, and keeps the room\'s name as written', () => {
    expect(readUse('dormitorio')).toBe('bedroom')
    expect(readUse('Dormitorio')).toBe('bedroom')
    expect(readUse('salón')).toBe('living')
    expect(readUse('Salon')).toBe('living')
    expect(readUse('sala de reuniones')).toBe('meeting')
    expect(readUse('cocinita')).toBe('cocinita')
    const plan = FloorPlanSchema.parse({
      version: '1',
      walls: [],
      openings: [],
      rooms: [{ id: 'r1', name: 'dormitorio de Ana', use: 'Dormitorio', boundary: [] }]
    })
    expect(plan.rooms[0]!.use).toBe('bedroom')
    expect(plan.rooms[0]!.name).toBe('dormitorio de Ana')
  })
})

describe('the language in a plan\'s display (MSG-11)', () => {
  it('is optional, and with Spanish writes a decimal comma unless the display chooses a mark', () => {
    const base = { version: '1', walls: [], openings: [], rooms: [] }
    expect(FloorPlanSchema.parse(base).display).toBeUndefined()
    const spanish = FloorPlanSchema.parse({ ...base, display: { language: 'es' } }).display!
    expect(spanish).toEqual({ language: 'es' })
    expect(statedDisplay(spanish)).toMatchObject({ length: 'm', decimal: 'comma', language: 'es' })
    expect(statedDisplay({ language: 'es', decimal: 'point' })).toMatchObject({ decimal: 'point' })
    expect(statedDisplay({ length: 'mm' })).toMatchObject({ length: 'mm', decimal: 'point' })
    // MSG-24: any language is read; a word that is no language tag is not.
    expect(FloorPlanSchema.parse({ ...base, display: { language: 'fr' } }).display).toEqual({ language: 'fr' })
    expect(FloorPlanSchema.parse({ ...base, display: { language: 'Français' } }).display).toBeUndefined()
  })
})

describe('the draft Simplified Chinese file (MSG-43)', () => {
  it('is a partial table: its keys are English keys, with the same placeholders, none empty', () => {
    const keys = Object.keys(zh) as (keyof typeof en)[]
    expect(keys.length).toBeGreaterThan(30)
    expect(keys.length).toBeLessThan(Object.keys(en).length)
    for (const key of keys) {
      expect(en[key], key).toBeDefined()
      expect(zh[key], key).not.toBe('')
      expect(placeholders(zh[key]!).sort(), key).toEqual(placeholders(en[key]).sort())
    }
  })

  it('is marked a draft no person has reviewed, in the file and in the docs', () => {
    expect(DRAFT_LANGUAGES).toContain('zh')
    expect(DRAFT_STATUS.zh).toBe('draft translation, not reviewed')
    expect(ZH_STATUS).toBe(DRAFT_STATUS.zh)
    expect(LANGUAGES).not.toContain('zh')
    expect(FILE_LANGUAGES).toContain('zh')
    expect(readFileSync(resolve(__dirname, '../zh.ts'), 'utf8')).toContain('Status: draft translation, not reviewed.')
    expect(readFileSync(resolve(__dirname, '../../../../../docs/languages.md'), 'utf8')).toMatch(/\| Simplified Chinese \| `zh\.ts` \| draft translation, not reviewed, in part \|/)
  })

  it('says its own words in Chinese and any other key in English, without changing English', () => {
    registerMessages('zh', zh)
    expect(say('zh', 'sheet.block.scale')).toBe('比例')
    expect(say('zh', 'drawing.faults.some', { count: 2 })).toBe('本层需要查看之处（2 处），编号与检查一致：')
    expect(say('zh', 'check.noExit', { floor: name('F1') })).toBe(say('en', 'check.noExit', { floor: name('F1') }))
    expect(say('en', 'sheet.block.scale')).toBe('Scale')
  })

  it('names the languages Grid has words for', () => {
    expect(languagesGridHas()).toBe('en, es, zh (a draft, in part), de (a draft, in part), fr (a draft, in part), ja (a draft, in part)')
  })
})

describe('the French file, a draft (MSG-41)', () => {
  it('is marked a draft no person has reviewed, in the file, in the status table and in the docs', () => {
    expect(DRAFT_STATUS.fr).toBe('draft translation, not reviewed')
    expect(FR_STATUS).toBe(DRAFT_STATUS.fr)
    expect(readFileSync(resolve(__dirname, '../fr.ts'), 'utf8')).toMatch(/Status: draft translation, not reviewed/)
    expect(readFileSync(resolve(__dirname, '../../../../../docs/languages.md'), 'utf8')).toMatch(/fr\.ts.*draft translation, not reviewed/)
    expect(LANGUAGE_DECIMAL.fr).toBe('comma')
  })

  it('says the label, the joining words and the sheet in French, and the rest in English', () => {
    expect(say('fr', 'label')).toBe('Orientation générale, pas vos règles locales')
    expect(say('fr', 'sheet.roomSchedule')).toBe('Tableau des pièces')
    expect(say('fr', 'sheet.total.rooms.metric', { count: 3, area: num('12.5') })).toBe('3 pièces, 12,5 m²')
    expect(say('fr', 'sheet.access.title')).toBe('Accès')
    expect(say('fr', 'thing.room', { id: name('Cuisine') })).toBe('La pièce "Cuisine"')
    expect(say('fr', 'sheet.months').split(' ')).toHaveLength(12)
  })

  it('lists exactly the keys it still says in English, and no translated one', () => {
    expect(UNTRANSLATED.length).toBeGreaterThan(0)
    expect(UNTRANSLATED.length).toBeLessThan(Object.keys(en).length)
    for (const key of UNTRANSLATED) {
      expect(fr[key as keyof typeof en], key).toBeUndefined()
      expect(say('fr', key as keyof typeof en), key).toBe(en[key as keyof typeof en])
    }
    expect(UNTRANSLATED.length + Object.keys(fr).length).toBe(Object.keys(en).length)
  })

  it('is a draft language: not in the list of every key, in the list of files', () => {
    expect(DRAFT_LANGUAGES).toContain('fr')
    expect(LANGUAGES as readonly string[]).not.toContain('fr')
    expect(FILE_LANGUAGES as readonly string[]).toContain('fr')
    for (const [key, text] of Object.entries(fr)) {
      expect(Object.hasOwn(en, key), key).toBe(true)
      expect(placeholders(text).sort(), key).toEqual(placeholders(en[key as keyof typeof en]).sort())
    }
  })

  it('has a label for each use that reads back as that use', () => {
    expect(Object.keys(USE_LABELS.fr ?? {}).sort()).toEqual([...ROOM_USES].sort())
    expect(readUse('Chambre')).toBe('bedroom')
    expect(readUse('salle de bains')).toBe('bathroom')
    expect(labelOfUse('fr', 'kitchen')).toBe('cuisine')
    expect(groundFloorName('fr')).toBe('Rez-de-chaussée')
  })
})
