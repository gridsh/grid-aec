/**
 * QAR-22: the checks `grid ci` runs, in the order its answer gives their findings. Each is one
 * module of this folder; a new check is one more line here.
 */
import type { CiCheck } from '../context'
import { areasCheck } from './areas'
import { briefRoomsCheck } from './briefRooms'
import { closedCheck } from './closed'
import { itemsCheck } from './items'
import { openingsFitCheck } from './openingsFit'
import { schedulesCheck } from './schedules'
import { sheetListCheck } from './sheetList'
import { takeoffCheck } from './takeoff'

export const CI_CHECKS: readonly CiCheck[] = [
  closedCheck,
  areasCheck,
  schedulesCheck,
  takeoffCheck,
  openingsFitCheck,
  itemsCheck,
  briefRoomsCheck,
  sheetListCheck,
]
