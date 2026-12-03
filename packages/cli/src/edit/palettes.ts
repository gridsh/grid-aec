/**
 * VEW-139 (C38): the plan's own colours for a field (`grid_set_colours`). One palette a field: the
 * colours given replace the palette the field had, and `remove` takes it out. The field is named
 * as `grid_fields` names it and kept in that name, so a picture coloured by it finds it in any
 * letter case. Colours arrive as hex codes, read by the tool as `grid_view`'s `colours` reads them.
 * Pure: a survey in, a patch out.
 */
import { factKey, PALETTES_MOST, type FloorPlan } from '@ongrid/floorplan/types/floorplan'
import { askPlan, fieldName, fieldOf, QueryRefused } from '../quantities/query'
import type { Survey } from '../quantities/survey'
import { emptyPatch, type Patch } from './edits'
import { EditRefused } from './refused'

export type Palette = NonNullable<FloorPlan['palettes']>[number]

/** The palette the plan keeps for a field, by its name in any letter case, or null. */
export function paletteOf(plan: FloorPlan, field: string): Palette | null {
  return plan.palettes?.find((p) => factKey(p.field) === factKey(field)) ?? null
}

/** The field's palette set to `colours` (value to hex), or taken out when `colours` is null. */
export function setPalette(survey: Survey, asked: string, colours: ReadonlyMap<string, string> | null): Patch {
  const plan = survey.plan
  let name: string
  try {
    name = fieldName(fieldOf(askPlan(survey), asked, 'field'))
  } catch (error) {
    // A palette kept for a field no part carries any more can still be taken out by its name.
    const kept = paletteOf(plan, asked)
    if (!(error instanceof QueryRefused) || colours !== null || kept === null) throw error instanceof QueryRefused ? new EditRefused(error.message) : error
    name = kept.field
  }
  const others = (plan.palettes ?? []).filter((p) => factKey(p.field) !== factKey(name))
  const had = others.length !== (plan.palettes ?? []).length
  if (colours === null) {
    if (!had) throw new EditRefused(`The plan keeps no colours for ${JSON.stringify(name)}: there is nothing to take out.`)
    return { ...emptyPatch([`Took out the plan's colours for ${JSON.stringify(name)}: pictures coloured by it use Grid's own colours again.`]), plan: { palettes: others.length === 0 ? null : others } }
  }
  if (!had && others.length >= PALETTES_MOST) throw new EditRefused(`The plan keeps colours for ${PALETTES_MOST} fields, the most it keeps: take one out first.`)
  const palette: Palette = { field: name, colours: Object.fromEntries(colours) }
  const listed = [...colours].map(([value, colour]) => `${JSON.stringify(value)} ${colour}`).join(', ')
  return {
    ...emptyPatch([`The plan keeps these colours for ${JSON.stringify(name)}${had ? ' in place of its earlier ones' : ''}: ${listed}. Every plan picture coloured by it uses them, unless the call gives colours of its own.`]),
    plan: { palettes: [...others, palette] },
  }
}
