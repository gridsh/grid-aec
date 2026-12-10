//! A check of a view's lines that shares nothing with how the crate works them out.
//!
//! It works in doubles, by casting rays. Every edge of every face, every line where a section's
//! plane goes through a face, and every line where a face of one part passes through a face of
//! another is walked in short steps; at each step it asks whether the point is seen (no face
//! strictly in front of it covers it, on the way to the eye, and no part the section cuts through
//! lies round it where the ray meets the section's plane) and whether a line belongs there (it
//! lies inside no other part's solid, and the faces that meet at it differ in direction, part or
//! material, or only one face is there). Then:
//!
//! - missed: a point that is seen and where a line belongs, with no line of the answer drawn
//!   through it;
//! - wrong: a line of the answer drawn where no seen edge with a line lies;
//! - doubled: two lines of the answer drawn over each other.
//!
//! A part is a solid when its faces close: then a point is inside it when a ray from the point
//! passes through its faces an odd number of times. A face given twice in one part is one face.
//!
//! A point closer than [`MARGIN`] to the outline of a face that may hide it, or to a face's plane,
//! or to a solid's surface where that decides, is not judged: there the check cannot tell, in
//! doubles, which side it is on. In a view along an axis, a face whose given points lie exactly
//! in one plane is judged exactly instead. Nor are judged: a point on another part's face in its
//! plane where the faces' materials differ, a cut where two parts touch, and an edge along
//! another part's face in one plane whose outline runs near it but not along it (whether the two
//! overlap or meet edge to edge is too close to tell). Curves are not judged at all.
//!
//! The kind of a line is not judged: only whether one is drawn.

#![allow(dead_code)]

use grid_scene::{LineAsk, LineFace, LineScene, Lines};
use std::collections::BTreeMap;

type F3 = [f64; 3];

/// How near, in micrometres, a point may lie to a face's plane or outline and still be judged.
pub const MARGIN: f64 = 2.0;

/// How near, in millimetres on paper at 1:1, a line of the answer must pass to a point to draw it.
const REACH: f64 = 0.002;

/// The angle, in degrees, under which two faces meet too flatly for a line.
const CREASE_DEGREES: f64 = 15.0;

/// Directions a ray to tell a solid's inside may take: leaning on no axis.
const RAYS: [F3; 3] = [
    [0.5427, 0.3124, 0.7796],
    [-0.6141, 0.2213, 0.7576],
    [0.2869, -0.8312, 0.4762],
];

fn dot(a: F3, b: F3) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn cross(a: F3, b: F3) -> F3 {
    [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ]
}

fn sub(a: F3, b: F3) -> F3 {
    [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

fn add(a: F3, b: F3, k: f64) -> F3 {
    [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
}

fn unit(v: F3) -> F3 {
    let l = dot(v, v).sqrt();
    [v[0] / l, v[1] / l, v[2] / l]
}

fn wide(v: [f32; 3]) -> F3 {
    v.map(f64::from)
}

/// A face: its rings in micrometres, its unit normal and plane.
struct Poly {
    part: String,
    material: Option<String>,
    glass: bool,
    rings: Vec<Vec<F3>>,
    normal: F3,
    offset: f64,
    /// The axis its outline is looked at along, and its box on paper and in the building.
    drop: usize,
    paper: [f64; 4],
    lo: F3,
    hi: F3,
    /// Whether every point of the face, as given, lies exactly in one plane.
    exact: bool,
}

fn newell(ring: &[F3]) -> F3 {
    let mut n = [0.0; 3];
    for i in 0..ring.len() {
        let (a, b) = (ring[i], ring[(i + 1) % ring.len()]);
        n[0] += (a[1] - b[1]) * (a[2] + b[2]);
        n[1] += (a[2] - b[2]) * (a[0] + b[0]);
        n[2] += (a[0] - b[0]) * (a[1] + b[1]);
    }
    n
}

/// Whether the face's given points lie exactly in one plane: the plane of its outer ring's
/// Newell normal, in whole numbers.
fn planar(face: &LineFace) -> bool {
    let ring = &face.rings[0];
    let mut n = [0i128; 3];
    for i in 0..ring.len() {
        let (a, b) = (
            ring[i].map(i128::from),
            ring[(i + 1) % ring.len()].map(i128::from),
        );
        n[0] += (a[1] - b[1]) * (a[2] + b[2]);
        n[1] += (a[2] - b[2]) * (a[0] + b[0]);
        n[2] += (a[0] - b[0]) * (a[1] + b[1]);
    }
    let p0 = ring[0].map(i128::from);
    face.rings.iter().flatten().all(|p| {
        let p = p.map(i128::from);
        n[0] * (p[0] - p0[0]) + n[1] * (p[1] - p0[1]) + n[2] * (p[2] - p0[2]) == 0
    })
}

fn flat(p: F3, drop: usize) -> [f64; 2] {
    match drop {
        0 => [p[1], p[2]],
        1 => [p[2], p[0]],
        _ => [p[0], p[1]],
    }
}

fn distance_to_segment(p: [f64; 2], a: [f64; 2], b: [f64; 2]) -> f64 {
    let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
    let l = dx * dx + dy * dy;
    let t = if l == 0.0 {
        0.0
    } else {
        (((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l).clamp(0.0, 1.0)
    };
    let (x, y) = (a[0] + dx * t - p[0], a[1] + dy * t - p[1]);
    (x * x + y * y).sqrt()
}

fn distance_in_space(p: F3, a: F3, b: F3) -> f64 {
    let ab = sub(b, a);
    let l = dot(ab, ab);
    let t = if l == 0.0 {
        0.0
    } else {
        (dot(sub(p, a), ab) / l).clamp(0.0, 1.0)
    };
    let d = sub(add(a, ab, t), p);
    dot(d, d).sqrt()
}

/// Where a point in a face's plane lies against its outline.
#[derive(PartialEq, Eq, Debug, Clone, Copy)]
enum Where {
    Inside,
    Near,
    Outside,
}

impl Poly {
    fn new(face: &LineFace, rings: Vec<Vec<F3>>, normal: F3, offset: f64, frame: &Frame) -> Poly {
        let drop = (0..3)
            .max_by(|&i, &j| normal[i].abs().total_cmp(&normal[j].abs()))
            .unwrap();
        let mut paper = [f64::INFINITY, f64::INFINITY, -f64::INFINITY, -f64::INFINITY];
        let (mut lo, mut hi) = ([f64::INFINITY; 3], [-f64::INFINITY; 3]);
        for p in rings.iter().flatten() {
            let q = frame.paper(*p);
            paper = [
                paper[0].min(q[0]),
                paper[1].min(q[1]),
                paper[2].max(q[0]),
                paper[3].max(q[1]),
            ];
            for k in 0..3 {
                lo[k] = lo[k].min(p[k]);
                hi[k] = hi[k].max(p[k]);
            }
        }
        Poly {
            part: face.part.as_str().to_string(),
            material: face.material.as_ref().map(|m| m.to_string()),
            glass: face.kind == "glass",
            rings,
            normal,
            offset,
            drop,
            paper,
            lo,
            hi,
            exact: planar(face),
        }
    }

    /// The point, taken to lie in the face's plane, against its outline. Distances measured with
    /// the dropped axis are turned back into distances in the plane.
    fn locate(&self, p: F3) -> Where {
        self.locate_within(p, MARGIN)
    }

    fn locate_within(&self, p: F3, margin: f64) -> Where {
        let q = flat(p, self.drop);
        let scale = self.normal[self.drop].abs();
        let mut inside = false;
        let mut nearest = f64::INFINITY;
        for ring in &self.rings {
            for i in 0..ring.len() {
                let (a, b) = (
                    flat(ring[i], self.drop),
                    flat(ring[(i + 1) % ring.len()], self.drop),
                );
                nearest = nearest.min(distance_to_segment(q, a, b));
                if (a[1] > q[1]) != (b[1] > q[1]) {
                    let x = a[0] + (q[1] - a[1]) / (b[1] - a[1]) * (b[0] - a[0]);
                    if x > q[0] {
                        inside = !inside;
                    }
                }
            }
        }
        if nearest * scale < margin {
            Where::Near
        } else if inside {
            Where::Inside
        } else {
            Where::Outside
        }
    }

    /// Whether a side of the face that passes within [`MARGIN`] of p runs along the line a→b
    /// itself, not only near it.
    fn meets_along(&self, p: F3, a: F3, b: F3) -> bool {
        let run = sub(b, a);
        let length = dot(run, run).sqrt();
        self.sides().any(|(c, d)| {
            let side = sub(d, c);
            let skew = cross(side, run);
            let off = cross(sub(c, a), run);
            distance_in_space(p, c, d) < MARGIN
                && dot(skew, skew).sqrt() <= 1e-9 * length * dot(side, side).sqrt()
                && dot(off, off).sqrt() <= 1e-6 * length
        })
    }

    fn plane_distance(&self, p: F3) -> f64 {
        dot(self.normal, p) - self.offset
    }

    /// How far the point lies from the face, in space.
    fn distance(&self, p: F3) -> f64 {
        let d = self.plane_distance(p);
        if self.locate_within(add(p, self.normal, -d), 0.0) == Where::Inside {
            return d.abs();
        }
        let mut nearest = f64::INFINITY;
        for ring in &self.rings {
            for i in 0..ring.len() {
                nearest = nearest.min(distance_in_space(p, ring[i], ring[(i + 1) % ring.len()]));
            }
        }
        nearest
    }

    fn sides(&self) -> impl Iterator<Item = (F3, F3)> + '_ {
        self.rings
            .iter()
            .flat_map(|ring| (0..ring.len()).map(move |i| (ring[i], ring[(i + 1) % ring.len()])))
    }
}

/// The view's frame on paper, as the line contract defines it.
pub struct Frame {
    right: F3,
    up: F3,
    toward: F3,
    /// Whether the view looks along an axis: then every number of a plane face is exact, and so
    /// is the check against it.
    axis: bool,
}

impl Frame {
    pub fn new(ask: &LineAsk) -> Frame {
        let toward = unit(wide(ask.camera.direction));
        let mut right = cross(toward, wide(ask.camera.up));
        if dot(right, right) == 0.0 {
            right = cross(toward, [0.0, 1.0, 0.0]);
        }
        let right = unit(right);
        Frame {
            right,
            up: cross(right, toward),
            toward,
            axis: toward.iter().filter(|v| **v == 0.0).count() == 2,
        }
    }

    /// How near a face's plane or outline a point may lie and still be judged against it: in a
    /// view along an axis, against a face whose points lie exactly in one plane, every number is
    /// exact.
    fn near(&self, poly: &Poly) -> f64 {
        if self.axis && poly.exact {
            1e-6
        } else {
            MARGIN
        }
    }

    /// Millimetres on paper at 1:1, from micrometres of the building.
    fn paper(&self, p: F3) -> [f64; 2] {
        [dot(p, self.right) / 1000.0, dot(p, self.up) / 1000.0]
    }

    /// Millimetres on paper at 1:1, from micrometres of the building.
    pub fn paper_of(&self, p: F3) -> [f64; 2] {
        self.paper(p)
    }
}

/// A box grid on paper, of the items' boxes.
struct Index {
    origin: [f64; 2],
    cell: f64,
    count: [usize; 2],
    cells: Vec<Vec<u32>>,
}

impl Index {
    fn new(boxes: &[[f64; 4]]) -> Index {
        let mut b = [f64::INFINITY, f64::INFINITY, -f64::INFINITY, -f64::INFINITY];
        for x in boxes {
            b = [
                b[0].min(x[0]),
                b[1].min(x[1]),
                b[2].max(x[2]),
                b[3].max(x[3]),
            ];
        }
        if boxes.is_empty() {
            b = [0.0, 0.0, 1.0, 1.0];
        }
        let area = ((b[2] - b[0]) * (b[3] - b[1])).max(1.0);
        let cell = (area / boxes.len().max(1) as f64).sqrt().max(1.0) * 2.0;
        let count = [
            ((b[2] - b[0]) / cell) as usize + 1,
            ((b[3] - b[1]) / cell) as usize + 1,
        ];
        let mut index = Index {
            origin: [b[0], b[1]],
            cell,
            count,
            cells: vec![Vec::new(); count[0] * count[1]],
        };
        for (i, x) in boxes.iter().enumerate() {
            let (x0, y0) = index.at(x[0] - 0.01, x[1] - 0.01);
            let (x1, y1) = index.at(x[2] + 0.01, x[3] + 0.01);
            for y in y0..=y1 {
                for x in x0..=x1 {
                    index.cells[y * count[0] + x].push(i as u32);
                }
            }
        }
        index
    }

    fn at(&self, x: f64, y: f64) -> (usize, usize) {
        let c = |v: f64, o: f64, n: usize| (((v - o) / self.cell).max(0.0) as usize).min(n - 1);
        (
            c(x, self.origin[0], self.count[0]),
            c(y, self.origin[1], self.count[1]),
        )
    }

    fn near(&self, p: [f64; 2]) -> &[u32] {
        let (x, y) = self.at(p[0], p[1]);
        &self.cells[y * self.count[0] + x]
    }
}

/// Where a point lies against a solid.
#[derive(PartialEq, Eq, Debug, Clone, Copy)]
enum Depth {
    Inside,
    /// Too near its surface to tell.
    Near,
    /// On its surface, exactly: in a view along an axis, on a face whose points lie in one plane.
    On,
    Outside,
}

/// A part whose faces close, before any section's plane cut it.
struct Solid {
    part: String,
    shells: Vec<Poly>,
    lo: F3,
    hi: F3,
}

impl Solid {
    /// Where p lies: strictly inside by more than `margin`, within `margin` of its surface, or
    /// outside. In a view along an axis (`axis`), a face whose points lie exactly in one plane is
    /// judged exactly: within a millionth of a micrometre of it is on it.
    fn at(&self, p: F3, margin: f64, axis: bool) -> Depth {
        if (0..3).any(|k| p[k] < self.lo[k] - margin || p[k] > self.hi[k] + margin) {
            return Depth::Outside;
        }
        let mut on = false;
        for s in &self.shells {
            let d = s.distance(p);
            if axis && s.exact {
                on |= d < 1e-6;
            } else if d < margin {
                return Depth::Near;
            }
        }
        if on {
            return Depth::On;
        }
        if (0..3).any(|k| p[k] <= self.lo[k] || p[k] >= self.hi[k]) {
            return Depth::Outside;
        }
        'rays: for ray in RAYS {
            let ray = unit(ray);
            let mut odd = false;
            for s in &self.shells {
                let along = dot(s.normal, ray);
                if along.abs() < 1e-9 {
                    continue;
                }
                let lambda = -s.plane_distance(p) / along;
                if lambda <= 0.0 {
                    continue;
                }
                match s.locate_within(add(p, ray, lambda), 1e-3) {
                    Where::Inside => odd = !odd,
                    Where::Near => continue 'rays,
                    Where::Outside => {}
                }
            }
            return if odd { Depth::Inside } else { Depth::Outside };
        }
        Depth::Near
    }
}

/// The parts whose faces close: every end of every face's side, on the line it lies on, is shared
/// by an even number of sides. Whole numbers, so exact.
fn solids(scene: &LineScene, frame: &Frame) -> Vec<Solid> {
    let mut parts: BTreeMap<&str, Vec<&LineFace>> = BTreeMap::new();
    for face in &scene.faces {
        if face.kind != "glass" {
            parts.entry(face.part.as_str()).or_default().push(face);
        }
    }
    let mut out = Vec::new();
    for (part, mut faces) in parts {
        // A face given twice is one face.
        faces.sort_by(|a, b| a.rings.cmp(&b.rings));
        faces.dedup_by(|a, b| a.rings == b.rings);
        let mut ends: BTreeMap<([i128; 3], [i128; 3], i128), usize> = BTreeMap::new();
        for face in &faces {
            for ring in &face.rings {
                for i in 0..ring.len() {
                    let (a, b) = (
                        ring[i].map(i128::from),
                        ring[(i + 1) % ring.len()].map(i128::from),
                    );
                    let mut d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
                    let g = d.iter().fold(0u128, |g, v| gcd(g, v.unsigned_abs())) as i128;
                    if g == 0 {
                        continue;
                    }
                    d = d.map(|v| v / g);
                    if d.iter().find(|v| **v != 0).is_some_and(|v| *v < 0) {
                        d = d.map(|v| -v);
                    }
                    let moment = [
                        a[1] * d[2] - a[2] * d[1],
                        a[2] * d[0] - a[0] * d[2],
                        a[0] * d[1] - a[1] * d[0],
                    ];
                    for p in [a, b] {
                        let at = d[0] * p[0] + d[1] * p[1] + d[2] * p[2];
                        *ends.entry((d, moment, at)).or_default() += 1;
                    }
                }
            }
        }
        if ends.values().any(|n| n % 2 == 1) {
            continue;
        }
        let shells: Vec<Poly> = faces
            .iter()
            .filter_map(|face| {
                let rings: Vec<Vec<F3>> = face
                    .rings
                    .iter()
                    .map(|r| r.iter().map(|p| p.map(|v| v as f64)).collect())
                    .collect();
                let n = newell(&rings[0]);
                (dot(n, n) > 0.0).then(|| {
                    let normal = unit(n);
                    let offset = dot(normal, rings[0][0]);
                    Poly::new(face, rings, normal, offset, frame)
                })
            })
            .collect();
        let (mut lo, mut hi) = ([f64::INFINITY; 3], [-f64::INFINITY; 3]);
        for s in &shells {
            for k in 0..3 {
                lo[k] = lo[k].min(s.lo[k]);
                hi[k] = hi[k].max(s.hi[k]);
            }
        }
        out.push(Solid {
            part: part.to_string(),
            shells,
            lo,
            hi,
        });
    }
    out
}

fn gcd(mut a: u128, mut b: u128) -> u128 {
    while b != 0 {
        (a, b) = (b, a % b);
    }
    a
}

/// A straight stretch of the building that may carry a line: a face's edge, a cut line, or where
/// a face of one part passes through a face of another.
struct Edge {
    a: F3,
    b: F3,
    cut: bool,
    part: String,
    /// The parts it lies on: its own, and for a crossing the other's too.
    parts: Vec<String>,
    /// The face it is an edge of, kept beyond the section's plane; none for a cut line through a
    /// face wholly in front of it, and for a crossing.
    face: Option<usize>,
    /// For a crossing, the two faces.
    crossing: Option<[usize; 2]>,
}

/// What the check found.
#[derive(Debug, Default)]
pub struct Found {
    /// Points judged.
    pub judged: usize,
    /// Points not judged, being too near a face's plane or outline.
    pub unsure: usize,
    /// Why points were not judged, and how many.
    pub why: BTreeMap<&'static str, usize>,
    pub missed: Vec<String>,
    pub wrong: Vec<String>,
    pub doubled: Vec<String>,
}

impl Found {
    pub fn clean(&self) -> bool {
        self.missed.is_empty() && self.wrong.is_empty() && self.doubled.is_empty()
    }
}

/// The section's plane: kept is where `dot(normal, p) >= offset`.
struct Cut {
    normal: F3,
    offset: f64,
}

fn clip(ring: &[F3], cut: &Cut) -> Vec<F3> {
    let mut out = Vec::new();
    for i in 0..ring.len() {
        let (a, b) = (ring[i], ring[(i + 1) % ring.len()]);
        let (da, db) = (
            dot(cut.normal, a) - cut.offset,
            dot(cut.normal, b) - cut.offset,
        );
        if da >= 0.0 {
            out.push(a);
        }
        if (da > 0.0 && db < 0.0) || (da < 0.0 && db > 0.0) {
            out.push(add(a, sub(b, a), da / (da - db)));
        }
    }
    out
}

/// Where the plane goes through the face: stretches along the line where the two planes meet. A
/// face the plane only touches, along an edge or at a corner, is not cut.
fn cut_lines(rings: &[Vec<F3>], normal: F3, cut: &Cut) -> Vec<(F3, F3)> {
    let along = cross(normal, cut.normal);
    let side = |p: &F3| dot(cut.normal, *p) - cut.offset;
    if dot(along, along) < 1e-18
        || !rings.iter().flatten().any(|p| side(p) > 1e-6)
        || !rings.iter().flatten().any(|p| side(p) < -1e-6)
    {
        return Vec::new();
    }
    let mut hits: Vec<(f64, F3)> = Vec::new();
    for ring in rings {
        for i in 0..ring.len() {
            let (a, b) = (ring[i], ring[(i + 1) % ring.len()]);
            let (da, db) = (
                dot(cut.normal, a) - cut.offset,
                dot(cut.normal, b) - cut.offset,
            );
            if (da >= 0.0) != (db >= 0.0) {
                let p = add(a, sub(b, a), da / (da - db));
                hits.push((dot(p, along), p));
            }
        }
    }
    hits.sort_by(|x, y| x.0.total_cmp(&y.0));
    hits.chunks(2)
        .filter(|w| w.len() == 2)
        .map(|w| (w[0].1, w[1].1))
        .collect()
}

/// The stretches, along the line where two faces' planes meet, where the first face lies: its
/// sides' crossings of the second's plane, in pairs, each with its place along `along`.
fn within(face: &Poly, other: &Poly, along: F3) -> Vec<((f64, F3), (f64, F3))> {
    let mut hits: Vec<(f64, F3)> = Vec::new();
    for (a, b) in face.sides() {
        let (da, db) = (other.plane_distance(a), other.plane_distance(b));
        if (da > 0.0) != (db > 0.0) && da != db {
            let p = add(a, sub(b, a), da / (da - db));
            hits.push((dot(p, along), p));
        }
    }
    hits.sort_by(|x, y| x.0.total_cmp(&y.0));
    hits.chunks(2)
        .filter(|w| w.len() == 2)
        .map(|w| (w[0], w[1]))
        .collect()
}

/// Where faces of two parts pass through each other: the stretches of the line their planes
/// share that lie inside both.
fn crossings(polys: &[Poly], edges: &mut Vec<Edge>) {
    let crease = CREASE_DEGREES.to_radians().cos();
    let straddles = |face: &Poly, other: &Poly| {
        let d = || {
            face.rings
                .iter()
                .flatten()
                .map(|&p| other.plane_distance(p))
        };
        d().any(|v| v > MARGIN) && d().any(|v| v < -MARGIN)
    };
    for i in 0..polys.len() {
        for j in i + 1..polys.len() {
            let (f, g) = (&polys[i], &polys[j]);
            if f.glass || g.glass || f.part == g.part {
                continue;
            }
            if (0..3).any(|k| f.lo[k] > g.hi[k] || g.lo[k] > f.hi[k]) {
                continue;
            }
            if dot(f.normal, g.normal).abs() >= crease || !straddles(f, g) || !straddles(g, f) {
                continue;
            }
            let along = unit(cross(f.normal, g.normal));
            let (in_f, in_g) = (within(f, g, along), within(g, f, along));
            for (a0, a1) in &in_f {
                for (b0, b1) in &in_g {
                    let start = if a0.0 >= b0.0 { a0 } else { b0 };
                    let end = if a1.0 <= b1.0 { a1 } else { b1 };
                    if end.0 - start.0 > 20.0 * MARGIN {
                        let part = if f.part <= g.part { &f.part } else { &g.part };
                        edges.push(Edge {
                            a: start.1,
                            b: end.1,
                            cut: false,
                            part: part.clone(),
                            parts: vec![f.part.clone(), g.part.clone()],
                            face: None,
                            crossing: Some([i, j]),
                        });
                    }
                }
            }
        }
    }
}

/// Checks the lines of one view of the scene, walking every edge in steps of `step` micrometres.
pub fn check(scene: &LineScene, ask: &LineAsk, lines: &Lines, step: f64) -> Found {
    let frame = Frame::new(ask);
    let cut = ask.cut.as_ref().map(|c| {
        let normal = unit(wide(c.toward));
        let point = wide(c.point).map(|m| (m * 1e6).round());
        Cut {
            normal,
            offset: dot(normal, point),
        }
    });
    let curve_parts: Vec<&str> = scene.curves.iter().map(|c| c.part.as_str()).collect();
    let solids = solids(scene, &frame);

    // The faces, cut by the section's plane, and the edges that may carry a line.
    let mut polys: Vec<Poly> = Vec::new();
    let mut edges: Vec<Edge> = Vec::new();
    let mut given = std::collections::BTreeSet::new();
    for face in &scene.faces {
        // A face given twice in one part is one face.
        if !given.insert((face.part.as_str(), &face.rings)) {
            continue;
        }
        let rings: Vec<Vec<F3>> = face
            .rings
            .iter()
            .map(|r| r.iter().map(|p| p.map(|v| v as f64)).collect())
            .collect();
        let n = newell(&rings[0]);
        if dot(n, n) == 0.0 {
            continue;
        }
        let normal = unit(n);
        let offset = dot(normal, rings[0][0]);
        let kept: Vec<Vec<F3>> = match &cut {
            None => rings.clone(),
            Some(cut) => rings
                .iter()
                .map(|r| clip(r, cut))
                .filter(|r| r.len() >= 3)
                .collect(),
        };
        let index = polys.len();
        let part = face.part.as_str().to_string();
        if let Some(cut) = &cut {
            for (a, b) in cut_lines(&rings, normal, cut) {
                edges.push(Edge {
                    a,
                    b,
                    cut: true,
                    part: part.clone(),
                    parts: vec![part.clone()],
                    face: (!kept.is_empty()).then_some(index),
                    crossing: None,
                });
            }
        }
        if kept.is_empty() {
            continue;
        }
        let cut_through = cut.as_ref().is_some_and(|c| {
            rings
                .iter()
                .flatten()
                .any(|p| dot(c.normal, *p) - c.offset < -0.5)
        });
        for ring in &kept {
            for i in 0..ring.len() {
                let (a, b) = (ring[i], ring[(i + 1) % ring.len()]);
                let on = |p: F3| {
                    cut.as_ref()
                        .is_some_and(|c| (dot(c.normal, p) - c.offset).abs() < 0.5)
                };
                // An edge the plane made is drawn as the cut line; one that only lies in the plane,
                // of a face it does not cut, is an edge like any other.
                if on(a) && on(b) && cut_through {
                    continue;
                }
                edges.push(Edge {
                    a,
                    b,
                    cut: false,
                    part: part.clone(),
                    parts: vec![part.clone()],
                    face: Some(index),
                    crossing: None,
                });
            }
        }
        polys.push(Poly::new(face, kept, normal, offset, &frame));
    }
    crossings(&polys, &mut edges);
    let faces = Index::new(&polys.iter().map(|p| p.paper).collect::<Vec<_>>());
    let world = World {
        frame: &frame,
        polys: &polys,
        faces: &faces,
        solids: &solids,
        cut: cut.as_ref(),
    };

    // The answer's seen straight lines, on paper.
    let drawn: Vec<([f64; 2], [f64; 2], usize)> = lines
        .lines
        .iter()
        .enumerate()
        .filter(|(_, l)| l.qi == 0 && l.arc.is_none() && !curve_parts.contains(&l.part.as_str()))
        .map(|(i, l)| (l.points[0], l.points[1], i))
        .collect();
    let boxes: Vec<[f64; 4]> = drawn
        .iter()
        .map(|(a, b, _)| {
            [
                a[0].min(b[0]),
                a[1].min(b[1]),
                a[0].max(b[0]),
                a[1].max(b[1]),
            ]
        })
        .collect();
    let drawn_index = Index::new(&boxes);

    let mut found = Found::default();
    let judge = |p: F3, edge: &Edge| -> Result<bool, &'static str> {
        if !world.seen(p)? {
            return Ok(false);
        }
        world.belongs(p, edge)
    };

    // Missed: every seen point of an edge where a line belongs has a line through it.
    for edge in &edges {
        let length = dot(sub(edge.b, edge.a), sub(edge.b, edge.a)).sqrt();
        let run = paper_run(&frame, edge);
        if run < 1e-6 {
            continue;
        }
        let count = (length / step) as usize;
        for k in 0..=count {
            let s = (k as f64 * step + step * 0.5).min(length - 10.0 * MARGIN);
            if s < 10.0 * MARGIN {
                continue;
            }
            let p = add(edge.a, sub(edge.b, edge.a), s / length);
            match judge(p, edge) {
                Err(why) => {
                    found.unsure += 1;
                    *found.why.entry(why).or_default() += 1;
                }
                Ok(false) => found.judged += 1,
                Ok(true) => {
                    found.judged += 1;
                    let q = frame.paper(p);
                    let through = drawn_index
                        .near(q)
                        .iter()
                        .any(|&i| passes(drawn[i as usize].0, drawn[i as usize].1, q));
                    if !through && found.missed.len() < 20 {
                        found.missed.push(format!(
                            "{} {} at {:?} on paper {:?}",
                            edge.part,
                            if edge.cut {
                                "cut"
                            } else if edge.crossing.is_some() {
                                "crossing"
                            } else {
                                "edge"
                            },
                            p,
                            q
                        ));
                    }
                }
            }
        }
    }

    // Wrong and doubled: every point of a drawn line lies on a seen edge where a line belongs,
    // and on no other drawn line.
    let edge_boxes: Vec<[f64; 4]> = edges
        .iter()
        .map(|e| {
            let (a, b) = (frame.paper(e.a), frame.paper(e.b));
            [
                a[0].min(b[0]),
                a[1].min(b[1]),
                a[0].max(b[0]),
                a[1].max(b[1]),
            ]
        })
        .collect();
    let edge_index = Index::new(&edge_boxes);
    let step_mm = step / 1000.0;
    for (n, &(a, b, line)) in drawn.iter().enumerate() {
        let length = ((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2)).sqrt();
        let count = (length / step_mm) as usize;
        for k in 0..=count {
            let s = (k as f64 * step_mm + step_mm * 0.5).min(length - 0.02);
            if s < 0.02 {
                continue;
            }
            let q = [
                a[0] + (b[0] - a[0]) * s / length,
                a[1] + (b[1] - a[1]) * s / length,
            ];
            let others = drawn_index.near(q).iter().any(|&j| {
                j as usize != n && parallel(drawn[j as usize], (a, b, line)) && {
                    let (c, d, _) = drawn[j as usize];
                    passes(c, d, q)
                }
            });
            if others && found.doubled.len() < 20 {
                let l = &lines.lines[line];
                found
                    .doubled
                    .push(format!("{} {:?} at {:?}", l.part.as_str(), l.kind, q));
            }
            let mut any = false;
            let mut sure = true;
            for &e in edge_index.near(q) {
                let edge = &edges[e as usize];
                let (pa, pb) = (frame.paper(edge.a), frame.paper(edge.b));
                if paper_run(&frame, edge) < 1e-6
                    || !passes(pa, pb, q)
                    || !parallel((pa, pb, 0), (a, b, 0))
                {
                    continue;
                }
                let run = [pb[0] - pa[0], pb[1] - pa[1]];
                let t = ((q[0] - pa[0]) * run[0] + (q[1] - pa[1]) * run[1])
                    / (run[0] * run[0] + run[1] * run[1]);
                let p = add(edge.a, sub(edge.b, edge.a), t);
                match judge(p, edge) {
                    Ok(true) => any = true,
                    Err(_) => sure = false,
                    Ok(false) => {}
                }
            }
            if !any && sure && found.wrong.len() < 20 {
                let l = &lines.lines[line];
                found
                    .wrong
                    .push(format!("{} {:?} at {:?}", l.part.as_str(), l.kind, q));
            }
        }
    }
    found
}

fn paper_run(frame: &Frame, edge: &Edge) -> f64 {
    let (a, b) = (frame.paper(edge.a), frame.paper(edge.b));
    ((b[0] - a[0]).powi(2) + (b[1] - a[1]).powi(2)).sqrt()
}

/// Whether a→b on paper passes within [`REACH`] of q, not past its ends.
fn passes(a: [f64; 2], b: [f64; 2], q: [f64; 2]) -> bool {
    distance_to_segment(q, a, b) < REACH
}

/// Whether two stretches on paper run the same way: to within what moving either's ends by
/// [`REACH`] can turn the shorter, as rounding a section's cut points to the micrometre can.
fn parallel(x: ([f64; 2], [f64; 2], usize), y: ([f64; 2], [f64; 2], usize)) -> bool {
    let u = [x.1[0] - x.0[0], x.1[1] - x.0[1]];
    let v = [y.1[0] - y.0[0], y.1[1] - y.0[1]];
    let c = u[0] * v[1] - u[1] * v[0];
    let (lu, lv) = (u[0].hypot(u[1]), v[0].hypot(v[1]));
    c.abs() <= lu * lv * (1e-6 + REACH / lu.min(lv))
}

/// What a point is judged against: the view, the faces kept, the solids, and the section's plane.
struct World<'a> {
    frame: &'a Frame,
    polys: &'a [Poly],
    faces: &'a Index,
    solids: &'a [Solid],
    cut: Option<&'a Cut>,
}

impl World<'_> {
    fn solid(&self, part: &str) -> Option<&Solid> {
        self.solids.iter().find(|s| s.part == part)
    }

    /// Whether the point is seen: no face strictly in front of it covers it, and no solid the
    /// section's plane goes through lies round where its ray meets the plane. None when a face's
    /// outline or plane, or a solid's surface, passes too near to tell.
    fn seen(&self, p: F3) -> Result<bool, &'static str> {
        let frame = self.frame;
        let q = frame.paper(p);
        let mut sure = true;
        for &f in self.faces.near(q) {
            let poly = &self.polys[f as usize];
            if poly.glass
                || q[0] < poly.paper[0] - 0.01
                || q[0] > poly.paper[2] + 0.01
                || q[1] < poly.paper[1] - 0.01
                || q[1] > poly.paper[3] + 0.01
            {
                continue;
            }
            let near = frame.near(poly);
            let along = dot(poly.normal, frame.toward);
            let gap = poly.plane_distance(p);
            if gap.abs() < near {
                // In its plane: a face never hides what lies in it.
                continue;
            }
            if along.abs() < 1e-9 {
                continue;
            }
            let s = gap / along;
            if s <= 0.0 {
                continue;
            }
            let hit = add(p, frame.toward, -s);
            match poly.locate_within(hit, near) {
                Where::Inside => return Ok(false),
                // Exactly on the face's outline: it does not hide what lies there.
                Where::Near if near < MARGIN => {}
                Where::Near => sure = false,
                Where::Outside => {}
            }
        }
        if let Some(cut) = self.cut {
            let gap = dot(cut.normal, p) - cut.offset;
            let along = dot(cut.normal, frame.toward);
            if gap > MARGIN && along.abs() > 1e-9 && gap / along > 0.0 {
                let on_plane = add(p, frame.toward, -gap / along);
                for solid in self.solids {
                    // On the surface of a cut solid, the point is on the outline of its cut: seen.
                    match solid.at(on_plane, MARGIN, frame.axis) {
                        Depth::Inside => return Ok(false),
                        Depth::Near => sure = false,
                        Depth::On | Depth::Outside => {}
                    }
                }
            }
        }
        if sure {
            Ok(true)
        } else {
            Err("near the outline of a face in front")
        }
    }

    /// Whether a line belongs at this point of the edge: it lies inside no other part's solid,
    /// and the faces that meet there make one.
    fn belongs(&self, p: F3, edge: &Edge) -> Result<bool, &'static str> {
        let mut near_solid = false;
        for solid in self.solids {
            if edge.parts.contains(&solid.part) {
                continue;
            }
            match solid.at(p, MARGIN, self.frame.axis) {
                Depth::Inside => return Ok(false),
                Depth::Near | Depth::On => near_solid = true,
                Depth::Outside => {}
            }
        }
        if let Some([f, g]) = edge.crossing {
            if near_solid {
                return Err("a crossing near a third part's solid");
            }
            let (f, g) = (&self.polys[f], &self.polys[g]);
            if f.locate(p) != Where::Inside || g.locate(p) != Where::Inside {
                return Err("a crossing near a face's outline");
            }
            return Ok(true);
        }
        self.faces_meeting(p, edge)
    }

    /// Whether a line belongs at this point of the edge, from the faces that meet there. None
    /// when another part's face lies there too, in the edge's plane, and the edge's faces give no
    /// answer.
    fn faces_meeting(&self, p: F3, edge: &Edge) -> Result<bool, &'static str> {
        let (polys, frame) = (self.polys, self.frame);
        let q = frame.paper(p);
        let run = unit(sub(edge.b, edge.a));
        // The faces with this point on their outline, and whether another lies on it.
        let mut meeting: Vec<(usize, F3)> = Vec::new();
        let mut covering: Vec<usize> = Vec::new();
        for &f in self.faces.near(q) {
            let poly = &polys[f as usize];
            if poly.plane_distance(p).abs() >= MARGIN {
                continue;
            }
            match poly.locate(p) {
                Where::Outside => {}
                Where::Inside => {
                    if poly.glass {
                    } else if poly.part != edge.part {
                        covering.push(f as usize);
                    } else {
                        return Err("inside another face of its own part");
                    }
                }
                Where::Near => {
                    // On its outline: along this edge, or only touching it at a corner.
                    let w = unit(cross(poly.normal, run));
                    let inward = [1.0, -1.0].into_iter().find_map(|sign| {
                        let probe = add(p, w, sign * 4.0 * MARGIN);
                        (poly.locate(probe) == Where::Inside).then_some([
                            w[0] * sign,
                            w[1] * sign,
                            w[2] * sign,
                        ])
                    });
                    match inward {
                        Some(w) => {
                            let back = add(p, w, -4.0 * MARGIN);
                            if poly.locate(back) == Where::Inside {
                                // Inside on both sides: the edge runs across the face.
                                if !poly.glass {
                                    return Err("across a face");
                                }
                            } else {
                                meeting.push((f as usize, w));
                            }
                        }
                        None => {
                            if Some(f as usize) == edge.face {
                                return Err("at a corner of its face");
                            }
                        }
                    }
                }
            }
        }
        // Every face here holds the point, so two of them lie in one plane when they are parallel.
        let flat = |a: &Poly, b: &Poly| {
            let c = cross(a.normal, b.normal);
            dot(c, c) < 1e-10
        };
        // Another part's face in the very plane of one of the edge's own, facing the same way,
        // whose outline passes near but not along the edge: whether the two overlap there, which
        // draws nothing, or meet edge to edge, which draws the border between them, is too close
        // to tell.
        let flush_near = meeting.iter().any(|(f, _)| {
            let other = &polys[*f];
            other.part != edge.part
                && !other.glass
                && other.plane_distance(p).abs() < 1e-6
                && !other.meets_along(p, edge.a, edge.b)
                && meeting.iter().any(|(g, _)| {
                    let own = &polys[*g];
                    own.part == edge.part && flat(own, other) && dot(own.normal, other.normal) > 0.0
                })
        });
        if flush_near {
            return Err("flush with another part's face, near its outline");
        }
        let all: Vec<&(usize, F3)> = meeting.iter().filter(|(f, _)| !polys[*f].glass).collect();
        // Two faces in one plane, facing each other, on the same side of the edge: pressed together,
        // inside the building.
        let pressed = |(f, w): &(usize, F3), (g, v): &(usize, F3)| {
            let (a, b) = (&polys[*f], &polys[*g]);
            flat(a, b) && dot(a.normal, b.normal) < 0.0 && dot(*w, *v) > 0.0
        };
        let mut opaque: Vec<&(usize, F3)> = all
            .iter()
            .copied()
            .filter(|x| !all.iter().any(|y| pressed(x, y)))
            .collect();
        if opaque.is_empty() && !all.is_empty() && covering.is_empty() {
            // Faces pressed together and nothing else: a sheet, seen either side.
            let first = &polys[all[0].0];
            return if edge.cut {
                Err("a cut where parts touch")
            } else {
                Ok(all.iter().all(|(f, _)| flat(&polys[*f], first)))
            };
        }
        if !covering.is_empty() {
            if opaque.is_empty() {
                return Err("glass on another part's face");
            }
            // On another part's face. The edge's faces that run on into that part's solid are
            // inside it: they are not there.
            opaque.retain(|(_, w)| {
                !covering.iter().any(|&g| {
                    self.solid(&polys[g].part).is_some_and(|s| {
                        s.at(add(p, *w, 4.0 * MARGIN), MARGIN * 0.5, frame.axis) == Depth::Inside
                    })
                })
            });
            if edge.cut {
                return Err("on another part's face, in its plane");
            }
            // Where the two parts cross, the surface turns.
            if !opaque.is_empty()
                && covering
                    .iter()
                    .all(|&g| opaque.iter().any(|(f, _)| !flat(&polys[*f], &polys[g])))
            {
                return Ok(true);
            }
            // Else it runs on flat: a line only where the material changes.
            let same = covering.iter().all(|&g| {
                opaque.iter().all(|(f, _)| {
                    let (a, b) = (&polys[*f], &polys[g]);
                    !flat(a, b) || dot(a.normal, b.normal) < 0.0 || a.material == b.material
                })
            });
            return if same {
                Ok(false)
            } else {
                Err("on another part's face, in its plane")
            };
        }
        if edge.cut {
            return Ok(true);
        }
        if opaque.is_empty() {
            return Ok(!meeting.is_empty());
        }
        if opaque.len() == 1 {
            return Ok(true);
        }
        let first = &polys[opaque[0].0];
        if opaque.iter().all(|(f, _)| flat(&polys[*f], first)) {
            return Ok(opaque.iter().any(|(f, _)| {
                polys[*f].part != first.part || polys[*f].material != first.material
            }));
        }
        // Seen from the eye, are the faces all on one side of the edge?
        let line = frame.paper(add([0.0; 3], run, 1000.0));
        let mut sides = Vec::new();
        for (f, w) in &opaque {
            let poly = &polys[*f];
            if dot(poly.normal, frame.toward).abs() < 1e-9 {
                return Ok(true);
            }
            let v = frame.paper(add([0.0; 3], *w, 1000.0));
            let side = line[0] * v[1] - line[1] * v[0];
            if side.abs() < 1e-9 {
                return Ok(true);
            }
            sides.push(side > 0.0);
        }
        if sides.iter().all(|&s| s == sides[0]) {
            return Ok(true);
        }
        let crease = CREASE_DEGREES.to_radians().cos();
        let mut sharp = false;
        for (i, (f, _)) in opaque.iter().enumerate() {
            for (g, _) in &opaque[i + 1..] {
                let c = dot(polys[*f].normal, polys[*g].normal).abs();
                if !flat(&polys[*f], &polys[*g]) && c < crease {
                    sharp = true;
                }
            }
        }
        Ok(sharp)
    }
}
