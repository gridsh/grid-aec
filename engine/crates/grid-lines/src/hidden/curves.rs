//! Curves Grid knows exactly, drawn as true curves: a circle seen at an angle is an ellipse on
//! paper, carried as a conic arc, and a cylinder's outline along its side is found from the view,
//! not from facets.

use super::edges::Segment;
use super::exact::{Ratio, V, cross, minus};
use super::solid::{Face, Plane, View, centred, fcross, fdot, lifted, not_finite, unit};
use super::visible::{Grid, Scratch, Stretch, hide};
use grid_scene::{Answer, CurveKind, LineAsk, LineCurve, LineShow};

type F3 = [f64; 3];

/// A circle of a curve, to be drawn as arcs once the faces in front of it are known. Its points
/// are `base + r·(cos θ·e1 + sin θ·e2)`, micrometres from the building's zero, for θ from `from`
/// to `to`.
pub(super) struct Round {
    pub(super) part: u32,
    pub(super) kind: LineShow,
    pub(super) base: F3,
    e1: F3,
    e2: F3,
    r: f64,
    from: f64,
    to: f64,
    /// Whether the curve's own body hides the stretch where its surface faces away from the eye:
    /// true for the far end of a cylinder.
    far: bool,
}

impl Round {
    pub(super) fn point(&self, theta: f64) -> F3 {
        let (c, s) = (libm::cos(theta), libm::sin(theta));
        let (b, e1, e2, r) = (self.base, self.e1, self.e2, self.r);
        [
            b[0] + r * (c * e1[0] + s * e2[0]),
            b[1] + r * (c * e1[1] + s * e2[1]),
            b[2] + r * (c * e1[2] + s * e2[2]),
        ]
    }

    /// Its half-axes on paper.
    pub(super) fn axes(&self, view: &View) -> [[f64; 2]; 2] {
        let (v1, v2) = (view.vector(self.e1), view.vector(self.e2));
        [
            [self.r * v1[0], self.r * v1[1]],
            [self.r * v2[0], self.r * v2[1]],
        ]
    }

    /// How far the surface at θ faces away from the eye, in its sign.
    fn away(&self, view: &View, theta: f64) -> f64 {
        let (v1, v2) = (view.vector(self.e1), view.vector(self.e2));
        libm::cos(theta) * v1[2] + libm::sin(theta) * v2[2]
    }
}

/// The angle moved by whole turns to lie from `from` up to a turn beyond it.
fn turn_into(theta: f64, from: f64) -> f64 {
    let tau = std::f64::consts::TAU;
    let mut t = libm::fmod(theta - from, tau);
    if t < 0.0 {
        t += tau;
    }
    from + t
}

fn square(v: f64) -> f64 {
    v * v
}

/// A point of the building, as doubles, rounded to whole micrometres and moved to the drawing's
/// middle.
fn whole(p: F3, middle: V, part: &str) -> Answer<V> {
    if !p.iter().all(|v| v.is_finite()) {
        return Err(not_finite(part));
    }
    let q = p.map(|v| libm::round(v) as i64);
    centred(q, 0, middle, part)
}

/// Where a section's plane lies against a point given as doubles.
fn distance(plane: &Plane, p: F3, middle: V) -> f64 {
    let n = plane.normal.map(|v| v as f64);
    let q = [0, 1, 2].map(|k| p[k] - middle[k] as f64);
    fdot(n, q) - plane.offset as f64
}

/// What a curve gives: its rounds and the straight stretches along its outline.
pub(super) struct CurveOut<'a> {
    pub(super) segments: &'a mut Vec<Segment>,
    pub(super) rounds: &'a mut Vec<Round>,
}

/// A curve's lines: an arc where a circle is seen as an ellipse, and straight stretches, checked
/// like edges, where a circle is seen edge-on, along a cylinder's outline and at its ends.
#[allow(clippy::too_many_arguments)]
pub(super) fn curve_lines(
    curve: &LineCurve,
    part: u32,
    ask: &LineAsk,
    view: &View,
    plane: Option<&Plane>,
    wanted: impl Fn(LineShow) -> bool,
    middle: V,
    out: CurveOut<'_>,
) -> Answer<()> {
    let name = curve.part.as_str();
    let lift = lifted(ask, name)? as f64;
    let centre = [
        curve.centre[0] as f64,
        curve.centre[1] as f64,
        curve.centre[2] as f64 + lift,
    ];
    whole(centre, middle, name)?;
    let r = curve.radius as f64;
    let tau = std::f64::consts::TAU;
    // The turn it covers, a whole turn at most; a curve that covers none draws nothing.
    let (from, to) = (curve.from, curve.from + (curve.to - curve.from).min(tau));
    let axis = unit(curve.axis).unwrap_or([0.0, 0.0, 1.0]);
    let e1 = unit(fcross([0.0, 0.0, 1.0], axis)).unwrap_or([1.0, 0.0, 0.0]);
    let e2 = fcross(axis, e1);
    let (v1, v2) = (view.vector(e1), view.vector(e2));
    let around = |base: F3, theta: f64| {
        let (c, s) = (libm::cos(theta), libm::sin(theta));
        [
            base[0] + r * (c * e1[0] + s * e2[0]),
            base[1] + r * (c * e1[1] + s * e2[1]),
            base[2] + r * (c * e1[2] + s * e2[2]),
        ]
    };
    let mut stretch = |a: F3, b: F3, kind: LineShow| -> Answer<()> {
        let (a, b) = (whole(a, middle, name)?, whole(b, middle, name)?);
        let ab = cross(view.along.d, minus(b, a));
        if a != b && ab != [0; 3] {
            out.segments.push(Segment::whole(a, b, kind, part));
        }
        Ok(())
    };
    if curve.kind == CurveKind::Sphere {
        // Its outline is the circle square to the view through its centre.
        out.rounds.push(Round {
            part,
            kind: LineShow::Outline,
            base: centre,
            e1: view.right,
            e2: view.up,
            r,
            from: 0.0,
            to: tau,
            far: false,
        });
        return Ok(());
    }
    if to <= from {
        return Ok(());
    }
    let h = curve.height as f64;
    let top = centre.add(axis.scale(h));
    whole(top, middle, name)?;
    let mut ends = [(centre, LineShow::Outline), (top, LineShow::Outline)];
    if let Some(plane) = plane {
        let d = ends.map(|(p, _)| distance(plane, p, middle));
        if d[0] < 0.0 && d[1] < 0.0 {
            return Ok(());
        }
        let n = plane.normal.map(|v| v as f64);
        let square_to_plane = fcross(axis, n).iter().all(|&v| v == 0.0);
        if square_to_plane && (d[0] < 0.0) != (d[1] < 0.0) {
            // The plane cuts the cylinder across: the circle where it does is a cut line, and the
            // cylinder is drawn from there.
            let t = d[0] / (d[0] - d[1]);
            let at = centre.add(axis.scale(h * t));
            let front = usize::from(d[0] >= 0.0);
            ends[front] = (at, LineShow::Cut);
        }
    }
    let along = view.vector(axis);
    // The end farther from the eye, whose back the cylinder's body hides; none when the axis is
    // square to the view.
    let far = if along[2] > 0.0 {
        Some(1)
    } else if along[2] < 0.0 {
        Some(0)
    } else {
        None
    };
    let circles: Vec<(usize, F3, LineShow)> = if along[0] == 0.0 && along[1] == 0.0 {
        let nearer = usize::from(view.paper(ends[0].0)[2] > view.paper(ends[1].0)[2]);
        vec![(nearer, ends[nearer].0, ends[nearer].1)]
    } else {
        vec![(0, ends[0].0, ends[0].1), (1, ends[1].0, ends[1].1)]
    };
    let a1 = [r * v1[0], r * v1[1]];
    let a2 = [r * v2[0], r * v2[1]];
    for (end, base, kind) in circles {
        if a1[0] * a2[1] - a1[1] * a2[0] == 0.0 {
            // Seen edge-on: a straight stretch between the circle's two extremes on paper.
            let u = if square(a1[0]) + square(a1[1]) >= square(a2[0]) + square(a2[1]) {
                a1
            } else {
                a2
            };
            let (k1, k2) = (a1[0] * u[0] + a1[1] * u[1], a2[0] * u[0] + a2[1] * u[1]);
            let peak = libm::atan2(k2, k1);
            let mut thetas = vec![from, to];
            for extra in [peak, peak + std::f64::consts::PI] {
                let t = turn_into(extra, from);
                if t <= to {
                    thetas.push(t);
                }
            }
            let reach = |t: &f64| libm::cos(*t) * k1 + libm::sin(*t) * k2;
            let low = thetas
                .iter()
                .copied()
                .min_by(|p, q| reach(p).total_cmp(&reach(q)));
            let high = thetas
                .iter()
                .copied()
                .max_by(|p, q| reach(p).total_cmp(&reach(q)));
            if let (Some(low), Some(high)) = (low, high) {
                stretch(around(base, low), around(base, high), kind)?;
            }
        } else if wanted(kind) {
            out.rounds.push(Round {
                part,
                kind,
                base,
                e1,
                e2,
                r,
                from,
                to,
                far: far == Some(end),
            });
        }
    }
    // The outline along the surface, where it turns away from the eye, and the ends of an arc.
    let (k1, k2) = (v1[2], v2[2]);
    let mut thetas = Vec::new();
    if k1 != 0.0 || k2 != 0.0 {
        let turn = libm::atan2(-k1, k2);
        for t in [turn, turn + std::f64::consts::PI] {
            let t = turn_into(t, from);
            if t <= to {
                thetas.push(t);
            }
        }
    }
    if to - from < tau {
        thetas.push(from);
        thetas.push(to);
    }
    for t in thetas {
        stretch(
            around(ends[0].0, t),
            around(ends[1].0, t),
            LineShow::Outline,
        )?;
    }
    Ok(())
}

/// Chords to a full turn when a round is checked against the faces in front of it: on a column
/// 400 mm across, a chord strays under half a millimetre from the curve.
pub(super) const CHORDS_PER_TURN: f64 = 48.0;

/// A round cut into arcs by the faces in front of it, each as the turn it runs from and to and
/// how it is hidden. It is checked as short chords, so where an arc goes behind a face is right to
/// within a chord's distance from the curve.
pub(super) fn hide_round(
    round: &Round,
    view: &View,
    faces: &[Face],
    grid: &Grid,
    scratch: &mut Scratch,
    all: bool,
    middle: V,
) -> Vec<(f64, f64, Stretch)> {
    let tau = std::f64::consts::TAU;
    let mut turns = vec![round.from, round.to];
    if round.far {
        // Where the surface turns from facing the eye to facing away.
        let (v1, v2) = (view.vector(round.e1), view.vector(round.e2));
        let turn = libm::atan2(-v1[2], v2[2]);
        for t in [turn, turn + std::f64::consts::PI] {
            let t = turn_into(t, round.from);
            if t > round.from && t < round.to {
                turns.push(t);
            }
        }
    }
    turns.sort_by(f64::total_cmp);
    let rounded = |p: F3| p.map(|v| libm::round(v) as i64);
    let mut arcs: Vec<(f64, f64, Stretch)> = Vec::new();
    for w in turns.windows(2) {
        let (from, to) = (w[0], w[1]);
        let behind_body = round.far && round.away(view, (from + to) * 0.5) > 0.0;
        let chords = libm::ceil(CHORDS_PER_TURN * (to - from) / tau).max(1.0);
        let step = (to - from) / chords;
        for k in 0..chords as usize {
            let t0 = from + step * k as f64;
            let t1 = if k + 1 == chords as usize {
                to
            } else {
                from + step * (k + 1) as f64
            };
            let (p, q) = (rounded(round.point(t0)), rounded(round.point(t1)));
            let (p, q) = (
                [0, 1, 2].map(|i| p[i] - middle[i]),
                [0, 1, 2].map(|i| q[i] - middle[i]),
            );
            let stretches = if p == q || cross(view.along.d, minus(q, p)) == [0; 3] {
                vec![Stretch {
                    t0: Ratio::ZERO,
                    t1: Ratio::ONE,
                    qi: 0,
                    by: Vec::new(),
                    glass: false,
                }]
            } else {
                // The chord's stretches as it runs from t0 to t1, whichever way its line points.
                let segment = Segment::whole(p, q, round.kind, round.part);
                let mut stretches = hide(&segment, faces, view, grid, scratch, all);
                if segment.a != p {
                    stretches.reverse();
                    for s in &mut stretches {
                        let (u0, u1) = (s.t0, s.t1);
                        s.t0 = Ratio::new(u1.d - u1.n, u1.d);
                        s.t1 = Ratio::new(u0.d - u0.n, u0.d);
                    }
                }
                stretches
            };
            for stretch in stretches {
                let (u0, u1) = (stretch.t0.approx(), stretch.t1.approx());
                let (s0, s1) = (t0 + (t1 - t0) * u0, t0 + (t1 - t0) * u1);
                let mut stretch = stretch;
                if behind_body {
                    stretch.qi += 1;
                    if let Err(i) = stretch.by.binary_search(&round.part) {
                        stretch.by.insert(i, round.part);
                    }
                }
                match arcs.last_mut() {
                    Some(last)
                        if last.2.qi == stretch.qi
                            && last.2.by == stretch.by
                            && last.2.glass == stretch.glass =>
                    {
                        last.1 = s1;
                    }
                    _ => arcs.push((s0, s1, stretch)),
                }
            }
        }
    }
    arcs
}

/// Small sums of vectors.
pub(super) trait F3Add {
    fn add(self, other: F3) -> F3;
    fn scale(self, k: f64) -> F3;
}

impl F3Add for F3 {
    fn add(self, other: F3) -> F3 {
        [self[0] + other[0], self[1] + other[1], self[2] + other[2]]
    }
    fn scale(self, k: f64) -> F3 {
        [self[0] * k, self[1] * k, self[2] * k]
    }
}
