//! Which stretches of an edge the faces in front of it hide.
//!
//! For each edge, the faces whose boxes on paper meet its box are taken nearest first, from a grid
//! of the faces' boxes. A face hides the stretch of the edge that lies strictly behind its plane
//! and strictly inside its outline on paper: the edge is first cut to the side of the plane away
//! from the eye, then the outline's crossings along it are found, and what lies between two
//! crossings is tested at one point. Cutting each edge against each face's plane before looking at
//! paper follows the idea of the three-edge-projection library (Garrett Johnson, MIT licence);
//! here every test is exact, so whatever the view, what lies on a face's outline or in its plane
//! stays in sight of that face, and so do the edges the face owns. Glazing is see-through: what
//! lies behind it is marked as seen through glass. Unless hidden lines are asked for, an edge
//! stops being tested once faces in front of it cover it whole.

use super::edges::Segment;
use super::exact::{Ratio, cross, minus, sort_places};
use super::solid::{Face, Place, View, locate_between};

/// The faces' boxes on paper, in a grid of about as many cells as faces. Every face is in it,
/// those seen edge-on too: the clean-up looks for the faces an edge lies on.
pub(super) struct Grid {
    origin: [f64; 2],
    cell: [f64; 2],
    count: [usize; 2],
    starts: Vec<u32>,
    items: Vec<u32>,
}

/// A box on paper grown by what rounding its corners to doubles may have taken off.
pub(super) fn grown(b: [f64; 4]) -> [f64; 4] {
    let slack = |v: f64| v.abs() * 1e-15 + 1.0;
    [
        b[0] - slack(b[0]),
        b[1] - slack(b[1]),
        b[2] + slack(b[2]),
        b[3] + slack(b[3]),
    ]
}

fn meets(a: [f64; 4], b: [f64; 4]) -> bool {
    a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1]
}

impl Grid {
    pub(super) fn new(faces: &[Face]) -> Grid {
        let mut bounds = [
            f64::INFINITY,
            f64::INFINITY,
            f64::NEG_INFINITY,
            f64::NEG_INFINITY,
        ];
        for face in faces {
            let b = face.bounds;
            bounds = [
                bounds[0].min(b[0]),
                bounds[1].min(b[1]),
                bounds[2].max(b[2]),
                bounds[3].max(b[3]),
            ];
        }
        if faces.is_empty() {
            bounds = [0.0, 0.0, 1.0, 1.0];
        }
        let width = (bounds[2] - bounds[0]).max(1.0);
        let height = (bounds[3] - bounds[1]).max(1.0);
        let cells = faces.len().clamp(1, 1 << 18) as f64;
        let nx = libm::round(libm::sqrt(cells * width / height)).clamp(1.0, 4096.0);
        let ny = libm::round(cells / nx).clamp(1.0, 4096.0);
        let origin = [bounds[0], bounds[1]];
        let cell = [width / nx, height / ny];
        let count = [nx as usize, ny as usize];
        let mut starts = vec![0u32; count[0] * count[1] + 1];
        for face in faces {
            cells_of(origin, cell, count, grown(face.bounds), |c| starts[c] += 1);
        }
        let mut total = 0;
        for start in starts.iter_mut() {
            let n = *start;
            *start = total;
            total += n;
        }
        let mut fill = starts.clone();
        let mut items = vec![0; total as usize];
        for (f, face) in faces.iter().enumerate() {
            cells_of(origin, cell, count, grown(face.bounds), |c| {
                items[fill[c] as usize] = f as u32;
                fill[c] += 1;
            });
        }
        Grid {
            origin,
            cell,
            count,
            starts,
            items,
        }
    }

    /// The faces whose boxes may meet `bounds`, each once.
    pub(super) fn near(&self, bounds: [f64; 4], scratch: &mut Seen, out: &mut Vec<u32>) {
        out.clear();
        if self.items.is_empty() {
            return;
        }
        let mark = scratch.next();
        cells_of(self.origin, self.cell, self.count, bounds, |c| {
            let (from, to) = (self.starts[c] as usize, self.starts[c + 1] as usize);
            for &f in &self.items[from..to] {
                if scratch.marks[f as usize] != mark {
                    scratch.marks[f as usize] = mark;
                    out.push(f);
                }
            }
        });
    }
}

/// Which faces a search has met, so each is taken once.
pub(super) struct Seen {
    marks: Vec<u32>,
    mark: u32,
}

impl Seen {
    pub(super) fn new(faces: usize) -> Seen {
        Seen {
            marks: vec![0; faces],
            mark: 0,
        }
    }

    fn next(&mut self) -> u32 {
        self.mark = self.mark.wrapping_add(1);
        if self.mark == 0 {
            self.marks.iter_mut().for_each(|m| *m = 0);
            self.mark = 1;
        }
        self.mark
    }
}

/// The cells of the grid a box on paper touches.
fn cells_of(
    origin: [f64; 2],
    cell: [f64; 2],
    count: [usize; 2],
    bounds: [f64; 4],
    mut each: impl FnMut(usize),
) {
    let at = |v: f64, axis: usize| {
        libm::floor((v - origin[axis]) / cell[axis]).clamp(0.0, (count[axis] - 1) as f64) as usize
    };
    for y in at(bounds[1], 1)..=at(bounds[3], 1) {
        for x in at(bounds[0], 0)..=at(bounds[2], 0) {
            each(y * count[0] + x);
        }
    }
}

/// The box of a→b in the index on paper, grown for rounding.
pub(super) fn box_of(view: &View, a: super::exact::V, b: super::exact::V) -> ([f64; 4], f64) {
    let (p, q) = (view.index(a), view.index(b));
    (
        grown([
            p[0].min(q[0]),
            p[1].min(q[1]),
            p[0].max(q[0]),
            p[1].max(q[1]),
        ]),
        p[2].max(q[2]),
    )
}

/// A stretch of an edge, from `t0` to `t1` along it, with how many faces hide it, their parts,
/// and whether it is seen through glass.
#[derive(Clone, Debug)]
pub(super) struct Stretch {
    pub(super) t0: Ratio,
    pub(super) t1: Ratio,
    pub(super) qi: u32,
    pub(super) by: Vec<u32>,
    pub(super) glass: bool,
}

/// What the search keeps from edge to edge, so it allocates once.
pub(super) struct Scratch {
    pub(super) seen: Seen,
    near: Vec<u32>,
    opaque: Vec<(Ratio, Ratio, u32)>,
    glass: Vec<(Ratio, Ratio)>,
    breaks: Vec<Ratio>,
}

impl Scratch {
    pub(super) fn new(faces: usize) -> Scratch {
        Scratch {
            seen: Seen::new(faces),
            near: Vec::new(),
            opaque: Vec::new(),
            glass: Vec::new(),
            breaks: Vec::new(),
        }
    }
}

/// Whether the stretches cover `from` to `to` whole.
fn covered(spans: &[(Ratio, Ratio, u32)], from: &Ratio, to: &Ratio) -> bool {
    let mut sorted: Vec<(Ratio, Ratio)> = spans.iter().map(|s| (s.0, s.1)).collect();
    sorted.sort_by(|p, q| p.0.compare(&q.0));
    let mut reach = *from;
    for (t0, t1) in sorted {
        if reach.less(&t0) {
            return false;
        }
        if reach.less(&t1) {
            reach = t1;
        }
    }
    !reach.less(to)
}

/// The stretches of the face's outline on paper that a→b crosses strictly inside, between `lo`
/// and `hi`.
fn inside(
    face: &Face,
    view: &View,
    segment: &Segment,
    ab: [i128; 3],
    (lo, hi): (Ratio, Ratio),
    breaks: &mut Vec<Ratio>,
    mut each: impl FnMut(Ratio, Ratio),
) {
    breaks.clear();
    breaks.push(lo);
    breaks.push(hi);
    let (a, b) = (segment.a, segment.b);
    face.shape
        .crossings(&view.along, a, b, ab, (lo, hi), breaks);
    sort_places(breaks);
    let mut run: Option<(Ratio, Ratio)> = None;
    for w in breaks.windows(2) {
        let (t0, t1) = (w[0], w[1]);
        if locate_between(&face.shape, &view.along, a, b, &t0, &t1) == Place::Inside {
            run = match run {
                Some((s, e)) if e.equal(&t0) => Some((s, t1)),
                Some((s, e)) => {
                    each(s, e);
                    Some((t0, t1))
                }
                None => Some((t0, t1)),
            };
        }
    }
    if let Some((s, e)) = run {
        each(s, e);
    }
}

/// The segment cut into stretches by the faces in front of it.
pub(super) fn hide(
    segment: &Segment,
    faces: &[Face],
    view: &View,
    grid: &Grid,
    scratch: &mut Scratch,
    all: bool,
) -> Vec<Stretch> {
    let (a, b) = (segment.a, segment.b);
    let (from, to) = (segment.from, segment.to);
    let ab = cross(view.along.d, minus(b, a));
    let (bounds, far) = box_of(view, a, b);
    let mut near = std::mem::take(&mut scratch.near);
    grid.near(bounds, &mut scratch.seen, &mut near);
    near.retain(|&f| {
        let face = &faces[f as usize];
        face.eye_side != 0
            && face.near <= far + far.abs() * 1e-15 + 1.0
            && meets(grown(face.bounds), bounds)
            && !segment.owners.contains(&f)
    });
    near.sort_by(|&f, &g| {
        faces[f as usize]
            .near
            .total_cmp(&faces[g as usize].near)
            .then(f.cmp(&g))
    });
    scratch.opaque.clear();
    scratch.glass.clear();
    for &f in &near {
        let face = &faces[f as usize];
        let (va, vb) = (face.toward_eye(a), face.toward_eye(b));
        if va >= 0 && vb >= 0 {
            continue;
        }
        let (mut lo, mut hi) = (from, to);
        if va > 0 || vb > 0 {
            let t = Ratio::new(va, va - vb);
            if va < 0 {
                if t.less(&hi) {
                    hi = t;
                }
            } else if lo.less(&t) {
                lo = t;
            }
        }
        if !lo.less(&hi) {
            continue;
        }
        let (opaque, glass) = (&mut scratch.opaque, &mut scratch.glass);
        let before = opaque.len();
        inside(
            face,
            view,
            segment,
            ab,
            (lo, hi),
            &mut scratch.breaks,
            |s, e| {
                if face.glass {
                    glass.push((s, e));
                } else {
                    opaque.push((s, e, f));
                }
            },
        );
        if !all && scratch.opaque.len() > before && covered(&scratch.opaque, &from, &to) {
            break;
        }
    }
    scratch.near = near;

    let mut ts = vec![from, to];
    ts.extend(scratch.opaque.iter().flat_map(|s| [s.0, s.1]));
    ts.extend(scratch.glass.iter().flat_map(|s| [s.0, s.1]));
    sort_places(&mut ts);
    let mut stretches: Vec<Stretch> = Vec::new();
    for w in ts.windows(2) {
        let (t0, t1) = (w[0], w[1]);
        let mut qi = 0;
        let mut by: Vec<u32> = Vec::new();
        for s in scratch
            .opaque
            .iter()
            .filter(|s| !t0.less(&s.0) && !s.1.less(&t1))
        {
            qi += 1;
            by.push(faces[s.2 as usize].part);
        }
        by.sort_unstable();
        by.dedup();
        let glass = scratch
            .glass
            .iter()
            .any(|s| !t0.less(&s.0) && !s.1.less(&t1));
        match stretches.last_mut() {
            Some(last) if last.qi == qi && last.by == by && last.glass == glass => last.t1 = t1,
            _ => stretches.push(Stretch {
                t0,
                t1,
                qi,
                by,
                glass,
            }),
        }
    }
    stretches
}
