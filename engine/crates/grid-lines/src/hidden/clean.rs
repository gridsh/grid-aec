//! Cleaning up where parts meet, in 3D and exactly.
//!
//! Grid's parts touch: a wall stands on a slab, one wall runs into another, a frame sits in its
//! reveal. Where an edge of one part lies strictly inside the face of another, what is drawn there
//! depends on which way the edge's own faces run on from it:
//!
//! - in the face's plane, facing it: the two parts are pressed together, inside the building, and
//!   nothing is drawn (a cut line between two parts of different materials stays, as a border);
//! - in the face's plane, facing the same way: the plane is one surface, and the edge is left out,
//!   or drawn as a change of material;
//! - into the other part, when that part is a closed solid: inside it, so not counted;
//! - out of the face (a wall's foot on a floor, a wall's end on the wall it meets): the surface
//!   turns there, and the edge is the line where the two parts cross.
//!
//! Every test is a whole-number one: whether the edge's ends lie in the face's plane, where it
//! runs inside the face's outline, seen square to that plane, and which side of the plane each of
//! its faces runs to.

use super::body::Bodies;
use super::edges::Segment;
use super::exact::{Ratio, V, dot, dot_sign, sort_places};
use super::solid::{Along, Face, Place, Sample, Shape, View, between};
use super::visible::{Grid, Seen, box_of};
use grid_scene::LineShow;
use std::collections::BTreeMap;

/// What a face that a stretch lies on makes of it.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Verdict {
    /// Inside the building: not drawn.
    Gone,
    /// Drawn as this kind instead.
    Kind(u8),
    /// Where two parts cross: drawn as such, the face never hiding it.
    Crossing,
}

/// The faces' outlines seen square to their own planes, made when first asked for.
struct Flat {
    shapes: BTreeMap<u32, (Shape, Along)>,
}

impl Flat {
    fn get(&mut self, faces: &[Face], f: u32) -> &(Shape, Along) {
        self.shapes.entry(f).or_insert_with(|| {
            let face = &faces[f as usize];
            let n = face.normal;
            let k = (0..3)
                .max_by_key(|&k| (n[k].unsigned_abs(), 3 - k))
                .unwrap_or(2);
            let along = Along::axis(k);
            let rings = face.whole.as_ref().unwrap_or(&face.rings);
            (Shape::new(rings, &along), along)
        })
    }
}

/// The faces by the plane they lie in, so the faces a segment lies on are found by its ends
/// alone. A building has few directions of plane; when a drawing has many (curved surfaces made
/// of facets), the faces near the segment on paper are asked instead.
struct Planes {
    normals: Vec<[i128; 3]>,
    faces: BTreeMap<([i128; 3], i128), Vec<Boxed>>,
}

/// A face and the corners of its box in the building.
type Boxed = (u32, [V; 2]);

/// The most directions of plane looked up one by one.
const MOST_NORMALS: usize = 64;

impl Planes {
    fn new(faces: &[Face]) -> Option<Planes> {
        let mut planes = Planes {
            normals: Vec::new(),
            faces: BTreeMap::new(),
        };
        for (f, face) in faces.iter().enumerate() {
            if face.glass || face.cap {
                continue;
            }
            if !planes.normals.contains(&face.plane.0) {
                if planes.normals.len() == MOST_NORMALS {
                    return None;
                }
                planes.normals.push(face.plane.0);
            }
            let mut lo = [i64::MAX; 3];
            let mut hi = [i64::MIN; 3];
            for p in face.whole.as_ref().unwrap_or(&face.rings).iter().flatten() {
                for k in 0..3 {
                    lo[k] = lo[k].min(p[k]);
                    hi[k] = hi[k].max(p[k]);
                }
            }
            planes
                .faces
                .entry(face.plane)
                .or_default()
                .push((f as u32, [lo, hi]));
        }
        Some(planes)
    }

    fn holding(&self, a: V, b: V, out: &mut Vec<u32>) {
        out.clear();
        for &n in &self.normals {
            let offset = dot(n, a);
            if dot(n, b) == offset
                && let Some(list) = self.faces.get(&(n, offset))
            {
                out.extend(list.iter().filter_map(|(f, [lo, hi])| {
                    (0..3)
                        .all(|k| a[k].min(b[k]) <= hi[k] && a[k].max(b[k]) >= lo[k])
                        .then_some(*f)
                }));
            }
        }
    }
}

/// Each segment with what the faces it lies on make of it: stretches inside contacts dropped,
/// others renamed.
pub(super) fn settle(
    segments: Vec<Segment>,
    faces: &[Face],
    view: &View,
    grid: &Grid,
    bodies: &Bodies,
) -> Vec<Segment> {
    let mut flat = Flat {
        shapes: BTreeMap::new(),
    };
    let mut seen = Seen::new(faces.len());
    let mut near = Vec::new();
    let planes = Planes::new(faces);
    let mut out = Vec::with_capacity(segments.len());
    for segment in segments {
        // Glazing, a curve's outline and a crossing know of no face they run on from.
        if segment.kind == LineShow::Glazing || segment.sources.is_empty() {
            out.push(segment);
            continue;
        }
        match &planes {
            Some(planes) => planes.holding(segment.a, segment.b, &mut near),
            None => {
                let (bounds, _) = box_of(view, segment.a, segment.b);
                grid.near(bounds, &mut seen, &mut near);
            }
        }
        let mut on: Vec<u32> = near
            .iter()
            .copied()
            .filter(|&g| {
                let face = &faces[g as usize];
                !face.glass
                    && !face.cap
                    && face.part != segment.part
                    && !segment.owners.contains(&g)
                    && face.holds(segment.a)
                    && face.holds(segment.b)
            })
            .collect();
        if on.is_empty() {
            out.push(segment);
            continue;
        }
        on.sort_unstable();
        let mut breaks = vec![segment.from, segment.to];
        for &g in &on {
            let (shape, along) = flat.get(faces, g);
            let ab = super::exact::cross(along.d, super::exact::minus(segment.b, segment.a));
            if ab == [0; 3] {
                continue;
            }
            shape.crossings(
                along,
                segment.a,
                segment.b,
                ab,
                (segment.from, segment.to),
                &mut breaks,
            );
        }
        sort_places(&mut breaks);
        let mut pieces: Vec<(Ratio, Ratio, Option<Verdict>, Vec<u32>)> = Vec::new();
        for w in breaks.windows(2) {
            let (t0, t1) = (w[0], w[1]);
            let mut verdict: Option<Verdict> = None;
            let mut crossed: Vec<u32> = Vec::new();
            let sample = between(segment.a, segment.b, &t0, &t1);
            for &g in &on {
                let (shape, along) = flat.get(faces, g);
                if shape.locate_sample(along, &sample) != Place::Inside {
                    continue;
                }
                let v = judge(&segment, &faces[g as usize], &sample, bodies);
                if v == Some(Verdict::Crossing) {
                    crossed.push(g);
                }
                verdict = match (verdict, v) {
                    (Some(old), Some(new)) => Some(old.min(new)),
                    (old, new) => old.or(new),
                };
            }
            match pieces.last_mut() {
                Some(last) if last.2 == verdict && last.3 == crossed => last.1 = t1,
                _ => pieces.push((t0, t1, verdict, crossed)),
            }
        }
        for (t0, t1, verdict, crossed) in pieces {
            let mut piece = segment.clone();
            piece.from = t0;
            piece.to = t1;
            match verdict {
                Some(Verdict::Gone) => continue,
                Some(Verdict::Kind(k)) => piece.kind = kind_of(k),
                Some(Verdict::Crossing) => {
                    piece.kind = LineShow::Crossing;
                    piece.owners.extend(crossed);
                    piece.owners.sort_unstable();
                    piece.owners.dedup();
                }
                None => {}
            }
            out.push(piece);
        }
    }
    out
}

fn kind_of(k: u8) -> LineShow {
    if k == 0 {
        LineShow::Border
    } else {
        LineShow::Material
    }
}

/// What face `g`, which the segment lies on, makes of it, where it lies strictly inside it, at
/// the sample point p.
fn judge(segment: &Segment, g: &Face, p: &Sample, bodies: &Bodies) -> Option<Verdict> {
    let (mut rising, mut flush, mut pressed) = (false, false, false);
    let (mut flush_same, mut pressed_same) = (true, true);
    // Which side of g's plane g's part lies on, when it is a closed solid: asked once, if needed.
    let mut inner: Option<Option<i32>> = None;
    for source in &segment.sources {
        let side = dot_sign(source.inward, g.normal);
        if side == 0 {
            if source.flipped == g.flipped {
                flush = true;
                flush_same &= source.material == g.material;
            } else {
                pressed = true;
                pressed_same &= source.material == g.material;
            }
            continue;
        }
        let inner = *inner.get_or_insert_with(|| bodies.inner_side(g.part, p, &g.normal, g.level));
        if inner != Some(side) {
            rising = true;
        }
    }
    if segment.kind == LineShow::Cut {
        // A cut line through two parts in contact: one solid when they are of one material, a
        // border between them when not. One that runs on in g's plane facing the same way, or
        // out of it, stays a cut line.
        return if rising || flush {
            None
        } else if pressed && !pressed_same {
            Some(Verdict::Kind(0))
        } else {
            Some(Verdict::Gone)
        };
    }
    if rising {
        Some(Verdict::Crossing)
    } else if flush && !flush_same {
        Some(Verdict::Kind(1))
    } else {
        Some(Verdict::Gone)
    }
}
