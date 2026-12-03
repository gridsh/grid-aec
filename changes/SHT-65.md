# 2026-12-03: a plan states its own build-ups, layer by layer (SHT-65)

## For people

- A plan can now say what its walls, slabs and roofs are made of: named build-ups, each its
  layers in order with a material and a thickness. A wall names one (or takes its wall type's),
  and a floor names its slab's and its roof's. Sections draw those parts with their own layers
  instead of Grid's typical take, the take-off lists each build-up's area and every layer's
  volume, and the check says when a wall or a slab is not as thick as its build-up (SHT-65).

## For agents

- New in the plan file (C35): `buildUps` (each `id`, `name`, `layers` of `material`,
  `thickness` and optional `kind`: `solid`, `cavity`, `insulation`, `screed`, `covering` or
  `membrane`), `buildUp` on a wall and on a wall type, `slabBuildUp` and `roofBuildUp` on a
  floor. Nothing is filled in from a build-up: a part keeps its own thickness.
- `grid_view kind=section`: `section.buildUp.parts[]` gains `buildUp` on a part layered from a
  stated build-up and `material` on each of its layers; the typical build-up note lists only the
  parts that name none, by id.
- `grid_takeoff`: data `buildUps` (each `buildUp`, `name`, `total`, `walls`, `slabFloors`,
  `roofFloors`, `area`, and `layers` with `material`, `kind`, `thickness` and `volume`), its
  lines under "Build-ups the plan states:", its rule, and `build-up` and `layer` rows in the CSV.
  Left out on a plan with no build-ups, and when `rooms` is asked for.
- Three new codes, each a warning: `plan/build-up-unknown`, `plan/build-up-duplicate-id` and
  `plan/build-up-thickness`. New tolerance entry: `buildUpAgree`.

## Codes

| `plan/build-up-unknown` | {label} names a build-up the plan's build-ups do not hold | a build-up in the plan's build-ups, by id |
| `plan/build-up-duplicate-id` | {label} lists a build-up more than once | an id of its own on every build-up |
| `plan/build-up-thickness` | {label} is not as thick as its build-up | the part as thick as its build-up's layers added up |
