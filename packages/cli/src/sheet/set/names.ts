/**
 * SHT-66: the names of the construction set's families, in the set's order: the names a firm's
 * sheet list may give. Kept apart from the registry (`families.ts`) so that reading a firm's file
 * loads nothing of the drawing. SHT-75: kept with the sheet file's schema, which takes them too.
 */
export { SET_FAMILY_NAMES, type SetFamilyName } from '@ongrid/floorplan/types/sheet'
