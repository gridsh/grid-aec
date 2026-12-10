//! The parts that are closed solids, and what lies strictly inside them.
//!
//! Grid's parts overlap where the building is drawn as solids that run into each other: a wall's
//! top inside the roof it carries, two walls of different floors overlapping at a corner, a beam
//! through a wall. Nothing inside another part's solid is seen, so a stretch of an edge, a cut
//! line or a crossing that lies strictly inside one is left out.
//!
//! A part is a closed solid when every stretch of every line its faces' sides lie on is covered by
//! an even number of sides: then its faces bound a solid whatever way they are turned, and a
//! point lies inside it when a ray from the point passes through its faces an odd number of
//! times (the even-odd rule in space). Every test is exact: the ray looks along a direction of
//! whole numbers, which face a point's ray passes through is the inside test on paper the faces
//! already use ([`Shape`]), and a ray that passes through a side or a corner of a face is not
//! counted but tried again along another direction. A point on a part's surface is not inside it.

use super::edges::{LineKey, Segment, line_of};
use super::exact::{Ratio, V, dot, sort_places};
use super::solid::{Along, Face, Place, Sample, Shape, between};
use std::cell::OnceCell;
use std::collections::BTreeMap;

/// A face of the scene as a side of its part's solid: before any section's plane cut it.
pub(super) struct Shell {
    pub(super) part: u32,
    pub(super) rings: Vec<Vec<V>>,
    pub(super) normal: [i128; 3],
    pub(super) level: i128,
}

/// The directions a point's ray may look along: whole numbers under 2^24, so every test stays
/// within the budget of a view's direction, and leaning on no axis a building favours.
const RAYS: [V; 3] = [
    [9_576_143, 3_313_087, 2_204_473],
    [-2_741_909, 8_892_251, 5_521_123],
    [4_127_033, -6_208_577, 7_349_237],
];

struct Side {
    rings: Vec<Vec<V>>,
    normal: [i128; 3],
    level: i128,
    lo: V,
    hi: V,
    /// Its outline seen square to its own plane, along the axis it leans on most.
    flat: (Shape, Along),
    /// Its outline seen along each ray, made when first asked for.
    rays: [OnceCell<Shape>; 3],
}

struct Body {
    part: u32,
    sides: Vec<Side>,
    lo: V,
    hi: V,
}

/// The boxes of a set of things, in a grid of cells in space, to find those near a box.
pub(super) struct Boxes {
    lo: V,
    cell: [i64; 3],
    count: [usize; 3],
    cells: BTreeMap<usize, Vec<u32>>,
}

impl Boxes {
    pub(super) fn new(boxes: &[[V; 2]]) -> Boxes {
        let mut lo = [i64::MAX; 3];
        let mut hi = [i64::MIN; 3];
        for [a, b] in boxes {
            for k in 0..3 {
                lo[k] = lo[k].min(a[k]);
                hi[k] = hi[k].max(b[k]);
            }
        }
        if boxes.is_empty() {
            (lo, hi) = ([0; 3], [1; 3]);
        }
        let extent = [0, 1, 2].map(|k| (hi[k] - lo[k]).max(1) as f64);
        let edge = libm::cbrt(extent[0] * extent[1] * extent[2] / boxes.len().max(1) as f64);
        let count = extent.map(|e| libm::ceil(e / edge.max(1.0)).clamp(1.0, 256.0) as usize);
        let cell = [0, 1, 2].map(|k| ((hi[k] - lo[k]) / count[k] as i64 + 1).max(1));
        let mut index = Boxes {
            lo,
            cell,
            count,
            cells: BTreeMap::new(),
        };
        for (i, b) in boxes.iter().enumerate() {
            index.each(*b, |c, cells| cells.entry(c).or_default().push(i as u32));
        }
        index
    }

    fn each(&mut self, [a, b]: [V; 2], mut f: impl FnMut(usize, &mut BTreeMap<usize, Vec<u32>>)) {
        let (from, to) = (self.at(a), self.at(b));
        for z in from[2]..=to[2] {
            for y in from[1]..=to[1] {
                for x in from[0]..=to[0] {
                    f((z * self.count[1] + y) * self.count[0] + x, &mut self.cells);
                }
            }
        }
    }

    fn at(&self, p: V) -> [usize; 3] {
        [0, 1, 2].map(|k| {
            let c = (i128::from(p[k]) - i128::from(self.lo[k])) / i128::from(self.cell[k]);
            c.clamp(0, self.count[k] as i128 - 1) as usize
        })
    }

    /// The things whose boxes may meet the box from a to b, each once, in order.
    pub(super) fn near(&self, [a, b]: [V; 2], out: &mut Vec<u32>) {
        out.clear();
        let (from, to) = (self.at(a), self.at(b));
        for z in from[2]..=to[2] {
            for y in from[1]..=to[1] {
                for x in from[0]..=to[0] {
                    if let Some(list) = self
                        .cells
                        .get(&((z * self.count[1] + y) * self.count[0] + x))
                    {
                        out.extend_from_slice(list);
                    }
                }
            }
        }
        out.sort_unstable();
        out.dedup();
    }
}

/// The box round some points.
pub(super) fn box_round<'a>(points: impl IntoIterator<Item = &'a V>) -> [V; 2] {
    let mut lo = [i64::MAX; 3];
    let mut hi = [i64::MIN; 3];
    for p in points {
        for k in 0..3 {
            lo[k] = lo[k].min(p[k]);
            hi[k] = hi[k].max(p[k]);
        }
    }
    [lo, hi]
}

/// Whether two boxes meet, edges included.
pub(super) fn boxes_meet(a: &[V; 2], b: &[V; 2]) -> bool {
    (0..3).all(|k| a[0][k] <= b[1][k] && b[0][k] <= a[1][k])
}

/// Whether the faces' sides cover every stretch of every line they lie on an even number of times.
fn closed(shells: &[&Shell]) -> bool {
    let mut ends: Vec<(LineKey, i128)> = Vec::new();
    for shell in shells {
        for ring in &shell.rings {
            for i in 0..ring.len() {
                let (a, b) = (ring[i], ring[(i + 1) % ring.len()]);
                if a == b {
                    continue;
                }
                let (line, _) = line_of(a, b);
                let d = line.0.map(i128::from);
                ends.push((line, dot(d, a)));
                ends.push((line, dot(d, b)));
            }
        }
    }
    // Along a line, how many sides cover a stretch changes by one at each end: the count is even
    // on every stretch when every end is shared by an even number of sides.
    ends.sort_unstable();
    ends.chunk_by(|x, y| x == y).all(|run| run.len() % 2 == 0)
}

/// The closed parts of a drawing.
pub(super) struct Bodies {
    bodies: Vec<Body>,
    by_part: BTreeMap<u32, usize>,
    index: Boxes,
    rays: [Along; 3],
}

impl Bodies {
    pub(super) fn new(shells: Vec<Shell>) -> Bodies {
        let mut parts: BTreeMap<u32, Vec<&Shell>> = BTreeMap::new();
        for shell in &shells {
            parts.entry(shell.part).or_default().push(shell);
        }
        let mut bodies = Vec::new();
        for (part, list) in parts {
            if !closed(&list) {
                continue;
            }
            let sides: Vec<Side> = list
                .into_iter()
                .map(|shell| {
                    let n = shell.normal;
                    let k = (0..3)
                        .max_by_key(|&k| (n[k].unsigned_abs(), 3 - k))
                        .unwrap_or(2);
                    let along = Along::axis(k);
                    let [lo, hi] = box_round(shell.rings.iter().flatten());
                    Side {
                        flat: (Shape::new(&shell.rings, &along), along),
                        rings: shell.rings.clone(),
                        normal: n,
                        level: shell.level,
                        lo,
                        hi,
                        rays: Default::default(),
                    }
                })
                .collect();
            let [lo, hi] = box_round(sides.iter().flat_map(|s| [&s.lo, &s.hi]));
            bodies.push(Body {
                part,
                sides,
                lo,
                hi,
            });
        }
        let index = Boxes::new(&bodies.iter().map(|b| [b.lo, b.hi]).collect::<Vec<_>>());
        let by_part = bodies
            .iter()
            .enumerate()
            .map(|(i, b)| (b.part, i))
            .collect();
        Bodies {
            bodies,
            by_part,
            index,
            rays: RAYS.map(Along::new),
        }
    }

    /// Whether the part is a closed solid.
    pub(super) fn closed(&self, part: u32) -> bool {
        self.by_part.contains_key(&part)
    }

    /// Whether p lies strictly inside the body: not on its surface, and inside by the even-odd
    /// rule along the first ray that meets no side or corner of a face. When every ray does, it
    /// is taken as not inside.
    fn inside(&self, body: &Body, p: &Sample) -> bool {
        if !p.within(body.lo, body.hi) {
            return false;
        }
        let mut signs = Vec::with_capacity(body.sides.len());
        for side in &body.sides {
            let s = p.side(&side.normal, side.level);
            if s == 0 && side.flat.0.locate_sample(&side.flat.1, p) != Place::Outside {
                return false;
            }
            signs.push(s);
        }
        self.parity(body, p, &signs, None)
            .is_some_and(|(odd, _)| odd)
    }

    /// Along the first ray that tells, whether p's ray passes through the body's faces an odd
    /// number of times, and the ray's sign against `across` (a normal) when given. Faces whose
    /// plane holds p are not counted: p is on them, or beside them in their plane.
    fn parity(
        &self,
        body: &Body,
        p: &Sample,
        signs: &[i32],
        across: Option<&[i128; 3]>,
    ) -> Option<(bool, i32)> {
        'rays: for (r, along) in self.rays.iter().enumerate() {
            let ray = along.d;
            let lean = across.map_or(1, |n| dot(*n, ray).signum() as i32);
            if lean == 0 {
                continue;
            }
            let mut odd = false;
            for (side, &s) in body.sides.iter().zip(signs) {
                let toward = dot(side.normal, ray);
                // The ray meets the face's plane ahead of p when p lies on the side the ray
                // leaves.
                if s == 0 || toward == 0 || (s > 0) == (toward > 0) {
                    continue;
                }
                let shape = side.rays[r].get_or_init(|| Shape::new(&side.rings, along));
                match shape.locate_sample(along, p) {
                    Place::Inside => odd = !odd,
                    Place::Boundary => continue 'rays,
                    Place::Outside => {}
                }
            }
            return Some((odd, lean));
        }
        None
    }

    /// For a point p on a face of the part, in the plane `normal · p = level`, which side of that
    /// plane the part's solid lies on: 1 the way the normal points, −1 the other, none when the
    /// part is not closed or no ray tells.
    pub(super) fn inner_side(
        &self,
        part: u32,
        p: &Sample,
        normal: &[i128; 3],
        level: i128,
    ) -> Option<i32> {
        let body = &self.bodies[*self.by_part.get(&part)?];
        debug_assert_eq!(p.side(normal, level), 0);
        let signs: Vec<i32> = body
            .sides
            .iter()
            .map(|side| p.side(&side.normal, side.level))
            .collect();
        let (odd, lean) = self.parity(body, p, &signs, Some(normal))?;
        Some(if odd { lean } else { -lean })
    }

    /// Whether p lies strictly inside any closed part near the box but those in `skip`.
    fn inside_any(&self, near: &[u32], skip: &[u32], p: &Sample) -> bool {
        near.iter().any(|&b| {
            let body = &self.bodies[b as usize];
            !skip.contains(&body.part) && self.inside(body, p)
        })
    }
}

/// Each segment with the stretches that lie strictly inside another part's solid left out: not
/// inside the part it is drawn for, nor those of the faces it lies on.
pub(super) fn bury(segments: Vec<Segment>, faces: &[Face], bodies: &Bodies) -> Vec<Segment> {
    if bodies.bodies.is_empty() {
        return segments;
    }
    let mut near = Vec::new();
    let mut out = Vec::with_capacity(segments.len());
    for segment in segments {
        let reach = box_round([&segment.a, &segment.b]);
        bodies.index.near(reach, &mut near);
        let mut skip: Vec<u32> = segment
            .owners
            .iter()
            .map(|&f| faces[f as usize].part)
            .collect();
        skip.push(segment.part);
        near.retain(|&b| {
            let body = &bodies.bodies[b as usize];
            !skip.contains(&body.part) && boxes_meet(&[body.lo, body.hi], &reach)
        });
        if near.is_empty() {
            out.push(segment);
            continue;
        }
        // Where the segment passes through the faces of those parts.
        let (a, b) = (segment.a, segment.b);
        let mut breaks = vec![segment.from, segment.to];
        for &i in &near {
            for side in &bodies.bodies[i as usize].sides {
                if !boxes_meet(&[side.lo, side.hi], &reach) {
                    continue;
                }
                let (va, vb) = (
                    dot(side.normal, a) - side.level,
                    dot(side.normal, b) - side.level,
                );
                if (va > 0 && vb < 0) || (va < 0 && vb > 0) {
                    let t = Ratio::new(va, va - vb);
                    if segment.from.less(&t) && t.less(&segment.to) {
                        breaks.push(t);
                    }
                }
            }
        }
        sort_places(&mut breaks);
        let mut kept: Vec<(Ratio, Ratio)> = Vec::new();
        for w in breaks.windows(2) {
            let (t0, t1) = (w[0], w[1]);
            if bodies.inside_any(&near, &skip, &between(a, b, &t0, &t1)) {
                continue;
            }
            match kept.last_mut() {
                Some(last) if last.1.equal(&t0) => last.1 = t1,
                _ => kept.push((t0, t1)),
            }
        }
        for (t0, t1) in kept {
            let mut piece = segment.clone();
            piece.from = t0;
            piece.to = t1;
            out.push(piece);
        }
    }
    out
}
