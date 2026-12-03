/**
 * MSG-51: the Japanese file is held to the rule the others are: no line Grid writes in Japanese
 * reads as a pass or an approval.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { en, loadLanguage, placeholders, say, type MessageKey } from '@ongrid/floorplan/messages'
import { approvalWords } from '../..'

beforeAll(() => loadLanguage('ja'))

describe('Japanese words that read as a pass or an approval (MSG-51)', () => {
  it('are found outside quoted names', () => {
    expect(approvalWords('この計画は基準に適合しています')).toEqual(['適合'])
    expect(approvalWords('審査に合格、承認済み')).toEqual(['合格', '承認'])
    expect(approvalWords('建築基準を満たす計画')).toEqual(['基準を満た'])
    expect(approvalWords('室 "承認室"：用途の記載なし')).toEqual([])
  })

  it('are in no Japanese line, except where the English line itself quotes such a word', () => {
    const found: string[] = []
    for (const key of Object.keys(en) as MessageKey[]) {
      if (approvalWords(en[key]).length > 0) continue
      const values = Object.fromEntries(placeholders(en[key]).map((holder) => [holder, ' ']))
      const words = approvalWords(say('ja', key, values))
      if (words.length > 0) found.push(`${key}: ${words.join(', ')}`)
    }
    expect(found).toEqual([])
  })
})
