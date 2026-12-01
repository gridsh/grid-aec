/**
 * LVL-46: what a stair, or a room used as a lift, says it serves: the floors and places it
 * reaches, by name, even when the plan does not draw them (a bed lift down to the theatres, a
 * stair to a plant deck not yet modelled). A name is a floor's id or name, or any place's name.
 * Grid checks nothing against it; it is read back by `describe` and by a route to the place.
 */
import { z } from 'zod'
import { textProblem } from './planText'
import { english, said } from '../messages/say'

/** The most names one stair or lift may serve. */
export const SERVES_MAX = 20

const ServedName = z.string().superRefine((value, ctx) => {
  const problem = textProblem(value, 'name')
  if (problem !== null) ctx.addIssue({ code: z.ZodIssueCode.custom, message: problem })
  else if (value.trim().length === 0) ctx.addIssue({ code: z.ZodIssueCode.custom, message: english(said('read.serves.blank')) })
})

export const ServesSchema = z.array(ServedName).min(1).max(SERVES_MAX)
