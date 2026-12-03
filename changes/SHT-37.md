# 2026-12-01: balconies in elevation, with their slab edge, a balustrade seen through and the door behind (SHT-37)

## For people

- Elevations draw balconies as balconies (SHT-37). Each balcony above the ground floor shows the edge of the slab it stands on; a glass railing round it (one that says `"guard": "glass"`) is drawn as a glass balustrade, with a handrail, a base and posts, through which the sliding door behind it is seen whole; a balcony with open edges shows its slab; and a recessed balcony shows its slab across its open front with its back wall and door behind. A solid wall round a balcony is still drawn solid.

## For agents

- `planFacade` (and every facade drawing, `grid draw --facade` and the sheet's elevations) adds a `slab` face under each edge of a balcony (`outdoor: balcony`) on a floor above the lowest that turns toward the side, from the floor's level down by its slab's thickness (stated, else the default), unless the floor's own stated band runs there already. A railing is a guard (SHT-60's `guards`, the one source of a railing): each facade guard of kind `glass` carries `balustrade`: `glass`, `base`, `rail` and `posts`, each a box across the facade within the guard's own (`facadeHandrailDepth`, `facadeBalustradeBase`, `facadeBalustradePanel` in the tolerances table); a rail or a solid guard carries none. A guard hides nothing behind it, so a door behind a balcony's railing stays in the facade's `openings`. No new code in the record.
