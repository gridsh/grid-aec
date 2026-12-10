//! The stretches put on their lines on paper and drawn once, then written as the answer.
//!
//! Every number here is measured from the drawing's middle, so where the building stands changes
//! none of the choices made: the middle is put back on paper only when the answer is written.

use super::curves::Round;
use super::edges::{LineKey, Segment};
use super::exact::{Ratio, V, cross, dot, lowest};
use super::solid::{Names, View, not_finite};
use super::visible::Stretch;
use grid_scene::{Answer, ConicArc, Line, LineShow};
use std::cmp::Ordering;
use std::collections::BTreeMap;

/// Micrometres in a millimetre of paper at 1:1.
const MICROMETRES_PER_MILLIMETRE: f64 = 1_000.0;

/// The order of the kinds: where two pieces lie on one line at one depth, the first is drawn.
pub(super) fn rank(kind: LineShow) -> usize {
    match kind {
        LineShow::Outline => 0,
        LineShow::Crease => 1,
        LineShow::Border => 2,
        LineShow::Material => 3,
        LineShow::Crossing => 4,
        LineShow::Cut => 5,
        LineShow::Shadow => 6,
        LineShow::Glazing => 7,
        LineShow::Hidden => 8,
        LineShow::Figure => 9,
    }
}

/// The line on paper a stretch lies on, exactly: the plane through its line in the building and
/// the view's direction, in lowest terms, and where that plane lies. Every stretch on one line on
/// paper has the same, whichever line of the building it comes from.
type Track = ([i128; 3], i128);

fn track_of(view: &View, segment: &Segment) -> Option<Track> {
    let n = cross(segment.line.0, view.along.d);
    if n == [0; 3] {
        return None;
    }
    let (n, _) = lowest(n);
    Some((n, dot(n, segment.a)))
}

fn gcd(mut a: u128, mut b: u128) -> u128 {
    while b != 0 {
        (a, b) = (b, a % b);
    }
    a
}

/// The point at `t` along a→b, in micrometres from the drawing's middle, exact whenever it is a
/// whole number of micrometres.
pub(super) fn point_at(a: V, b: V, t: &Ratio) -> [f64; 3] {
    let g = gcd(t.n.unsigned_abs(), t.d.unsigned_abs()).max(1) as i128;
    let (n, d) = (t.n / g, t.d / g);
    [0, 1, 2].map(|k| {
        let base = a[k] as f64;
        if n == 0 {
            return base;
        }
        let span = i128::from(b[k] - a[k]);
        match span.checked_mul(n) {
            Some(m) if m % d == 0 => base + (m / d) as f64,
            Some(m) => base + m as f64 / d as f64,
            None => base + span as f64 * (n as f64 / d as f64),
        }
    })
}

/// A stretch on its line on paper, from `s0` to `s1` along it; points on paper are x, y and depth,
/// in micrometres.
struct Piece {
    s0: f64,
    s1: f64,
    p0: [f64; 3],
    p1: [f64; 3],
    kind: LineShow,
    qi: u32,
    by: Vec<u32>,
    glass: bool,
    part: u32,
    line: LineKey,
}

impl Piece {
    fn length(&self) -> f64 {
        libm::hypot(self.p1[0] - self.p0[0], self.p1[1] - self.p0[1])
    }

    /// The piece measured along x or y on paper, from its lower end.
    fn along(mut self, axis: usize) -> Piece {
        let (s0, s1) = (self.p0[axis], self.p1[axis]);
        if s1 < s0 {
            (self.p0, self.p1) = (self.p1, self.p0);
        }
        (self.s0, self.s1) = (self.p0[axis], self.p1[axis]);
        self
    }

    fn depth(&self, s: f64) -> f64 {
        self.p0[2] + (self.p1[2] - self.p0[2]) * ((s - self.s0) / (self.s1 - self.s0))
    }

    fn same(&self, other: &Piece) -> bool {
        self.part == other.part
            && self.kind == other.kind
            && self.qi == other.qi
            && self.by == other.by
            && self.glass == other.glass
    }
}

/// The pieces of every line on paper, gathered.
pub(super) struct Tracks {
    tracks: BTreeMap<Track, (usize, Vec<Piece>)>,
}

impl Tracks {
    pub(super) fn new() -> Tracks {
        Tracks {
            tracks: BTreeMap::new(),
        }
    }

    /// A stretch of a segment, drawn as `kind`, put on its line on paper.
    pub(super) fn add(
        &mut self,
        view: &View,
        segment: &Segment,
        stretch: &Stretch,
        kind: LineShow,
    ) {
        let Some(track) = track_of(view, segment) else {
            return;
        };
        let p = view.paper(point_at(segment.a, segment.b, &stretch.t0));
        let q = view.paper(point_at(segment.a, segment.b, &stretch.t1));
        let (axis, pieces) = self.tracks.entry(track).or_insert_with(|| {
            let run = view.vector(segment.line.0.map(|v| v as f64));
            (usize::from(run[0].abs() < run[1].abs()), Vec::new())
        });
        let (s0, s1) = (p[*axis], q[*axis]);
        if s0 == s1 {
            return;
        }
        let (p, q, s0, s1) = if s0 < s1 {
            (p, q, s0, s1)
        } else {
            (q, p, s1, s0)
        };
        pieces.push(Piece {
            s0,
            s1,
            p0: p,
            p1: q,
            kind,
            qi: stretch.qi,
            by: stretch.by.clone(),
            glass: stretch.glass,
            part: segment.part,
            line: segment.line,
        });
    }

    /// Every line on paper, drawn once. Lines on paper that only the rounding of the building's
    /// points to whole micrometres keeps apart are drawn as one: a wall's end, rounded, may lie a
    /// fraction of a micrometre off the edge of the slab it stands on, in a turned building. Each
    /// such group is measured along the axis its longest piece runs most along.
    pub(super) fn draw(self, view: &View, out: &mut Vec<Drawn>) {
        let tracks: Vec<(usize, Vec<Piece>)> = self.tracks.into_values().collect();
        let mut root: Vec<usize> = (0..tracks.len()).collect();
        for (i, j) in near_tracks(view, &tracks) {
            let (a, b) = (find(&mut root, i), find(&mut root, j));
            if a != b {
                root[a.max(b)] = a.min(b);
            }
        }
        let mut groups: BTreeMap<usize, Vec<(usize, Vec<Piece>)>> = BTreeMap::new();
        for (i, track) in tracks.into_iter().enumerate() {
            let r = find(&mut root, i);
            groups.entry(r).or_default().push(track);
        }
        for (_, group) in groups {
            let axis = group
                .iter()
                .flat_map(|(axis, pieces)| pieces.iter().map(move |p| (p.length(), *axis)))
                .max_by(|x, y| x.0.total_cmp(&y.0))
                .map_or(0, |(_, axis)| axis);
            let pieces = group
                .into_iter()
                .flat_map(|(_, pieces)| pieces)
                .map(|piece| piece.along(axis))
                .filter(|piece| piece.s0 < piece.s1)
                .collect();
            merge(pieces, out);
        }
    }
}

fn find(root: &mut [usize], mut i: usize) -> usize {
    while root[i] != i {
        root[i] = root[root[i]];
        i = root[i];
    }
    i
}

/// How far apart, in micrometres on paper, two lines may lie and still be one line: two points of
/// the building rounded to whole micrometres the opposite ways lie up to √3 µm apart, so two lines
/// that only that rounding keeps apart lie closer than this.
const ONE_LINE: f64 = 2.0;

/// How far apart, as the sine of the angle between them, the directions of two lines of the
/// building may lie on paper and still be one line there: a micrometre of rounding over a
/// millimetre of edge. Lines further apart in direction are never one, however short.
const ONE_WAY: f64 = 1e-3;

/// A piece on paper: its track, its ends, and the direction on paper of the line of the building
/// it comes from.
type Item = (usize, [f64; 2], [f64; 2], [f64; 2]);

/// The pairs of tracks with pieces that lie on one line on paper, to within [`ONE_LINE`], run the
/// same way to within [`ONE_WAY`], and overlap or touch.
fn near_tracks(view: &View, tracks: &[(usize, Vec<Piece>)]) -> Vec<(usize, usize)> {
    let mut items: Vec<Item> = Vec::new();
    for (t, (_, pieces)) in tracks.iter().enumerate() {
        for piece in pieces {
            let run = view.vector(piece.line.0.map(|v| v as f64));
            let length = libm::hypot(run[0], run[1]);
            items.push((
                t,
                [piece.p0[0], piece.p0[1]],
                [piece.p1[0], piece.p1[1]],
                [run[0] / length, run[1] / length],
            ));
        }
    }
    if items.len() < 2 {
        return Vec::new();
    }
    let mut bounds = [
        f64::INFINITY,
        f64::INFINITY,
        f64::NEG_INFINITY,
        f64::NEG_INFINITY,
    ];
    for (_, a, b, _) in &items {
        bounds = [
            bounds[0].min(a[0].min(b[0])),
            bounds[1].min(a[1].min(b[1])),
            bounds[2].max(a[0].max(b[0])),
            bounds[3].max(a[1].max(b[1])),
        ];
    }
    let area = ((bounds[2] - bounds[0]) * (bounds[3] - bounds[1])).max(1.0);
    let cell = libm::sqrt(area / items.len() as f64).max(1_000.0);
    let mut cells: BTreeMap<(i64, i64), Vec<u32>> = BTreeMap::new();
    for (i, (_, a, b, _)) in items.iter().enumerate() {
        let at = |v: f64, o: f64| libm::floor((v - o) / cell) as i64;
        let (x0, x1) = (
            at(a[0].min(b[0]) - ONE_LINE, bounds[0]),
            at(a[0].max(b[0]) + ONE_LINE, bounds[0]),
        );
        let (y0, y1) = (
            at(a[1].min(b[1]) - ONE_LINE, bounds[1]),
            at(a[1].max(b[1]) + ONE_LINE, bounds[1]),
        );
        if (x1 - x0 + 1) * (y1 - y0 + 1) > 1 << 16 {
            // A long slanting line: a few cells along it would do, but it is rare enough to
            // leave out.
            continue;
        }
        for y in y0..=y1 {
            for x in x0..=x1 {
                cells.entry((x, y)).or_default().push(i as u32);
            }
        }
    }
    let mut pairs = Vec::new();
    for list in cells.values() {
        for (k, &i) in list.iter().enumerate() {
            for &j in &list[k + 1..] {
                let (p, q) = (&items[i as usize], &items[j as usize]);
                let turn = (p.3[0] * q.3[1] - p.3[1] * q.3[0]).abs();
                if p.0 != q.0 && turn <= ONE_WAY && one_line((p.1, p.2), (q.1, q.2)) {
                    pairs.push((p.0.min(q.0), p.0.max(q.0)));
                }
            }
        }
    }
    pairs.sort_unstable();
    pairs.dedup();
    pairs
}

/// Whether two stretches on paper lie on one line, to within [`ONE_LINE`], and overlap or touch.
fn one_line(a: ([f64; 2], [f64; 2]), b: ([f64; 2], [f64; 2])) -> bool {
    let off = |p: [f64; 2], (s, e): ([f64; 2], [f64; 2])| {
        let (dx, dy) = (e[0] - s[0], e[1] - s[1]);
        let length = libm::sqrt(dx * dx + dy * dy);
        ((p[0] - s[0]) * dy - (p[1] - s[1]) * dx).abs() / length
    };
    let along = |p: [f64; 2], (s, e): ([f64; 2], [f64; 2])| {
        let (dx, dy) = (e[0] - s[0], e[1] - s[1]);
        let length = libm::sqrt(dx * dx + dy * dy);
        ((p[0] - s[0]) * dx + (p[1] - s[1]) * dy) / length
    };
    let length = |(s, e): ([f64; 2], [f64; 2])| {
        let (dx, dy) = (e[0] - s[0], e[1] - s[1]);
        libm::sqrt(dx * dx + dy * dy)
    };
    let (la, lb) = (length(a), length(b));
    if la < ONE_LINE || lb < ONE_LINE {
        return false;
    }
    // The shorter's ends both lie on the longer's line, and within its length.
    let (long, short, reach) = if la >= lb { (a, b, la) } else { (b, a, lb) };
    if off(short.0, long) >= ONE_LINE || off(short.1, long) >= ONE_LINE {
        return false;
    }
    let (u, v) = (along(short.0, long), along(short.1, long));
    u.max(v) >= -ONE_LINE && u.min(v) <= reach + ONE_LINE
}

/// Two breaks on one line on paper closer than this, in micrometres (a nanometre), differ only by
/// rounding: in a turned view, two edges that end at one point of the building may land an ulp
/// apart on paper.
const ROUNDING: f64 = 1e-3;

/// The shortest line drawn, in micrometres on paper: anything shorter is a point.
const SHORTEST: f64 = 1.0;

/// The pieces of one line on paper, drawn once: where several lie over each other, a seen one
/// wins over a hidden one, then the nearest, then by kind and part. Pieces of one line of the
/// building are at one depth wherever they overlap, so depth is not asked of them: only its
/// rounding could tell them apart. Between two breaks closer than [`ROUNDING`] no line starts:
/// the line being drawn runs on through, so no line of no length comes out.
fn merge(mut pieces: Vec<Piece>, out: &mut Vec<Drawn>) {
    let mut breaks: Vec<(f64, [f64; 3])> = pieces
        .iter()
        .flat_map(|p| [(p.s0, p.p0), (p.s1, p.p1)])
        .collect();
    breaks.sort_by(|x, y| x.0.total_cmp(&y.0));
    breaks.dedup_by(|x, y| x.0 == y.0);
    pieces.sort_by(|x, y| x.s0.total_cmp(&y.s0));
    let mut active: Vec<usize> = Vec::new();
    let mut next = 0;
    // The line being drawn: its piece, where it starts and ends, and its least depth.
    let mut run: Option<(usize, [f64; 3], [f64; 3], f64)> = None;
    for w in breaks.windows(2) {
        let ((u, pu), (v, pv)) = (w[0], w[1]);
        while next < pieces.len() && pieces[next].s0 <= u {
            active.push(next);
            next += 1;
        }
        active.retain(|&i| pieces[i].s1 > u);
        if v - u < ROUNDING {
            if let Some((i, from, _, d)) = run.take() {
                run = Some((i, from, pv, d));
            }
            continue;
        }
        let m = (u + v) * 0.5;
        let best = active.iter().copied().min_by(|&i, &j| {
            let (x, y) = (&pieces[i], &pieces[j]);
            (x.qi != 0)
                .cmp(&(y.qi != 0))
                .then_with(|| {
                    if x.line == y.line {
                        Ordering::Equal
                    } else {
                        x.depth(m).total_cmp(&y.depth(m))
                    }
                })
                .then(rank(x.kind).cmp(&rank(y.kind)))
                .then(x.part.cmp(&y.part))
                .then(x.glass.cmp(&y.glass))
                .then(x.qi.cmp(&y.qi))
                .then(i.cmp(&j))
        });
        let Some(best) = best else {
            if let Some((i, from, to, depth)) = run.take() {
                push_line(out, &pieces[i], from, to, depth);
            }
            continue;
        };
        let depth = pieces[best].depth(u).min(pieces[best].depth(v));
        run = match run.take() {
            Some((i, from, _, d)) if pieces[i].same(&pieces[best]) => {
                Some((i, from, pv, d.min(depth)))
            }
            Some((i, from, to, d)) => {
                push_line(out, &pieces[i], from, to, d);
                Some((best, pu, pv, depth))
            }
            None => Some((best, pu, pv, depth)),
        };
    }
    if let Some((i, from, to, depth)) = run {
        push_line(out, &pieces[i], from, to, depth);
    }
}

/// A line of a piece, unless it is too short to be one.
fn push_line(out: &mut Vec<Drawn>, piece: &Piece, from: [f64; 3], to: [f64; 3], depth: f64) {
    if libm::hypot(to[0] - from[0], to[1] - from[1]) >= SHORTEST {
        out.push(Drawn::line(piece, from, to, depth));
    }
}

/// An arc's centre and half-axes on paper, and the turn it runs from and to.
type Arc = ([f64; 2], [[f64; 2]; 2], [f64; 2]);

/// A line ready for the answer, still in micrometres of the view.
pub(super) struct Drawn {
    part: u32,
    kind: LineShow,
    depth: f64,
    points: [[f64; 2]; 2],
    arc: Option<Arc>,
    qi: u32,
    by: Vec<u32>,
    glass: bool,
}

impl Drawn {
    fn line(piece: &Piece, from: [f64; 3], to: [f64; 3], depth: f64) -> Drawn {
        Drawn {
            part: piece.part,
            kind: piece.kind,
            depth,
            points: [[from[0], from[1]], [to[0], to[1]]],
            arc: None,
            qi: piece.qi,
            by: piece.by.clone(),
            glass: piece.glass,
        }
    }

    /// A stretch of a round, from turn `t0` to `t1`, drawn as `kind`.
    pub(super) fn arc(
        round: &Round,
        view: &View,
        kind: LineShow,
        (t0, t1): (f64, f64),
        stretch: Stretch,
        middle: V,
    ) -> Drawn {
        let from_middle = |p: [f64; 3]| [0, 1, 2].map(|k| p[k] - middle[k] as f64);
        let centre = view.paper(from_middle(round.base));
        let (a, b) = (
            view.paper(from_middle(round.point(t0))),
            view.paper(from_middle(round.point(t1))),
        );
        Drawn {
            part: round.part,
            kind,
            depth: centre[2],
            points: [[a[0], a[1]], [b[0], b[1]]],
            arc: Some(([centre[0], centre[1]], round.axes(view), [t0, t1])),
            qi: stretch.qi,
            by: stretch.by,
            glass: stretch.glass,
        }
    }

    pub(super) fn compare(&self, other: &Drawn) -> Ordering {
        let numbers = |d: &Drawn| {
            let mut n = d.points.concat();
            if let Some((centre, axes, turn)) = d.arc {
                n.extend(centre);
                n.extend(axes.concat());
                n.extend(turn);
            }
            n
        };
        self.part
            .cmp(&other.part)
            .then(rank(self.kind).cmp(&rank(other.kind)))
            .then(self.arc.is_some().cmp(&other.arc.is_some()))
            .then_with(|| {
                let (x, y) = (numbers(self), numbers(other));
                x.iter()
                    .zip(&y)
                    .map(|(p, q)| p.total_cmp(q))
                    .find(|o| o.is_ne())
                    .unwrap_or(x.len().cmp(&y.len()))
            })
            .then(self.qi.cmp(&other.qi))
            .then(self.glass.cmp(&other.glass))
            .then(self.by.cmp(&other.by))
            .then(self.depth.total_cmp(&other.depth))
    }

    /// The answer's line: millimetres on paper at 1:1, and the depth from the eye. `middle` is
    /// the drawing's middle on paper, put back here.
    pub(super) fn answer(self, names: &Names, middle: [f64; 3], eye: f64) -> Answer<Line> {
        let mm = |v: f64| v / MICROMETRES_PER_MILLIMETRE + 0.0;
        let at = |p: [f64; 2]| [mm(p[0] + middle[0]), mm(p[1] + middle[1])];
        let part = &names.parts[self.part as usize];
        let depth = self.depth + middle[2] - eye;
        let mut numbers = vec![depth];
        numbers.extend(self.points.concat());
        if let Some((centre, axes, turn)) = self.arc {
            numbers.extend(centre);
            numbers.extend(axes.concat());
            numbers.extend(turn);
        }
        if numbers.iter().any(|v| !v.is_finite()) {
            return Err(not_finite(part));
        }
        Ok(Line {
            part: part.clone(),
            kind: self.kind,
            depth: mm(depth),
            points: self.points.iter().map(|&p| at(p)).collect(),
            arc: self.arc.map(|(centre, axes, turn)| ConicArc {
                centre: at(centre),
                axes: axes.map(|a| a.map(mm)),
                start: turn[0] + 0.0,
                end: turn[1] + 0.0,
            }),
            qi: self.qi,
            hidden_by: self
                .by
                .iter()
                .map(|&p| names.parts[p as usize].clone())
                .collect(),
            behind_glass: self.glass,
        })
    }
}
