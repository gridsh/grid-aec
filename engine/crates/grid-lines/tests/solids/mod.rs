//! A second check of a view's lines, by the solids the parts make: it shares no rule with the
//! crate, nor with the edge-by-edge check in `oracle/`.
//!
//! A part is a solid when its faces close: every side of every face, cut at every corner of the
//! part that lies on it, is matched by another. A point is inside a solid by more than [`DEEP`]
//! when a ray from it passes through the solid's faces an odd number of times and no face lies
//! nearer than that. With those, in doubles and with a millimetre to spare everywhere, it finds:
//!
//! - inside: a seen line drawn where every edge, cut line or crossing that could carry it lies
//!   deep inside a solid of another part;
//! - behind: a seen line drawn where every such carrier is hidden by a solid, the way to the eye
//!   passing deep through one (a section's cut parts hide what lies behind the cut);
//! - missed crossings: where a face of one part passes through a face of another, away from both
//!   outlines, seen, and inside no third solid, with no seen line drawn along it.

#![allow(dead_code)]

use grid_scene::{LineAsk, LineScene, Lines};

type F3 = [f64; 3];

/// How deep, in micrometres, a point must lie inside a solid, and how far from every surface and
/// outline that decides, to be judged: a millimetre.
const DEEP: f64 = 1_000.0;

/// How near, in millimetres on paper at 1:1, a drawn line passes to a point to be drawn there.
const REACH: f64 = 0.002;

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

fn along(a: F3, d: F3, k: f64) -> F3 {
    [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k]
}

fn norm(v: F3) -> f64 {
    dot(v, v).sqrt()
}

fn unit(v: F3) -> F3 {
    let l = norm(v);
    [v[0] / l, v[1] / l, v[2] / l]
}

/// A flat face: its rings, unit normal and plane, in a frame of its own plane.
struct Face {
    part: String,
    glass: bool,
    rings: Vec<Vec<F3>>,
    n: F3,
    d: f64,
    u: F3,
    v: F3,
    lo: F3,
    hi: F3,
}

impl Face {
    fn new(part: &str, glass: bool, rings: Vec<Vec<F3>>) -> Option<Face> {
        // The normal of the outer ring's largest triangle fan.
        let o = rings[0][0];
        let mut n = [0.0; 3];
        for w in rings[0].windows(2) {
            let c = cross(sub(w[0], o), sub(w[1], o));
            n = along(n, c, 1.0);
        }
        if norm(n) == 0.0 {
            return None;
        }
        let n = unit(n);
        let u = unit(if n[0].abs() < 0.9 {
            cross(n, [1.0, 0.0, 0.0])
        } else {
            cross(n, [0.0, 1.0, 0.0])
        });
        let v = cross(n, u);
        let (mut lo, mut hi) = ([f64::INFINITY; 3], [-f64::INFINITY; 3]);
        for p in rings.iter().flatten() {
            for k in 0..3 {
                lo[k] = lo[k].min(p[k]);
                hi[k] = hi[k].max(p[k]);
            }
        }
        Some(Face {
            part: part.to_string(),
            glass,
            d: dot(n, o),
            rings,
            n,
            u,
            v,
            lo,
            hi,
        })
    }

    fn gap(&self, p: F3) -> f64 {
        dot(self.n, p) - self.d
    }

    /// For a point in the face's plane: its signed distance from the outline, positive inside.
    fn depth_in(&self, p: F3) -> f64 {
        let at = |q: F3| [dot(q, self.u), dot(q, self.v)];
        let q = at(p);
        let mut inside = false;
        let mut nearest = f64::INFINITY;
        for ring in &self.rings {
            for i in 0..ring.len() {
                let (a, b) = (at(ring[i]), at(ring[(i + 1) % ring.len()]));
                let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
                let l = dx * dx + dy * dy;
                let t = if l == 0.0 {
                    0.0
                } else {
                    (((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l).clamp(0.0, 1.0)
                };
                let (x, y) = (a[0] + dx * t - q[0], a[1] + dy * t - q[1]);
                nearest = nearest.min((x * x + y * y).sqrt());
                if (a[1] > q[1]) != (b[1] > q[1])
                    && q[0] < a[0] + (q[1] - a[1]) / (b[1] - a[1]) * dx
                {
                    inside = !inside;
                }
            }
        }
        if inside { nearest } else { -nearest }
    }

    /// How far a point lies from the face, in space.
    fn distance(&self, p: F3) -> f64 {
        let g = self.gap(p);
        let in_plane = along(p, self.n, -g);
        let e = self.depth_in(in_plane);
        if e >= 0.0 {
            g.abs()
        } else {
            (g * g + e * e).sqrt()
        }
    }
}

/// A part whose faces close.
struct Solid {
    part: String,
    faces: Vec<Face>,
    lo: F3,
    hi: F3,
}

/// Ray directions for the odd-or-even count, leaning on no axis.
const RAYS: [F3; 4] = [
    [0.3714, 0.5571, 0.7428],
    [0.8018, -0.2673, 0.5345],
    [-0.4364, 0.8729, 0.2182],
    [0.6, 0.64, -0.48],
];

impl Solid {
    /// Whether the point lies inside by more than [`DEEP`]: Some(true), Some(false) when outside
    /// or within [`DEEP`] of its surface the other way, none when too near the surface to tell.
    fn deep(&self, p: F3) -> Option<bool> {
        if (0..3).any(|k| p[k] < self.lo[k] - DEEP || p[k] > self.hi[k] + DEEP) {
            return Some(false);
        }
        let near = self.faces.iter().any(|f| f.distance(p) < DEEP);
        let mut inside = None;
        'rays: for ray in RAYS {
            let ray = unit(ray);
            let mut odd = false;
            for f in &self.faces {
                let t = dot(f.n, ray);
                if t.abs() < 1e-9 {
                    continue;
                }
                let s = -f.gap(p) / t;
                if s <= 0.0 {
                    continue;
                }
                let e = f.depth_in(along(p, ray, s));
                if e.abs() < 1e-3 {
                    continue 'rays;
                }
                if e > 0.0 {
                    odd = !odd;
                }
            }
            inside = Some(odd);
            break;
        }
        match (inside, near) {
            (Some(true), false) => Some(true),
            (Some(false), _) => Some(false),
            _ => None,
        }
    }

    /// Whether the way from p along `ray`, as far as `reach`, passes more than [`DEEP`] inside.
    fn blocks(&self, p: F3, ray: F3, reach: f64) -> bool {
        let mut stops = vec![0.0, reach];
        for f in &self.faces {
            let t = dot(f.n, ray);
            if t.abs() < 1e-12 {
                continue;
            }
            let s = -f.gap(p) / t;
            if s > 0.0 && s < reach && f.depth_in(along(p, ray, s)) > -1e-3 {
                stops.push(s);
            }
        }
        stops.sort_by(f64::total_cmp);
        stops.windows(2).any(|w| {
            w[1] - w[0] > 2.0 * DEEP && self.deep(along(p, ray, (w[0] + w[1]) / 2.0)) == Some(true)
        })
    }
}

/// Whether a part's faces close: each face side, cut at every corner of the part on it, is
/// matched by an even number of pieces.
fn closes(faces: &[&grid_scene::LineFace]) -> bool {
    type P = [i64; 3];
    let corners: Vec<P> = faces
        .iter()
        .flat_map(|f| f.rings.iter().flatten().copied())
        .collect();
    let mut pieces: Vec<(P, P)> = Vec::new();
    for face in faces {
        for ring in &face.rings {
            for i in 0..ring.len() {
                let (a, b) = (ring[i], ring[(i + 1) % ring.len()]);
                if a == b {
                    continue;
                }
                let d = [0, 1, 2].map(|k| i128::from(b[k] - a[k]));
                let mut on: Vec<(i128, P)> = corners
                    .iter()
                    .filter_map(|&c| {
                        let e = [0, 1, 2].map(|k| i128::from(c[k] - a[k]));
                        let x = [
                            d[1] * e[2] - d[2] * e[1],
                            d[2] * e[0] - d[0] * e[2],
                            d[0] * e[1] - d[1] * e[0],
                        ];
                        let t = d[0] * e[0] + d[1] * e[1] + d[2] * e[2];
                        let l = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
                        (x == [0; 3] && t >= 0 && t <= l).then_some((t, c))
                    })
                    .collect();
                on.sort();
                on.dedup();
                for w in on.windows(2) {
                    let (p, q) = (w[0].1, w[1].1);
                    pieces.push(if p < q { (p, q) } else { (q, p) });
                }
            }
        }
    }
    pieces.sort();
    pieces.chunk_by(|x, y| x == y).all(|run| run.len() % 2 == 0)
}

/// Something a line may be drawn along: a face's side, a cut line or a crossing, with the parts
/// it lies on.
struct Carrier {
    a: F3,
    b: F3,
    parts: Vec<String>,
}

/// The carriers' boxes on paper, in a grid, to find those near a point.
struct Grid {
    lo: [f64; 2],
    cell: f64,
    count: [usize; 2],
    cells: Vec<Vec<usize>>,
}

impl Grid {
    fn new(boxes: &[[f64; 4]]) -> Grid {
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
        let cell = (area / boxes.len().max(1) as f64).sqrt().max(0.1);
        let count = [
            ((b[2] - b[0]) / cell) as usize + 1,
            ((b[3] - b[1]) / cell) as usize + 1,
        ];
        let mut grid = Grid {
            lo: [b[0], b[1]],
            cell,
            count,
            cells: vec![Vec::new(); count[0] * count[1]],
        };
        for (i, x) in boxes.iter().enumerate() {
            let (c0, c1) = (
                grid.at([x[0] - REACH, x[1] - REACH]),
                grid.at([x[2] + REACH, x[3] + REACH]),
            );
            for y in c0[1]..=c1[1] {
                for x in c0[0]..=c1[0] {
                    grid.cells[y * count[0] + x].push(i);
                }
            }
        }
        grid
    }

    fn at(&self, q: [f64; 2]) -> [usize; 2] {
        [0, 1].map(|k| (((q[k] - self.lo[k]) / self.cell).max(0.0) as usize).min(self.count[k] - 1))
    }

    fn near(&self, q: [f64; 2]) -> &[usize] {
        let c = self.at(q);
        &self.cells[c[1] * self.count[0] + c[0]]
    }
}

/// What the check found.
#[derive(Debug, Default)]
pub struct Seen {
    pub judged: usize,
    pub inside: Vec<String>,
    pub behind: Vec<String>,
    pub crossings: Vec<String>,
}

impl Seen {
    pub fn clean(&self) -> bool {
        self.inside.is_empty() && self.behind.is_empty() && self.crossings.is_empty()
    }
}

/// The stretch of a→b on the kept side of the plane, if any.
fn kept(a: F3, b: F3, cut: Option<(F3, f64)>) -> Option<(F3, F3)> {
    let Some((n, d)) = cut else {
        return Some((a, b));
    };
    let (da, db) = (dot(n, a) - d, dot(n, b) - d);
    match (da >= 0.0, db >= 0.0) {
        (true, true) => Some((a, b)),
        (false, false) => None,
        (true, false) => Some((a, along(a, sub(b, a), da / (da - db)))),
        (false, true) => Some((along(a, sub(b, a), da / (da - db)), b)),
    }
}

/// Where two faces pass through each other: the stretches of their planes' common line inside
/// both, each at least [`DEEP`] from both outlines at its middle.
fn crossing(f: &Face, g: &Face) -> Vec<(F3, F3)> {
    let dir = cross(f.n, g.n);
    if norm(dir) < 0.26 {
        // Within fifteen degrees of one plane: no line there.
        return Vec::new();
    }
    let dir = unit(dir);
    // A point on both planes: the nearest to zero.
    let (n1, n2) = (f.n, g.n);
    let c = dot(n1, n2);
    let det = 1.0 - c * c;
    let k1 = (f.d - g.d * c) / det;
    let k2 = (g.d - f.d * c) / det;
    let o = along(along([0.0; 3], n1, k1), n2, k2);
    let span = |face: &Face, other: &Face| -> Vec<(f64, f64)> {
        let mut ts = Vec::new();
        for ring in &face.rings {
            for i in 0..ring.len() {
                let (a, b) = (ring[i], ring[(i + 1) % ring.len()]);
                let (da, db) = (other.gap(a), other.gap(b));
                if (da > 0.0) != (db > 0.0) && da != db {
                    ts.push(dot(sub(along(a, sub(b, a), da / (da - db)), o), dir));
                }
            }
        }
        ts.sort_by(f64::total_cmp);
        ts.chunks(2)
            .filter(|w| w.len() == 2)
            .map(|w| (w[0], w[1]))
            .collect()
    };
    let mut out = Vec::new();
    for (a0, a1) in span(f, g) {
        for (b0, b1) in span(g, f) {
            let (s, e) = (a0.max(b0), a1.min(b1));
            if e - s > 4.0 * DEEP {
                out.push((along(o, dir, s), along(o, dir, e)));
            }
        }
    }
    out
}

/// Checks the lines of one view against the solids, every `step` micrometres along each.
pub fn check(scene: &LineScene, ask: &LineAsk, lines: &Lines, step: f64) -> Seen {
    let toward = unit(ask.camera.direction.map(f64::from));
    let mut right = cross(toward, ask.camera.up.map(f64::from));
    if norm(right) == 0.0 {
        right = cross(toward, [0.0, 1.0, 0.0]);
    }
    let right = unit(right);
    let up = cross(right, toward);
    let paper = |p: F3| [dot(p, right) / 1000.0, dot(p, up) / 1000.0];
    // The section's plane through its point, given in metres and taken to the micrometre.
    let cut = ask.cut.as_ref().map(|c| {
        let n = unit(c.toward.map(f64::from));
        (n, dot(n, c.point.map(|m| (f64::from(m) * 1e6).round())))
    });
    let is_kept = |p: F3, by: f64| cut.is_none_or(|(n, d)| dot(n, p) - d >= by);

    let faces: Vec<Face> = scene
        .faces
        .iter()
        .filter_map(|f| {
            let rings = f
                .rings
                .iter()
                .map(|r| r.iter().map(|p| p.map(|v| v as f64)).collect())
                .collect();
            Face::new(f.part.as_str(), f.kind == "glass", rings)
        })
        .collect();
    let mut solids: Vec<Solid> = Vec::new();
    let mut parts: Vec<&str> = scene.faces.iter().map(|f| f.part.as_str()).collect();
    parts.sort_unstable();
    parts.dedup();
    for part in parts {
        let mut own: Vec<&grid_scene::LineFace> = scene
            .faces
            .iter()
            .filter(|f| f.part.as_str() == part && f.kind != "glass")
            .collect();
        own.sort_by(|a, b| a.rings.cmp(&b.rings));
        own.dedup_by(|a, b| a.rings == b.rings);
        if own.is_empty() || !closes(&own) {
            continue;
        }
        let faces: Vec<Face> = own
            .iter()
            .filter_map(|f| {
                let rings = f
                    .rings
                    .iter()
                    .map(|r| r.iter().map(|p| p.map(|v| v as f64)).collect())
                    .collect();
                Face::new(part, false, rings)
            })
            .collect();
        let (mut lo, mut hi) = ([f64::INFINITY; 3], [-f64::INFINITY; 3]);
        for f in &faces {
            for k in 0..3 {
                lo[k] = lo[k].min(f.lo[k]);
                hi[k] = hi[k].max(f.hi[k]);
            }
        }
        solids.push(Solid {
            part: part.to_string(),
            faces,
            lo,
            hi,
        });
    }

    // How far the way to the eye runs: to the section's plane, else past the building.
    let reach = |p: F3| match cut {
        Some((n, d)) => {
            let t = dot(n, toward);
            if t.abs() < 1e-9 {
                1e12
            } else {
                ((dot(n, p) - d) / t).max(0.0)
            }
        }
        None => 1e12,
    };
    let hidden_by_solid = |p: F3| {
        solids
            .iter()
            .any(|s| s.blocks(p, [-toward[0], -toward[1], -toward[2]], reach(p)))
    };
    let deep_in_other = |p: F3, parts: &[String]| {
        solids
            .iter()
            .any(|s| !parts.contains(&s.part) && s.deep(p) == Some(true))
    };

    // The carriers.
    let mut carriers: Vec<Carrier> = Vec::new();
    for f in &faces {
        for ring in &f.rings {
            for i in 0..ring.len() {
                if let Some((a, b)) = kept(ring[i], ring[(i + 1) % ring.len()], cut) {
                    carriers.push(Carrier {
                        a,
                        b,
                        parts: vec![f.part.clone()],
                    });
                }
            }
        }
        if let Some((n, d)) = cut {
            let dir = cross(f.n, n);
            if norm(dir) > 1e-9 {
                let mut ts: Vec<(f64, F3)> = Vec::new();
                for ring in &f.rings {
                    for i in 0..ring.len() {
                        let (a, b) = (ring[i], ring[(i + 1) % ring.len()]);
                        let (da, db) = (dot(n, a) - d, dot(n, b) - d);
                        if (da >= 0.0) != (db >= 0.0) {
                            let p = along(a, sub(b, a), da / (da - db));
                            ts.push((dot(p, dir), p));
                        }
                    }
                }
                ts.sort_by(|x, y| x.0.total_cmp(&y.0));
                for w in ts.chunks(2).filter(|w| w.len() == 2) {
                    carriers.push(Carrier {
                        a: w[0].1,
                        b: w[1].1,
                        parts: vec![f.part.clone()],
                    });
                }
            }
        }
    }
    let mut junctions: Vec<(F3, F3, usize, usize)> = Vec::new();
    for i in 0..faces.len() {
        for j in i + 1..faces.len() {
            let (f, g) = (&faces[i], &faces[j]);
            if f.part == g.part
                || f.glass
                || g.glass
                || (0..3).any(|k| f.lo[k] > g.hi[k] || g.lo[k] > f.hi[k])
            {
                continue;
            }
            for (a, b) in crossing(f, g) {
                if let Some((a, b)) = kept(a, b, cut) {
                    carriers.push(Carrier {
                        a,
                        b,
                        parts: vec![f.part.clone(), g.part.clone()],
                    });
                    junctions.push((a, b, i, j));
                }
            }
        }
    }

    let drawn: Vec<([f64; 2], [f64; 2], usize)> = lines
        .lines
        .iter()
        .enumerate()
        .filter(|(_, l)| l.qi == 0 && l.arc.is_none())
        .map(|(i, l)| (l.points[0], l.points[1], i))
        .collect();
    let near = |q: [f64; 2], a: [f64; 2], b: [f64; 2]| {
        let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
        let l = dx * dx + dy * dy;
        let t = if l == 0.0 {
            0.0
        } else {
            (((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l).clamp(0.0, 1.0)
        };
        let (x, y) = (a[0] + dx * t - q[0], a[1] + dy * t - q[1]);
        (x * x + y * y).sqrt() < REACH
    };
    let parallel = |a: [f64; 2], b: [f64; 2], c: [f64; 2], d: [f64; 2]| {
        let (u, v) = ([b[0] - a[0], b[1] - a[1]], [d[0] - c[0], d[1] - c[1]]);
        (u[0] * v[1] - u[1] * v[0]).abs() <= 1e-6 * (u[0].hypot(u[1]) * v[0].hypot(v[1])).max(1e-12)
    };

    let box_of = |a: [f64; 2], b: [f64; 2]| {
        [
            a[0].min(b[0]),
            a[1].min(b[1]),
            a[0].max(b[0]),
            a[1].max(b[1]),
        ]
    };
    let carried_by = Grid::new(
        &carriers
            .iter()
            .map(|c| box_of(paper(c.a), paper(c.b)))
            .collect::<Vec<_>>(),
    );
    let drawn_at = Grid::new(
        &drawn
            .iter()
            .map(|&(a, b, _)| box_of(a, b))
            .collect::<Vec<_>>(),
    );

    let mut seen = Seen::default();
    // Each drawn seen line, where it is carried only by what lies deep inside, or behind, a solid.
    let step_mm = step / 1000.0;
    for &(a, b, line) in &drawn {
        let length = (b[0] - a[0]).hypot(b[1] - a[1]);
        let count = (length / step_mm) as usize;
        for k in 0..=count {
            let s = (k as f64 * step_mm + step_mm * 0.5).min(length * 0.5);
            let q = [
                a[0] + (b[0] - a[0]) * s / length.max(1e-12),
                a[1] + (b[1] - a[1]) * s / length.max(1e-12),
            ];
            let mut carried = Vec::new();
            for &c in carried_by.near(q) {
                let c = &carriers[c];
                let (pa, pb) = (paper(c.a), paper(c.b));
                let run = (pb[0] - pa[0]).hypot(pb[1] - pa[1]);
                if run < 1e-6 || !near(q, pa, pb) || !parallel(pa, pb, a, b) {
                    continue;
                }
                let t = ((q[0] - pa[0]) * (pb[0] - pa[0]) + (q[1] - pa[1]) * (pb[1] - pa[1]))
                    / (run * run);
                carried.push((along(c.a, sub(c.b, c.a), t), &c.parts));
            }
            if carried.is_empty() {
                continue;
            }
            seen.judged += 1;
            let l = &lines.lines[line];
            if carried.iter().all(|(p, parts)| deep_in_other(*p, parts)) {
                if seen.inside.len() < 20 {
                    seen.inside.push(format!(
                        "{} {:?} at {q:?}: {:?}",
                        l.part.as_str(),
                        l.kind,
                        carried[0].0
                    ));
                }
            } else if carried.iter().all(|(p, _)| hidden_by_solid(*p)) && seen.behind.len() < 20 {
                seen.behind.push(format!(
                    "{} {:?} at {q:?}: {:?}",
                    l.part.as_str(),
                    l.kind,
                    carried[0].0
                ));
            }
        }
    }

    // Each crossing of two parts' faces, where it is seen for sure, has a line drawn along it.
    for &(a, b, i, j) in &junctions {
        let (f, g) = (&faces[i], &faces[j]);
        let length = norm(sub(b, a));
        let count = (length / step) as usize;
        for k in 0..=count {
            let s = k as f64 * step + step * 0.5;
            if s > length {
                break;
            }
            let p = along(a, sub(b, a), s / length);
            if f.depth_in(p) < DEEP || g.depth_in(p) < DEEP || !is_kept(p, DEEP) {
                continue;
            }
            let parts = [f.part.clone(), g.part.clone()];
            // Inside a third part, or too near one to tell.
            if solids.iter().any(|s| {
                !parts.contains(&s.part)
                    && (s.deep(p) != Some(false) || s.faces.iter().any(|x| x.distance(p) < DEEP))
            }) {
                continue;
            }
            // Hidden by a face for sure, or too near one's outline or plane to tell.
            let mut hidden = false;
            let mut doubt = false;
            for (n, h) in faces.iter().enumerate() {
                let t = dot(h.n, toward);
                if h.glass || n == i || n == j || t.abs() < 1e-9 {
                    continue;
                }
                let ahead = h.gap(p) / t;
                if ahead <= 0.0 {
                    continue;
                }
                let hit = along(p, toward, -ahead);
                let e = h.depth_in(hit);
                if e < -DEEP || !is_kept(hit, -DEEP) {
                    continue;
                }
                if ahead > DEEP && e > DEEP && is_kept(hit, DEEP) {
                    hidden = true;
                } else {
                    doubt = true;
                }
            }
            if hidden || doubt || hidden_by_solid(p) {
                continue;
            }
            seen.judged += 1;
            let (qa, qb) = (paper(a), paper(b));
            let q = paper(p);
            let drawn_here = drawn_at.near(q).iter().any(|&n| {
                let (c, d, _) = drawn[n];
                near(q, c, d) && parallel(c, d, qa, qb)
            });
            if !drawn_here && seen.crossings.len() < 20 {
                seen.crossings.push(format!(
                    "{} through {} at {p:?} on paper {q:?}",
                    f.part, g.part
                ));
            }
        }
    }
    seen
}
