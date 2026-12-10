//! The building as the pass sees it: its faces in whole micrometres from the drawing's middle,
//! the direction the view looks along as whole numbers, and the section's plane.

use super::body::{Bodies, Shell};
use super::exact::{
    Exact, REACH, Ratio, V, Wide, cross, cross_wide, dot, dot_sign, lowest, meet, minus,
};
use grid_scene::{Answer, Camera, EngineError, LineAsk, LineScene};
use std::collections::{BTreeMap, BTreeSet};

/// Micrometres in a metre.
pub(super) const MICROMETRES_PER_METRE: f64 = 1_000_000.0;

/// The view's direction is held as whole numbers this many times its unit length (2^24), so a
/// turn of less than about a twenty-millionth of a radian draws as no turn at all.
const DIRECTION_STEPS: f64 = 16_777_216.0;

pub(super) fn too_large(part: &str) -> EngineError {
    let mut values = BTreeMap::new();
    values.insert(
        "most".to_string(),
        serde_json::Value::from(REACH as f64 / MICROMETRES_PER_METRE),
    );
    EngineError {
        code: crate::TOO_LARGE.to_string(),
        ids: vec![part.to_string()],
        values,
    }
}

pub(super) fn not_finite(part: &str) -> EngineError {
    EngineError {
        code: crate::NOT_FINITE.to_string(),
        ids: vec![part.to_string()],
        values: BTreeMap::new(),
    }
}

type F3 = [f64; 3];

pub(super) fn fdot(a: F3, b: F3) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

pub(super) fn fcross(a: F3, b: F3) -> F3 {
    [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ]
}

pub(super) fn unit(v: F3) -> Option<F3> {
    let length = libm::sqrt(fdot(v, v));
    (length > 0.0 && length.is_finite()).then(|| [v[0] / length, v[1] / length, v[2] / length])
}

fn wide3(v: [f32; 3]) -> F3 {
    v.map(f64::from)
}

/// Metres to whole micrometres, or none past what a 64-bit float holds exactly.
pub(super) fn micrometres(m: f64) -> Option<i64> {
    let v = libm::round(m * MICROMETRES_PER_METRE);
    (v.is_finite() && v.abs() < 9_007_199_254_740_992.0).then_some(v as i64)
}

// ---- Looking along a direction -----------------------------------------------------------------

/// A direction to look along, `d`, with two whole-number vectors square to it: `u`, which serves
/// as up on paper for the inside test, and `x = u × d`. Projecting along `d` keeps every test on
/// paper a determinant of whole numbers: which side of a line a point falls on is the sign of
/// det[e − c, p − c, d], with no point ever turned onto paper.
#[derive(Clone, Copy, Debug)]
pub(super) struct Along {
    pub(super) d: V,
    pub(super) u: V,
    pub(super) x: V,
}

impl Along {
    pub(super) fn new(d: V) -> Along {
        // Up on paper: d × the axis it leans on least, never parallel to d.
        let k = (0..3)
            .min_by_key(|&k| (d[k].unsigned_abs(), k))
            .unwrap_or(0);
        let mut axis = [0; 3];
        axis[k] = 1;
        let u = small(cross(d, axis));
        let x = small(cross(u, d));
        Along { d, u, x }
    }

    pub(super) fn axis(k: usize) -> Along {
        let mut d = [0; 3];
        d[k] = 1;
        Along::new(d)
    }
}

/// The vector in lowest terms, pointing the same way.
fn shortest(v: [i128; 3]) -> [i128; 3] {
    let (w, turned) = lowest(v);
    if turned { w.map(|x| -x) } else { w }
}

/// A vector known to fit 64 bits.
fn small(v: [i128; 3]) -> V {
    v.map(|x| x as i64)
}

/// A shape seen along a direction: its sides, and for each what the inside test needs. Its sides
/// are its rings' sides, or any set of sides that closes, such as the cut lines round a section's
/// cut through a closed part: the inside test counts crossings, so it needs no order.
pub(super) struct Shape {
    sides: Vec<Side>,
}

struct Side {
    c: V,
    e: V,
    /// u · c, u · e, x · c and x · e.
    yc: i128,
    ye: i128,
    xc: i128,
    xe: i128,
    /// d × (e − c), and that · c.
    s: [i128; 3],
    k: i128,
}

/// Where a point lies against a shape on paper.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Place {
    Inside,
    Boundary,
    Outside,
}

impl Shape {
    pub(super) fn new(rings: &[Vec<V>], along: &Along) -> Shape {
        Shape::of_sides(
            rings.iter().flat_map(|ring| {
                (0..ring.len()).map(move |i| (ring[i], ring[(i + 1) % ring.len()]))
            }),
            along,
        )
    }

    pub(super) fn of_sides(sides: impl IntoIterator<Item = (V, V)>, along: &Along) -> Shape {
        let (u, x) = (along.u.map(i128::from), along.x.map(i128::from));
        let sides = sides
            .into_iter()
            .filter(|(c, e)| c != e)
            .map(|(c, e)| {
                let s = cross(along.d, minus(e, c));
                Side {
                    c,
                    e,
                    yc: dot(u, c),
                    ye: dot(u, e),
                    xc: dot(x, c),
                    xe: dot(x, e),
                    s,
                    k: dot(s, c),
                }
            })
            .collect();
        Shape { sides }
    }

    /// Where the point p / w (w > 0) lies on paper: strictly inside by the even-odd rule, on the
    /// boundary, or outside. Exact; `N` is 128 bits when the numbers are small enough, [`Wide`]
    /// otherwise.
    pub(super) fn locate<N: Exact>(&self, along: &Along, p: [N; 3], w: i128) -> Place {
        let lin = |v: V| {
            p[0].times(i128::from(v[0]))
                .plus(p[1].times(i128::from(v[1])))
                .plus(p[2].times(i128::from(v[2])))
        };
        let (py, px) = (lin(along.u), lin(along.x));
        let scaled = |v: i128| N::of(v).times(w);
        let mut inside = false;
        for side in &self.sides {
            let (yc, ye) = (scaled(side.yc), scaled(side.ye));
            let s = side.s;
            let o = p[0]
                .times(s[0])
                .plus(p[1].times(s[1]))
                .plus(p[2].times(s[2]))
                .minus(scaled(side.k));
            let (above_c, above_e) = (
                yc.compare(&py) == std::cmp::Ordering::Greater,
                ye.compare(&py) == std::cmp::Ordering::Greater,
            );
            if o.signum() == 0 {
                // On the side's line: on the boundary when between its ends.
                let (lo, hi) = if yc.compare(&ye).is_le() {
                    (yc, ye)
                } else {
                    (ye, yc)
                };
                let within_y = lo.compare(&py).is_le() && py.compare(&hi).is_le();
                let within = if side.yc == side.ye {
                    let (xc, xe) = (scaled(side.xc), scaled(side.xe));
                    let (lo, hi) = if xc.compare(&xe).is_le() {
                        (xc, xe)
                    } else {
                        (xe, xc)
                    };
                    within_y && lo.compare(&px).is_le() && px.compare(&hi).is_le()
                } else {
                    within_y
                };
                if within {
                    return Place::Boundary;
                }
            }
            if above_c != above_e && (side.ye > side.yc) == (o.signum() > 0) {
                inside = !inside;
            }
        }
        if inside {
            Place::Inside
        } else {
            Place::Outside
        }
    }

    /// Where a sample point lies against the shape.
    pub(super) fn locate_sample(&self, along: &Along, p: &Sample) -> Place {
        match p {
            Sample::Small(p, w) => self.locate(along, *p, *w),
            Sample::Big(p, w) => self.locate(along, *p, *w),
        }
    }

    /// The places along a→b, from `lo` to `hi`, where the edge meets the shape's boundary on
    /// paper, added to `out`. `ab` is d × (b − a), not zero.
    pub(super) fn crossings(
        &self,
        along: &Along,
        a: V,
        b: V,
        ab: [i128; 3],
        (lo, hi): (Ratio, Ratio),
        out: &mut Vec<Ratio>,
    ) {
        let du = dot(along.u.map(i128::from), minus(b, a));
        let dx = dot(along.x.map(i128::from), minus(b, a));
        let param = |c: V| {
            if du != 0 {
                Ratio::new(dot(along.u.map(i128::from), minus(c, a)), du)
            } else {
                Ratio::new(dot(along.x.map(i128::from), minus(c, a)), dx)
            }
        };
        let mut push = |t: Ratio| {
            if !t.less(&lo) && !hi.less(&t) {
                out.push(t);
            }
        };
        for side in &self.sides {
            let (c, e) = (side.c, side.e);
            let (oc, oe) = (dot(ab, minus(c, a)), dot(ab, minus(e, a)));
            if (oc > 0 && oe > 0) || (oc < 0 && oe < 0) {
                continue;
            }
            if oc == 0 && oe == 0 {
                push(param(c));
                push(param(e));
                continue;
            }
            let s = side.s;
            let (oa, ob) = (dot(s, a) - side.k, dot(s, b) - side.k);
            if (oa > 0 && ob > 0) || (oa < 0 && ob < 0) || oa == ob {
                continue;
            }
            push(Ratio::new(oa, oa - ob));
        }
    }
}

/// A point of the building given as whole numbers over a positive whole number, `p / w`: a place
/// along an edge, in 128 bits when it fits, else in [`Wide`].
#[derive(Clone, Copy, Debug)]
pub(super) enum Sample {
    Small([i128; 3], i128),
    Big([Wide; 3], i128),
}

impl Sample {
    /// The point at `t` along a→b.
    pub(super) fn at(a: V, b: V, t: &Ratio) -> Sample {
        let p = [0, 1, 2].map(|i| {
            Wide::product(t.d, i128::from(a[i])).plus(Wide::product(t.n, i128::from(b[i] - a[i])))
        });
        Sample::Big(p, t.d)
    }

    /// Which side of the plane `normal · p = level` it lies: the sign.
    pub(super) fn side(&self, normal: &[i128; 3], level: i128) -> i32 {
        let (p, w) = match self {
            Sample::Small(p, w) => (p.map(Wide::of), *w),
            Sample::Big(p, w) => (*p, *w),
        };
        let mut sum = Wide::product(level, w).negated();
        for k in 0..3 {
            sum = sum.plus(p[k].times(normal[k]));
        }
        sum.signum()
    }

    /// Whether it lies strictly inside the box from `lo` to `hi`.
    pub(super) fn within(&self, lo: V, hi: V) -> bool {
        (0..3).all(|k| {
            let (p, w) = match self {
                Sample::Small(p, w) => (Wide::of(p[k]), *w),
                Sample::Big(p, w) => (p[k], *w),
            };
            Wide::product(i128::from(lo[k]), w).compare(&p) == std::cmp::Ordering::Less
                && p.compare(&Wide::product(i128::from(hi[k]), w)) == std::cmp::Ordering::Less
        })
    }
}

/// A point strictly between two places along a→b, for testing what holds between them: a place
/// of 20 binary digits when one falls between them, so the test stays in 128 bits, else the
/// mediant of the two.
pub(super) fn between(a: V, b: V, t0: &Ratio, t1: &Ratio) -> Sample {
    const W: i128 = 1 << 20;
    let m = (t0.approx() + t1.approx()) * 0.5;
    let k = libm::round(m * W as f64) as i128;
    let s = Ratio::new(k, W);
    if t0.less(&s) && s.less(t1) {
        let p = [0, 1, 2].map(|i| W * i128::from(a[i]) + k * i128::from(b[i] - a[i]));
        return Sample::Small(p, W);
    }
    Sample::at(a, b, &t0.mediant(t1))
}

/// Where a point strictly between two places along a→b lies against the shape.
pub(super) fn locate_between(
    shape: &Shape,
    along: &Along,
    a: V,
    b: V,
    t0: &Ratio,
    t1: &Ratio,
) -> Place {
    shape.locate_sample(along, &between(a, b, t0, t1))
}

// ---- The view -----------------------------------------------------------------------------------

/// How the camera turns the building onto paper. The answer's numbers come from `right`, `up` and
/// `toward`, unit vectors in the building, as before; every decision about what hides what is
/// made looking along `along.d`, the same direction as whole numbers.
pub(super) struct View {
    pub(super) right: F3,
    pub(super) up: F3,
    pub(super) toward: F3,
    /// The depth of the eye along `toward`, micrometres from the building's zero.
    pub(super) eye: f64,
    pub(super) along: Along,
}

impl View {
    pub(super) fn new(camera: &Camera) -> View {
        let toward = unit(wide3(camera.direction)).unwrap_or([0.0, 0.0, -1.0]);
        let right = unit(fcross(toward, wide3(camera.up)))
            .or_else(|| unit(fcross(toward, [0.0, 1.0, 0.0])))
            .or_else(|| unit(fcross(toward, [0.0, 0.0, 1.0])))
            .unwrap_or([1.0, 0.0, 0.0]);
        let up = fcross(right, toward);
        let position = wide3(camera.position).map(|m| libm::round(m * MICROMETRES_PER_METRE));
        let eye = fdot(position, toward);
        let d = toward.map(|v| libm::round(v * DIRECTION_STEPS) as i128);
        let d = shortest(d);
        let d = if d == [0; 3] { [0, 0, -1] } else { small(d) };
        View {
            right,
            up,
            toward,
            eye,
            along: Along::new(d),
        }
    }

    /// A point of the building, in micrometres from its zero, on paper: x, y and depth.
    pub(super) fn paper(&self, p: F3) -> F3 {
        [fdot(p, self.right), fdot(p, self.up), fdot(p, self.toward)]
    }

    pub(super) fn vector(&self, v: F3) -> F3 {
        [fdot(v, self.right), fdot(v, self.up), fdot(v, self.toward)]
    }

    /// Where a point lies in the index of boxes on paper, and its depth, as doubles: the exact
    /// projection along `along`, rounded once.
    pub(super) fn index(&self, p: V) -> [f64; 3] {
        let a = &self.along;
        [
            dot(a.x.map(i128::from), p) as f64,
            dot(a.u.map(i128::from), p) as f64,
            dot(a.d.map(i128::from), p) as f64,
        ]
    }
}

// ---- Names ----------------------------------------------------------------------------------------

/// Names the scene uses, each given a number in byte order, so numbers sort as the names do.
pub(super) struct Names {
    pub(super) parts: Vec<String>,
    materials: Vec<String>,
}

impl Names {
    pub(super) fn new(scene: &LineScene) -> Names {
        let mut parts: Vec<String> = scene
            .faces
            .iter()
            .map(|f| f.part.clone())
            .chain(scene.curves.iter().map(|c| c.part.clone()))
            .collect();
        parts.sort();
        parts.dedup();
        let mut materials: Vec<String> = scene
            .faces
            .iter()
            .filter_map(|f| f.material.clone())
            .collect();
        materials.sort();
        materials.dedup();
        Names { parts, materials }
    }

    pub(super) fn part(&self, id: &str) -> u32 {
        self.parts
            .binary_search_by(|p| p.as_str().cmp(id))
            .unwrap_or(0) as u32
    }

    pub(super) fn material(&self, name: Option<&str>) -> Option<u32> {
        let name = name?;
        self.materials
            .binary_search_by(|m| m.as_str().cmp(name))
            .ok()
            .map(|i| i as u32)
    }
}

/// Metres a part is lifted by, in an exploded view, as whole micrometres.
pub(super) fn lifted(ask: &LineAsk, part: &str) -> Answer<i64> {
    match ask.lift.get(part) {
        None => Ok(0),
        Some(&m) if !m.is_finite() => Err(not_finite(part)),
        Some(&m) => micrometres(m).ok_or_else(|| not_finite(part)),
    }
}

/// Where the drawing's middle is, in whole micrometres from the building's zero: the middle of
/// the box around every point, lifted, so the tests work on small numbers wherever the building
/// stands.
pub(super) fn middle(scene: &LineScene, ask: &LineAsk) -> Answer<V> {
    let mut lo = [i64::MAX; 3];
    let mut hi = [i64::MIN; 3];
    let mut take = |p: V| {
        for k in 0..3 {
            lo[k] = lo[k].min(p[k]);
            hi[k] = hi[k].max(p[k]);
        }
    };
    for face in &scene.faces {
        let lift = lifted(ask, &face.part)?;
        for p in face.rings.iter().flatten() {
            take([p[0], p[1], p[2].saturating_add(lift)]);
        }
    }
    for curve in &scene.curves {
        let lift = lifted(ask, &curve.part)?;
        let c = curve.centre;
        take([c[0], c[1], c[2].saturating_add(lift)]);
    }
    if lo[0] > hi[0] {
        return Ok([0; 3]);
    }
    // Halved by a shift, which rounds down, so moving the building by any whole number of
    // micrometres moves its middle by as many, and every test that follows sees the same numbers.
    Ok([0, 1, 2].map(|k| ((i128::from(lo[k]) + i128::from(hi[k])) >> 1) as i64))
}

/// A point of the scene, lifted and moved to the drawing's middle; refused past the reach.
pub(super) fn centred(p: V, lift: i64, middle: V, part: &str) -> Answer<V> {
    let q = [
        i128::from(p[0]) - i128::from(middle[0]),
        i128::from(p[1]) - i128::from(middle[1]),
        i128::from(p[2]) + i128::from(lift) - i128::from(middle[2]),
    ];
    if q.iter().any(|v| v.abs() > i128::from(REACH)) {
        return Err(too_large(part));
    }
    Ok(q.map(|v| v as i64))
}

// ---- The section's plane ------------------------------------------------------------------------

/// A section's plane: what lies where `distance` is negative is removed. Its normal is whole
/// numbers: a unit axis when the plane is square to one, else the direction at 2^24 steps.
pub(super) struct Plane {
    pub(super) normal: V,
    pub(super) offset: i128,
    pub(super) float_normal: F3,
}

impl Plane {
    pub(super) fn new(cut: &grid_scene::Cut, middle: V) -> Option<Plane> {
        let toward = wide3(cut.toward);
        let float_normal = unit(toward)?;
        let normal = toward.map(|v| libm::round(v * DIRECTION_STEPS) as i128);
        let normal = shortest(normal);
        let normal = small(normal);
        let normal = if normal.iter().all(|&v| v == 0) {
            return None;
        } else if toward.iter().filter(|&&v| v != 0.0).count() == 1 {
            normal.map(|v| v.signum())
        } else {
            normal
        };
        let point = wide3(cut.point).map(|m| libm::round(m * MICROMETRES_PER_METRE) as i64);
        let offset = dot(normal.map(i128::from), minus(point, middle));
        Some(Plane {
            normal,
            offset,
            float_normal,
        })
    }

    pub(super) fn distance(&self, p: V) -> i128 {
        dot(self.normal.map(i128::from), p) - self.offset
    }

    /// Where the plane meets a→b (at distances da and db, of opposite signs), rounded to whole
    /// micrometres of the building, halves to even.
    pub(super) fn meet(&self, a: V, b: V, da: i128, db: i128, middle: V) -> V {
        meet(a, b, da, db, middle)
    }
}

// ---- Faces ----------------------------------------------------------------------------------------

/// A face of the scene as the pass uses it: lifted, moved to the drawing's middle and cut by the
/// section's plane if it crosses it.
pub(super) struct Face {
    pub(super) part: u32,
    pub(super) material: Option<u32>,
    pub(super) glass: bool,
    pub(super) rings: Vec<Vec<V>>,
    /// Its rings before the section's plane cut it, when it did: where parts touch is a fact of
    /// the building, not of the view.
    pub(super) whole: Option<Vec<Vec<V>>>,
    /// For each point of each ring: whether the section's plane made it, so an edge between two
    /// such points is part of a cut line, drawn once as one.
    pub(super) on_cut: Vec<Vec<bool>>,
    /// Its plane, `normal · p = level`: exact, from three of its own points, the normal turned
    /// as its outer ring runs.
    pub(super) normal: [i128; 3],
    pub(super) level: i128,
    /// Its plane in lowest terms, whichever way it faces, and whether it faces the other way.
    pub(super) plane: ([i128; 3], i128),
    pub(super) flipped: bool,
    /// 1 when it faces the eye, −1 when it faces away, 0 when seen edge-on.
    pub(super) eye_side: i32,
    /// For each ring: whether the face lies to its left as it runs, seen from the normal's side.
    pub(super) inside_left: Vec<bool>,
    /// Its unit normal, for the angle at a crease.
    pub(super) unit_normal: F3,
    /// Its outline seen along the view.
    pub(super) shape: Shape,
    /// Its box in the index on paper, and its least and most depth there.
    pub(super) bounds: [f64; 4],
    pub(super) near: f64,
    /// Whether it is a section's cut through a closed part: it only hides what lies behind it,
    /// its sides being the part's cut lines.
    pub(super) cap: bool,
}

impl Face {
    /// Which side of the face's plane p lies, the eye's side positive: exact.
    pub(super) fn toward_eye(&self, p: V) -> i128 {
        (dot(self.normal, p) - self.level) * i128::from(self.eye_side)
    }

    /// Whether p lies in the face's plane.
    pub(super) fn holds(&self, p: V) -> bool {
        dot(self.normal, p) == self.level
    }
}

fn newell(ring: &[V]) -> F3 {
    let mut n = [0.0; 3];
    for (i, a) in ring.iter().enumerate() {
        let b = ring[(i + 1) % ring.len()];
        let (a, b) = (a.map(|v| v as f64), b.map(|v| v as f64));
        n[0] += (a[1] - b[1]) * (a[2] + b[2]);
        n[1] += (a[2] - b[2]) * (a[0] + b[0]);
        n[2] += (a[0] - b[0]) * (a[1] + b[1]);
    }
    n
}

/// Three points of the ring that span its plane: the first, the farthest from it, and the one
/// farthest from the line through those two.
fn spanning(ring: &[V]) -> Option<[V; 3]> {
    let a = *ring.first()?;
    let far = |p: &V| {
        let d = minus(*p, a).map(|v| v as f64);
        fdot(d, d)
    };
    let b = *ring.iter().max_by(|p, q| far(p).total_cmp(&far(q)))?;
    let ab = minus(b, a);
    let off = |p: &V| {
        let c = cross(ab, minus(*p, a)).map(|v| v as f64);
        fdot(c, c)
    };
    let c = *ring.iter().max_by(|p, q| off(p).total_cmp(&off(q)))?;
    (cross(ab, minus(c, a)) != [0; 3]).then_some([a, b, c])
}

/// Consecutive repeats dropped, the ring closed on itself.
fn tidy(ring: Vec<V>, on: Vec<bool>) -> (Vec<V>, Vec<bool>) {
    let mut points: Vec<V> = Vec::with_capacity(ring.len());
    let mut flags: Vec<bool> = Vec::with_capacity(ring.len());
    for (p, f) in ring.into_iter().zip(on) {
        if points.last() == Some(&p) {
            let last = flags.len() - 1;
            flags[last] = flags[last] || f;
            continue;
        }
        points.push(p);
        flags.push(f);
    }
    while points.len() > 1 && points.first() == points.last() {
        points.pop();
        flags.pop();
    }
    (points, flags)
}

/// The ring cut by the plane: what lies on the far side of it, with the points it adds, one plane
/// of I. E. Sutherland and G. W. Hodgman, "Reentrant polygon clipping" (1974).
fn clip(ring: &[V], distances: &[i128], plane: &Plane, middle: V) -> (Vec<V>, Vec<bool>) {
    let mut kept = Vec::with_capacity(ring.len() + 2);
    let mut on = Vec::with_capacity(ring.len() + 2);
    for i in 0..ring.len() {
        let j = (i + 1) % ring.len();
        let (a, b, da, db) = (ring[i], ring[j], distances[i], distances[j]);
        if da >= 0 {
            kept.push(a);
            on.push(da == 0);
        }
        if (da > 0 && db < 0) || (da < 0 && db > 0) {
            kept.push(plane.meet(a, b, da, db, middle));
            on.push(true);
        }
    }
    tidy(kept, on)
}

/// A cut line: where the plane goes through a face, as a stretch, with what it needs to know of
/// the face it came from: its part, material and plane, the way it runs on into what is kept, and
/// the face itself when any of it is left beyond the plane.
pub(super) struct CutLine {
    pub(super) a: V,
    pub(super) b: V,
    pub(super) part: u32,
    pub(super) material: Option<u32>,
    pub(super) plane: ([i128; 3], i128),
    pub(super) flipped: bool,
    pub(super) inward: [i128; 3],
    pub(super) face: Option<u32>,
}

/// The stretches where a plane goes through a face, the face's points lying at `distances` from
/// it: its rings' crossings, along the line the two planes share (`along`, any way it points),
/// taken in pairs. A point on the plane counts with the far side, so a ring that only touches the
/// plane adds nothing. The points are rounded to the micrometre ([`meet`]).
pub(super) fn across(
    rings: &[Vec<V>],
    distances: &[Vec<i128>],
    along: F3,
    middle: V,
) -> Vec<(V, V)> {
    let mut points: Vec<V> = Vec::new();
    for (ring, ds) in rings.iter().zip(distances) {
        for i in 0..ring.len() {
            let j = (i + 1) % ring.len();
            let (a, b, da, db) = (ring[i], ring[j], ds[i], ds[j]);
            if (da >= 0) != (db >= 0) {
                points.push(if da == 0 {
                    a
                } else if db == 0 {
                    b
                } else {
                    meet(a, b, da, db, middle)
                });
            }
        }
    }
    let key = |p: &V| fdot(along, p.map(|v| v as f64));
    points.sort_by(|p, q| key(p).total_cmp(&key(q)).then(p.cmp(q)));
    points
        .as_chunks::<2>()
        .0
        .iter()
        .filter(|[p, q]| p != q)
        .map(|&[p, q]| (p, q))
        .collect()
}

/// A ring as it is wherever it starts: turned to start at its least point.
fn started(ring: &[V]) -> Vec<V> {
    let first = (0..ring.len()).min_by_key(|&i| ring[i]).unwrap_or(0);
    ring[first..]
        .iter()
        .chain(&ring[..first])
        .copied()
        .collect()
}

/// The face of a section's cut through a closed part: in the plane, facing the eye's side, its
/// sides the part's cut lines. It hides what lies behind the cut, inside the part.
fn cap(part: u32, sides: Vec<(V, V)>, plane: &Plane, view: &View) -> Face {
    let normal = plane.normal.map(|v| -i128::from(v));
    let level = -plane.offset;
    let (key, flipped) = lowest(normal);
    let toward_d = dot(normal, view.along.d);
    let mut bounds = [
        f64::INFINITY,
        f64::INFINITY,
        f64::NEG_INFINITY,
        f64::NEG_INFINITY,
    ];
    let mut near = f64::INFINITY;
    for &p in sides.iter().flat_map(|(a, b)| [a, b]) {
        let [x, y, z] = view.index(p);
        bounds = [
            bounds[0].min(x),
            bounds[1].min(y),
            bounds[2].max(x),
            bounds[3].max(y),
        ];
        near = near.min(z);
    }
    Face {
        part,
        material: None,
        glass: false,
        rings: Vec::new(),
        whole: None,
        on_cut: Vec::new(),
        normal,
        level,
        plane: (key, if flipped { -level } else { level }),
        flipped,
        eye_side: -(toward_d.signum() as i32),
        inside_left: Vec::new(),
        unit_normal: plane.float_normal.map(|v| -v),
        shape: Shape::of_sides(sides, &view.along),
        bounds,
        near,
        cap: true,
    }
}

/// The scene's faces as the pass uses them, the cut lines, and the parts that are closed solids.
/// A face given twice in one part is taken once.
pub(super) fn make_faces(
    scene: &LineScene,
    ask: &LineAsk,
    view: &View,
    plane: Option<&Plane>,
    names: &Names,
    middle: V,
) -> Answer<(Vec<Face>, Vec<CutLine>, Bodies)> {
    let mut faces = Vec::with_capacity(scene.faces.len());
    let mut cuts = Vec::new();
    // Where a face the plane leaves out lies along the plane: a side of its part's cut, not drawn.
    let mut along_plane: Vec<(u32, V, V)> = Vec::new();
    let mut shells: Vec<Shell> = Vec::new();
    let mut given: BTreeSet<(u32, Vec<Vec<V>>)> = BTreeSet::new();
    let d = view.along.d.map(i128::from);
    for face in &scene.faces {
        let part = names.part(&face.part);
        let lift = lifted(ask, &face.part)?;
        let mut rings: Vec<Vec<V>> = Vec::with_capacity(face.rings.len());
        for ring in &face.rings {
            let mut r = Vec::with_capacity(ring.len());
            for &p in ring {
                r.push(centred(p, lift, middle, &face.part)?);
            }
            rings.push(r);
        }
        let Some(span) = rings.first().and_then(|outer| spanning(outer)) else {
            continue;
        };
        if !given.insert((part, rings.iter().map(|r| started(r)).collect())) {
            continue;
        }
        let newell_outer = newell(&rings[0]);
        let [a, b, c] = span;
        let mut normal = cross(minus(b, a), minus(c, a));
        if fdot(normal.map(|v| v as f64), newell_outer) < 0.0 {
            normal = normal.map(|v| -v);
        }
        let level = dot(normal, a);
        let inside_left: Vec<bool> = rings
            .iter()
            .enumerate()
            .map(|(i, ring)| i == 0 || fdot(newell(ring), newell_outer) < 0.0)
            .collect();
        let (key, flipped) = lowest(normal);
        let plane_key = (key, dot(key, a));
        let unit_normal = unit(normal.map(|v| v as f64)).unwrap_or([0.0, 0.0, 1.0]);
        let toward_d = normal[0] * d[0] + normal[1] * d[1] + normal[2] * d[2];
        let eye_side = -(toward_d.signum() as i32);
        let glass = face.kind == "glass";
        if !glass {
            shells.push(Shell {
                part,
                rings: rings.clone(),
                normal,
                level,
            });
        }

        let untouched = |rings: Vec<Vec<V>>| {
            let on = rings.iter().map(|r| vec![false; r.len()]).collect();
            (rings, on)
        };
        let mut whole = None;
        let (rings, on_cut, inside_left) = match plane {
            None => {
                let (r, o) = untouched(rings);
                (r, o, inside_left)
            }
            Some(plane) => {
                let distances: Vec<Vec<i128>> = rings
                    .iter()
                    .map(|r| r.iter().map(|&p| plane.distance(p)).collect())
                    .collect();
                let before = distances.iter().flatten().any(|&v| v < 0);
                let beyond = distances.iter().flatten().any(|&v| v > 0);
                if !before {
                    let (r, o) = untouched(rings);
                    (r, o, inside_left)
                } else if !beyond {
                    if !glass {
                        let line = fcross(plane.float_normal, unit_normal);
                        for (p, q) in across(&rings, &distances, line, middle) {
                            along_plane.push((part, p, q));
                        }
                    }
                    continue;
                } else {
                    let material = names.material(face.material.as_deref());
                    let first = cuts.len();
                    let line = fcross(plane.float_normal, unit_normal);
                    for (p, q) in across(&rings, &distances, line, middle) {
                        // The face runs on from its cut line into what is kept.
                        let mut inward = cross_wide(normal, minus(q, p));
                        if dot_sign(inward, plane.normal.map(i128::from)) < 0 {
                            inward = inward.map(|v| -v);
                        }
                        cuts.push(CutLine {
                            a: p,
                            b: q,
                            part,
                            material,
                            plane: plane_key,
                            flipped,
                            inward,
                            face: Some(faces.len() as u32),
                        });
                    }
                    whole = Some(rings.clone());
                    let mut kept = Vec::new();
                    let mut on = Vec::new();
                    let mut left = Vec::new();
                    for (i, (ring, ds)) in rings.iter().zip(&distances).enumerate() {
                        let (r, o) = clip(ring, ds, plane, middle);
                        if r.len() >= 3 {
                            kept.push(r);
                            on.push(o);
                            left.push(inside_left[i]);
                        } else if i == 0 {
                            break;
                        }
                    }
                    if kept.is_empty() {
                        // Nothing is left beyond the plane but its cut lines.
                        for cut in &mut cuts[first..] {
                            cut.face = None;
                        }
                        continue;
                    }
                    (kept, on, left)
                }
            }
        };
        let mut bounds = [
            f64::INFINITY,
            f64::INFINITY,
            f64::NEG_INFINITY,
            f64::NEG_INFINITY,
        ];
        let mut near = f64::INFINITY;
        for &p in rings.iter().flatten() {
            let [x, y, z] = view.index(p);
            bounds = [
                bounds[0].min(x),
                bounds[1].min(y),
                bounds[2].max(x),
                bounds[3].max(y),
            ];
            near = near.min(z);
        }
        let shape = Shape::new(&rings, &view.along);
        faces.push(Face {
            part,
            material: names.material(face.material.as_deref()),
            glass,
            rings,
            whole,
            on_cut,
            normal,
            level,
            plane: plane_key,
            flipped,
            eye_side,
            inside_left,
            unit_normal,
            shape,
            bounds,
            near,
            cap: false,
        });
    }
    let bodies = Bodies::new(shells);
    if let Some(plane) = plane {
        // A closed part the plane goes through is closed again by its cut: its cut lines round
        // a face in the plane, which hides what lies behind it.
        // An edge of a face left out that lies in the plane closes it too: where the part runs
        // across the plane with a corner in it, that edge is the cut's side. Where the part only
        // touches the plane along an edge, two of its faces give that edge, and it cancels.
        let mut sides: BTreeMap<u32, Vec<(V, V)>> = BTreeMap::new();
        let all = cuts
            .iter()
            .map(|cut| (cut.part, cut.a, cut.b))
            .chain(along_plane);
        for (part, a, b) in all {
            if bodies.closed(part) {
                sides.entry(part).or_default().push((a, b));
            }
        }
        for (part, sides) in sides {
            faces.push(cap(part, sides, plane, view));
        }
    }
    Ok((faces, cuts, bodies))
}
