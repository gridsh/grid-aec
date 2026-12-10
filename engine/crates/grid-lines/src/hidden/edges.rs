//! Every edge of every face, once, named by the faces that share it.
//!
//! Edges are gathered by the line of the building they lie on, found exactly from whole numbers,
//! and split wherever another edge on that line starts or ends. So a long edge of one face that
//! meets two shorter edges of its neighbours is drawn in three stretches, each named by the faces
//! on it, not left as three edges that overlap.

use super::exact::{Ratio, V, cross, cross_wide, dot, lowest, minus};
use super::solid::{CutLine, Face};
use grid_scene::LineShow;

/// A line of the building: its direction in lowest terms, turned to point forward, and its moment
/// p × direction, which every point on it shares.
pub(super) type LineKey = ([i64; 3], [i128; 3]);

/// The line through a and b, and whether a→b runs along its direction.
pub(super) fn line_of(a: V, b: V) -> (LineKey, bool) {
    let (d, turned) = lowest(minus(b, a).map(i128::from));
    let d = d.map(|v| v as i64);
    ((d, cross(a, d)), !turned)
}

/// What a stretch knows of a face it came from, for the clean-up: its plane, which way it faces,
/// its material, and the way it runs on from the stretch, square to it in its own plane.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Source {
    pub(super) plane: ([i128; 3], i128),
    pub(super) flipped: bool,
    pub(super) material: Option<u32>,
    pub(super) inward: [i128; 3],
}

/// A straight stretch that may be drawn: an edge or part of one, a cut line, or a curve's outline.
/// It runs from `from` to `to` along a→b, both whole-micrometre points, so every test on it stays
/// exact.
#[derive(Clone, Debug)]
pub(super) struct Segment {
    pub(super) a: V,
    pub(super) b: V,
    pub(super) from: Ratio,
    pub(super) to: Ratio,
    pub(super) kind: LineShow,
    pub(super) part: u32,
    /// The faces it lies on, which never hide it.
    pub(super) owners: Vec<u32>,
    pub(super) sources: Vec<Source>,
    pub(super) line: LineKey,
}

impl Segment {
    pub(super) fn whole(a: V, b: V, kind: LineShow, part: u32) -> Segment {
        let (line, forward) = line_of(a, b);
        let (a, b) = if forward { (a, b) } else { (b, a) };
        Segment {
            a,
            b,
            from: Ratio::ZERO,
            to: Ratio::ONE,
            kind,
            part,
            owners: Vec::new(),
            sources: Vec::new(),
            line,
        }
    }
}

/// What a stretch knows of a face whose side it lies on. Seen from the side its normal points
/// to, a face lies left of its outer ring's sides and right of its holes'.
fn source(face: &Face, claim: &Claim) -> Source {
    let turn = if claim.forward == face.inside_left[claim.ring as usize] {
        1
    } else {
        -1
    };
    Source {
        plane: face.plane,
        flipped: face.flipped,
        material: face.material,
        inward: cross_wide(face.normal, claim.line.0).map(|v| v * turn),
    }
}

/// One face's claim on a stretch of a line: where along it, and whether its ring runs that way.
struct Claim {
    line: LineKey,
    s0: i128,
    s1: i128,
    p0: V,
    p1: V,
    face: u32,
    ring: u32,
    forward: bool,
}

/// The side of the edge, on paper, where the face lies: 1 on one side, −1 on the other, 0 when
/// the face is seen edge-on. Exact: a face seen from its front runs its outer ring one way round,
/// seen from its back the other.
fn side_of(face: &Face, claim: &Claim) -> i32 {
    let left = if face.inside_left[claim.ring as usize] {
        1
    } else {
        -1
    };
    let run = if claim.forward { 1 } else { -1 };
    left * run * face.eye_side
}

/// The side of the edge, in the face's plane seen from its canonical side, where the face lies.
/// Two faces in one plane lie over each other near the edge when they are on the same side.
fn plane_side(face: &Face, claim: &Claim) -> bool {
    face.inside_left[claim.ring as usize] ^ !claim.forward ^ face.flipped
}

/// What the stretch is, from the faces on it, and the part it is drawn for, with the claims of
/// the faces that make it so; none when it is not drawn (faces of one part, in one plane, of one
/// material, or faces pressed against each other). Two faces in one plane, on the same side of
/// the edge and facing each other, are in contact: inside the building, they are left out first,
/// unless they are all there is, a sheet with a face either way.
fn classify<'a>(
    claims: &[&'a Claim],
    faces: &[Face],
    crease: f64,
) -> Option<(LineShow, u32, Vec<&'a Claim>)> {
    let mut opaque: Vec<&Claim> = Vec::with_capacity(claims.len());
    for &claim in claims {
        if !faces[claim.face as usize].glass && !opaque.iter().any(|c| c.face == claim.face) {
            opaque.push(claim);
        }
    }
    let face = |c: &&Claim| &faces[c.face as usize];
    let touching = opaque.iter().any(|c| {
        opaque.iter().any(|d| {
            let (g, h) = (face(c), face(d));
            g.plane == h.plane && g.flipped != h.flipped && plane_side(g, c) == plane_side(h, d)
        })
    });
    if touching {
        let all = opaque.clone();
        opaque.retain(|c| {
            !all.iter().any(|d| {
                let (g, h) = (face(c), face(d));
                g.plane == h.plane && g.flipped != h.flipped && plane_side(g, c) == plane_side(h, d)
            })
        });
        if opaque.is_empty() {
            let first = &faces[all[0].face as usize];
            let one = all.iter().all(|c| face(c).plane == first.plane);
            return one.then_some((LineShow::Outline, first.part, all));
        }
    }
    let Some(first) = opaque.first() else {
        return Some((
            LineShow::Glazing,
            faces[claims[0].face as usize].part,
            Vec::new(),
        ));
    };
    let f = &faces[first.face as usize];
    let kept = opaque.clone();
    if opaque.len() == 1 {
        return Some((LineShow::Outline, f.part, kept));
    }
    if opaque.iter().all(|c| face(c).plane == f.plane) {
        return if opaque.iter().any(|c| face(c).part != f.part) {
            Some((LineShow::Border, f.part, kept))
        } else if opaque.iter().any(|c| face(c).material != f.material) {
            Some((LineShow::Material, f.part, kept))
        } else {
            None
        };
    }
    let sides: Vec<i32> = opaque.iter().map(|c| side_of(face(c), c)).collect();
    if sides.contains(&0) || sides.iter().all(|&s| s == sides[0]) {
        return Some((LineShow::Outline, f.part, kept));
    }
    let mut sharp = false;
    for (i, c) in opaque.iter().enumerate() {
        for d in &opaque[i + 1..] {
            let (g, h) = (face(c), face(d));
            if g.plane != h.plane {
                let (m, n) = (g.unit_normal, h.unit_normal);
                let cos = (m[0] * n[0] + m[1] * n[1] + m[2] * n[2]).abs();
                sharp |= cos < crease;
            }
        }
    }
    if !sharp {
        return None;
    }
    let kind = if opaque.iter().all(|c| face(c).part == f.part) {
        LineShow::Crease
    } else {
        LineShow::Crossing
    };
    Some((kind, f.part, kept))
}

/// Every edge of every face, split where others on its line start or end, each stretch named.
/// An edge a section's plane made is left out: the cut line is drawn there instead.
pub(super) fn face_segments(faces: &[Face], crease: f64) -> Vec<Segment> {
    let mut claims: Vec<Claim> = Vec::new();
    for (f, face) in faces.iter().enumerate() {
        for (r, (ring, on)) in face.rings.iter().zip(&face.on_cut).enumerate() {
            let n = ring.len();
            for i in 0..n {
                let j = (i + 1) % n;
                let (a, b) = (ring[i], ring[j]);
                if (on[i] && on[j]) || a == b {
                    continue;
                }
                let (line, forward) = line_of(a, b);
                let (p0, p1) = if forward { (a, b) } else { (b, a) };
                let d = line.0.map(i128::from);
                claims.push(Claim {
                    line,
                    s0: dot(d, p0),
                    s1: dot(d, p1),
                    p0,
                    p1,
                    face: f as u32,
                    ring: r as u32,
                    forward,
                });
            }
        }
    }
    claims.sort_by(|x, y| {
        x.line
            .cmp(&y.line)
            .then(x.s0.cmp(&y.s0))
            .then(x.face.cmp(&y.face))
    });
    let mut out = Vec::new();
    let mut start = 0;
    while start < claims.len() {
        let mut end = start + 1;
        while end < claims.len() && claims[end].line == claims[start].line {
            end += 1;
        }
        on_one_line(&claims[start..end], faces, crease, &mut out);
        start = end;
    }
    out
}

/// The claims on one line, cut at every end any of them has, each piece named once.
fn on_one_line(claims: &[Claim], faces: &[Face], crease: f64, out: &mut Vec<Segment>) {
    let mut stops: Vec<(i128, V)> = claims
        .iter()
        .flat_map(|c| [(c.s0, c.p0), (c.s1, c.p1)])
        .collect();
    stops.sort_by_key(|x| x.0);
    stops.dedup_by(|x, y| x.0 == y.0);
    let mut active: Vec<usize> = Vec::new();
    let mut next = 0;
    let mut open: Option<Segment> = None;
    for w in stops.windows(2) {
        let ((s, p), (t, q)) = (w[0], w[1]);
        while next < claims.len() && claims[next].s0 <= s {
            active.push(next);
            next += 1;
        }
        active.retain(|&i| claims[i].s1 > s);
        let here: Vec<&Claim> = active
            .iter()
            .map(|&i| &claims[i])
            .filter(|c| c.s1 >= t)
            .collect();
        let named = if here.is_empty() {
            None
        } else {
            classify(&here, faces, crease)
        };
        let Some((kind, part, kept)) = named else {
            if let Some(segment) = open.take() {
                out.push(segment);
            }
            continue;
        };
        let mut owners: Vec<u32> = here.iter().map(|c| c.face).collect();
        owners.sort_unstable();
        owners.dedup();
        let mut kept: Vec<&Claim> = kept;
        kept.sort_by_key(|c| (c.face, c.ring, c.forward));
        kept.dedup_by_key(|c| (c.face, c.ring, c.forward));
        let sources: Vec<Source> = kept
            .iter()
            .map(|c| source(&faces[c.face as usize], c))
            .collect();
        match open.as_mut() {
            Some(segment)
                if segment.kind == kind
                    && segment.part == part
                    && segment.owners == owners
                    && segment.sources == sources
                    && segment.b == p =>
            {
                segment.b = q;
            }
            _ => {
                if let Some(segment) = open.take() {
                    out.push(segment);
                }
                open = Some(Segment {
                    a: p,
                    b: q,
                    from: Ratio::ZERO,
                    to: Ratio::ONE,
                    kind,
                    part,
                    owners,
                    sources,
                    line: claims[0].line,
                });
            }
        }
    }
    if let Some(segment) = open {
        out.push(segment);
    }
}

/// The cut lines as stretches, each with the face it came from.
pub(super) fn cut_segments(cuts: &[CutLine]) -> Vec<Segment> {
    cuts.iter()
        .filter(|c| c.a != c.b)
        .map(|c| {
            let mut segment = Segment::whole(c.a, c.b, LineShow::Cut, c.part);
            segment.owners = c.face.into_iter().collect();
            segment.sources = vec![Source {
                plane: c.plane,
                flipped: c.flipped,
                material: c.material,
                inward: c.inward,
            }];
            segment
        })
        .collect()
}
