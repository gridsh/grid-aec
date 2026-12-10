//! Where faces of two parts pass through each other, away from any edge: the line where a wall
//! runs into the underside of the roof it carries, or a beam into a wall. No face has an edge
//! there, so the line is found from the two faces: the stretches where one face's plane goes
//! through the other face, kept where they lie inside the other face too.
//!
//! The planes of two faces meet in a line of the building whose points are fractions; its ends
//! are rounded to the micrometre, halves to even, as a section's cut points are. Everything after
//! that is exact. Rounding can move the line onto an outline: where two faces pass through each
//! other by less than a micrometre (a wall's corner rounded into the wall it meets), the line is
//! then on the edge the other part buries, so a stretch on either face's outline is kept too.
//! What of such a line lies inside a third part's solid is left out later, as for any edge.

use super::body::{Boxes, box_round, boxes_meet};
use super::edges::Segment;
use super::exact::{Ratio, V, cross, dot, minus, sort_places};
use super::solid::{Along, Face, Place, Shape, across, between, fcross, fdot};
use grid_scene::LineShow;
use std::cell::OnceCell;

/// Whether some of the distances are above zero and some below.
fn straddles(distances: &[Vec<i128>]) -> bool {
    let all = || distances.iter().flatten();
    all().any(|&v| v > 0) && all().any(|&v| v < 0)
}

/// A face's outline seen square to its own plane, along the axis it leans on most.
fn flat(face: &Face) -> (Shape, Along) {
    let n = face.normal;
    let k = (0..3)
        .max_by_key(|&k| (n[k].unsigned_abs(), 3 - k))
        .unwrap_or(2);
    let along = Along::axis(k);
    (Shape::new(&face.rings, &along), along)
}

/// The stretch of p→q from `t0` to `t1`, as a crossing of two faces' parts.
fn crossing(p: V, q: V, (t0, t1): (Ratio, Ratio), part: u32, owners: [u32; 2]) -> Segment {
    let mut segment = Segment::whole(p, q, LineShow::Crossing, part);
    let (from, to) = if segment.a == p {
        (t0, t1)
    } else {
        (Ratio::new(t1.d - t1.n, t1.d), Ratio::new(t0.d - t0.n, t0.d))
    };
    segment.from = from;
    segment.to = to;
    let mut owners = owners.to_vec();
    owners.sort_unstable();
    segment.owners = owners;
    segment
}

/// Every stretch where an opaque face of one part passes through an opaque face of another, at
/// an angle sharper than a crease's.
pub(super) fn junctions(faces: &[Face], crease: f64, middle: V) -> Vec<Segment> {
    let list: Vec<u32> = (0..faces.len() as u32)
        .filter(|&f| {
            let face = &faces[f as usize];
            !face.glass && !face.cap
        })
        .collect();
    let boxes: Vec<[V; 2]> = list
        .iter()
        .map(|&f| box_round(faces[f as usize].rings.iter().flatten()))
        .collect();
    let index = Boxes::new(&boxes);
    let flats: Vec<OnceCell<(Shape, Along)>> = (0..faces.len()).map(|_| OnceCell::new()).collect();
    let flat_of = |f: u32| flats[f as usize].get_or_init(|| flat(&faces[f as usize]));
    let mut near = Vec::new();
    let mut out = Vec::new();
    for (i, &f) in list.iter().enumerate() {
        index.near(boxes[i], &mut near);
        for &j in &near {
            if j as usize <= i || !boxes_meet(&boxes[i], &boxes[j as usize]) {
                continue;
            }
            let g = list[j as usize];
            let (one, other) = (&faces[f as usize], &faces[g as usize]);
            if one.part == other.part {
                continue;
            }
            let distances = |face: &Face, to: &Face| -> Vec<Vec<i128>> {
                face.rings
                    .iter()
                    .map(|r| r.iter().map(|&p| dot(to.normal, p) - to.level).collect())
                    .collect()
            };
            let (d_one, d_other) = (distances(one, other), distances(other, one));
            if !straddles(&d_one) || !straddles(&d_other) {
                continue;
            }
            if fdot(one.unit_normal, other.unit_normal).abs() >= crease {
                continue;
            }
            let line = fcross(one.unit_normal, other.unit_normal);
            let part = one.part.min(other.part);
            for (p, q) in across(&one.rings, &d_one, line, middle) {
                // Kept where it runs inside the first face, or on its outline.
                let (shape, along) = flat_of(f);
                if shape.locate_sample(along, &between(p, q, &Ratio::ZERO, &Ratio::ONE))
                    == Place::Outside
                {
                    continue;
                }
                // And inside the second, or on its outline.
                let (shape, along) = flat_of(g);
                let pq = cross(along.d, minus(q, p));
                if pq == [0; 3] {
                    continue;
                }
                let mut breaks = vec![Ratio::ZERO, Ratio::ONE];
                shape.crossings(along, p, q, pq, (Ratio::ZERO, Ratio::ONE), &mut breaks);
                sort_places(&mut breaks);
                let mut runs: Vec<(Ratio, Ratio)> = Vec::new();
                for w in breaks.windows(2) {
                    let (t0, t1) = (w[0], w[1]);
                    if shape.locate_sample(along, &between(p, q, &t0, &t1)) == Place::Outside {
                        continue;
                    }
                    match runs.last_mut() {
                        Some(last) if last.1.equal(&t0) => last.1 = t1,
                        _ => runs.push((t0, t1)),
                    }
                }
                for run in runs {
                    out.push(crossing(p, q, run, part, [f, g]));
                }
            }
        }
    }
    out
}
