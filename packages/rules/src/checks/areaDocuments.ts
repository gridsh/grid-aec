/**
 * The documents whose names an area table or a flat's figures carry (ARE-116, CMD-130).
 *
 * Each is named only: its text was not read, no figure or clause is taken from it, and no check
 * applies it. Grid's areas follow Grid's own measures (`docs/areas.md`).
 */

export type VerificationStatus = 'ai-found' | 'human-entered' | 'checked-once' | 'checked-twice' | 'disputed'

/** One check of a record against its source, by a person. Never an AI. */
export interface Verification {
  readonly by: string
  readonly on: string
}

/**
 * ARE-116: the names a place's area table gives its rows, as people there write them: the gross
 * floor area to the outside face, the construction area, the net room floor, and the net room
 * floor's usable, technical and circulation parts.
 */
export interface TableNames {
  readonly gross: string
  readonly construction: string
  readonly net: string
  readonly usable: string
  readonly technical: string
  readonly circulation: string
}

/**
 * ARE-116: a document people in a place measure a building's floor areas by, named so that an
 * answer can say whose names its area table uses. It is named only: its text was not read, no
 * figure or clause is taken from it, and no check applies it. Grid's table follows Grid's own
 * measures (`docs/areas.md`); the record says where the names come from and how far that is known.
 */
export interface MeasuringDocument {
  readonly document: string
  readonly edition: string
  readonly publisher: string
  /** Where people measure by it. */
  readonly jurisdiction: string
  /** The names its rows carry there. */
  readonly names: TableNames
  /** The document's text was not read: only its name, edition and the names of its areas. */
  readonly read: false
  /** The day it was named, as YYYY-MM-DD. */
  readonly namedOn: string
  readonly foundBy: string
  readonly verifiedBy: readonly Verification[]
  readonly status: VerificationStatus
  /** The day after which the record should be looked at again, as YYYY-MM-DD. */
  readonly reviewBy: string
}

const named = (document: string, edition: string, publisher: string, jurisdiction: string, names: TableNames): MeasuringDocument => ({
  document,
  edition,
  publisher,
  jurisdiction,
  names,
  read: false,
  namedOn: '2026-12-01',
  foundBy: 'AI research',
  verifiedBy: [],
  status: 'ai-found',
  reviewBy: '2027-12-01'
})

/** ARE-116: the document each place's area table takes its names from, by two-letter code. */
export const MEASURING_DOCUMENTS: Readonly<Record<'DE' | 'AT' | 'CH', MeasuringDocument>> = {
  DE: named('DIN 277', '2021-08', 'DIN', 'Germany', { gross: 'BGF', construction: 'KGF', net: 'NRF', usable: 'NUF', technical: 'TF', circulation: 'VF' }),
  AT: named('ÖNORM B 1800', '2013-08-01', 'Austrian Standards International', 'Austria', { gross: 'BGF', construction: 'KGF', net: 'NGF', usable: 'NF', technical: 'TF', circulation: 'VF' }),
  CH: named('SIA 416', '2003', 'SIA', 'Switzerland', { gross: 'GF', construction: 'KF', net: 'NGF', usable: 'NF', technical: 'FF', circulation: 'VF' })
}

/**
 * CMD-130: the names a place gives the figures quoted for a flat: the floor inside it, its walls,
 * its balconies, its unit floor area (the three together), its share of the common parts, the
 * coefficient that share is set by, and its building area (the unit floor area with the share).
 */
export interface HomeAreaNames {
  readonly inner: string
  readonly walls: string
  readonly balcony: string
  readonly unit: string
  readonly shared: string
  readonly coefficient: string
  readonly building: string
}

/**
 * CMD-130: a document people in a place quote a flat's areas by, named so that an answer can say
 * whose names its figures carry. Named only, as `MeasuringDocument` is: its text was not read, no
 * figure or clause is taken from it, and no check applies it. The figures follow Grid's own
 * measures (`docs/areas.md`).
 */
export interface HomeAreaDocument {
  readonly document: string
  readonly edition: string
  readonly publisher: string
  readonly jurisdiction: string
  readonly names: HomeAreaNames
  readonly read: false
  readonly namedOn: string
  readonly foundBy: string
  readonly verifiedBy: readonly Verification[]
  readonly status: VerificationStatus
  readonly reviewBy: string
}

/** CMD-130: the document each place's flat figures take their names from, by two-letter code. */
export const HOME_AREA_DOCUMENTS: Readonly<Record<'CN', HomeAreaDocument>> = {
  CN: {
    document: 'GB/T 17986.1',
    edition: '2000',
    publisher: 'Standardization Administration of China',
    jurisdiction: 'China',
    names: { inner: '套内使用面积', walls: '套内墙体面积', balcony: '阳台建筑面积', unit: '套内建筑面积', shared: '分摊的共有建筑面积', coefficient: '分摊系数', building: '建筑面积' },
    read: false,
    namedOn: '2026-12-02',
    foundBy: 'AI research',
    verifiedBy: [],
    status: 'ai-found',
    reviewBy: '2027-12-02'
  }
}
