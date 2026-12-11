/**
 * SHT-96: headroom under the roof's edge. A door to the outside whose walk out passes under the
 * roof's edge or soffit lower than its head, or than `walkHeadroom` over its threshold, fails
 * (`opening/eave-low`), naming the edge's height, the most overhang on that side that clears it
 * and the eaves height that would; a design finding, which a plan may keep by listing it in
 * `accepted` (C48). A head closer than `headClearance` under the roof's underside at a face of its
 * wall (`opening/head-at-roof`), and a window whose head stands above the roof's edge in front of
 * it (`opening/eave-over-window`), warn. The geometry is `eaveHeadroom`
 * (`geometry/eaveHeadroom.ts`), as `grid check` names them.
 */
import { eaveHeadroom, limit } from '@ongrid/floorplan/geometry'
import { name } from '@ongrid/floorplan/messages'
import { showLength } from '@ongrid/floorplan/types/units'
import type { CiCheck } from '../context'
import { finding, fixOf, spoken, words, type CiFinding } from '../finding'

export const eavesCheck: CiCheck = {
  name: words('ci.check.eaves'),
  run(context) {
    const found = eaveHeadroom(context.plan)
    const metres = (value: number): string => showLength(value, context.display)
    // A figure to stay under, cut down to the centimetre.
    const under = (value: number): number => Math.floor(Number((value * 100).toFixed(6))) / 100
    const out: CiFinding[] = []
    for (const door of found.low) {
      out.push(
        finding({
          code: 'opening/eave-low',
          severity: 'fail',
          where: [door.opening, door.room],
          about: context.opening(door.opening),
          found: words('ci.found.eaveLow', { edge: metres(door.edge), needed: metres(door.needed), head: metres(door.head), walk: metres(limit('walkHeadroom')), floor: spoken(context.floor(door.floor)) }),
          fits: door.overhang === null ? words('ci.fits.eaveLow.eaves', { eaves: metres(door.eaves) }) : words('ci.fits.eaveLow.both', { overhang: metres(door.overhang), eaves: metres(door.eaves) }),
          fix: fixOf('opening/eave-low'),
        }),
      )
    }
    for (const head of found.heads) {
      const clear = limit('headClearance')
      out.push(
        finding({
          code: 'opening/head-at-roof',
          severity: 'warn',
          where: [head.opening, head.wall],
          about: context.opening(head.opening),
          found: words('ci.found.headAtRoof', { head: metres(head.head), left: metres(head.left), wall: spoken(name(head.wall)), floor: spoken(context.floor(head.floor)) }),
          fits: words('ci.fits.headAtRoof', { most: metres(under(head.underside - clear)), limit: metres(clear) }),
          fix: fixOf('opening/head-at-roof'),
        }),
      )
    }
    for (const glazed of found.windows) {
      out.push(
        finding({
          code: 'opening/eave-over-window',
          severity: 'warn',
          where: [glazed.opening, glazed.wall],
          about: context.opening(glazed.opening),
          found: words('ci.found.eaveOverWindow', { head: metres(glazed.head), edge: metres(glazed.edge), floor: spoken(context.floor(glazed.floor)) }),
          fits: words('ci.fits.eaveOverWindow', { edge: metres(under(glazed.edge)) }),
          fix: fixOf('opening/eave-over-window'),
        }),
      )
    }
    return out
  },
}
