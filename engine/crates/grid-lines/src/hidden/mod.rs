//! The hidden-line pass: a line scene and an ask in, the exact lines of the view out.
//!
//! 1. Every face is moved to the drawing's middle, in whole micrometres, and a section's plane
//!    cuts away what lies in front of it, each closed part it goes through closed again by a face
//!    in the plane ([`solid`], [`body`]). The view looks along a direction held as whole numbers.
//! 2. Every edge is found once on its line in the building, split where other edges end on it,
//!    and named by the faces on it: an outline, a crease, a border or change of material between
//!    faces in one plane, glazing ([`edges`]). Where a face of one part passes through a face of
//!    another, the line where they cross is found too ([`junctions`]).
//! 3. Where parts touch, stretches inside the building are dropped and lines where two parts meet
//!    are named as crossings ([`clean`]); stretches strictly inside another part's solid are
//!    dropped ([`body`]).
//! 4. Each stretch is tested against the faces in front of it, exactly ([`visible`]).
//! 5. The pieces on one line on paper are drawn once, and the answer is sorted ([`assemble`]).
//!
//! Every decision is the sign of a determinant of whole numbers, worked out without rounding
//! ([`exact`]). Plans, elevations and sections look along an axis and their points are the
//! building's own; a turned view looks along its direction rounded to 2^24 steps, and every test
//! is still exact for that direction. Points the pass makes itself, where a section's plane meets
//! an edge or two faces' planes meet, are rounded to the micrometre, halves to even. Ties are
//! settled by what the drawing means: a point on a face's outline, or in its plane, is never
//! hidden by that face, and a point on a part's surface is not inside it.

mod assemble;
mod body;
mod clean;
mod curves;
mod edges;
mod exact;
mod junctions;
mod solid;
mod visible;

use assemble::{Drawn, Tracks};
use curves::CurveOut;
use exact::{cross, minus};
use grid_scene::{Answer, EngineError, Line, LineAsk, LineKind, LineScene, LineShow, Lines};
use serde_json::Value;
use solid::{Names, Plane, View};
use std::collections::BTreeMap;
use visible::{Grid, Scratch, hide};

/// Above this angle, in degrees, the edge between two faces is drawn as a crease.
const CREASE_DEGREES: f64 = 15.0;

/// The most stretches a drawing tests, and the most lines it gives, before it is refused as
/// `lines/too-many`.
const MOST_STRETCHES: usize = 4_000_000;
const MOST_LINES: usize = 2_000_000;

/// Which kinds of line are wanted.
struct Show {
    kinds: [bool; 10],
}

impl Show {
    fn new(show: Option<&[LineShow]>) -> Show {
        let mut kinds = [false; 10];
        match show {
            None => {
                kinds = [true; 10];
                kinds[assemble::rank(LineShow::Hidden)] = false;
            }
            Some(list) => {
                for &kind in list {
                    kinds[assemble::rank(kind)] = true;
                }
            }
        }
        Show { kinds }
    }

    fn wants(&self, kind: LineShow) -> bool {
        self.kinds[assemble::rank(kind)]
    }

    fn hidden(&self) -> bool {
        self.wants(LineShow::Hidden)
    }

    /// Whether a stretch of this kind is worth testing: wanted seen, or wanted hidden.
    fn tests(&self, kind: LineShow) -> bool {
        self.wants(kind) || self.hidden()
    }
}

fn not_built(kind: LineKind) -> EngineError {
    let mut values = BTreeMap::new();
    values.insert(
        "kind".to_string(),
        serde_json::to_value(kind).unwrap_or(Value::Null),
    );
    EngineError {
        code: crate::NOT_BUILT.to_string(),
        ids: Vec::new(),
        values,
    }
}

fn too_many(count: usize, most: usize) -> EngineError {
    let mut values = BTreeMap::new();
    values.insert("count".to_string(), Value::from(count as u64));
    values.insert("most".to_string(), Value::from(most as u64));
    EngineError {
        code: crate::TOO_MANY.to_string(),
        ids: Vec::new(),
        values,
    }
}

/// The lines of the view the ask names.
pub(crate) fn draw(scene: &LineScene, ask: &LineAsk) -> Answer<Lines> {
    match ask.kind {
        LineKind::Plan
        | LineKind::Elevation
        | LineKind::Section
        | LineKind::Axonometric
        | LineKind::Exploded => {}
        kind => return Err(not_built(kind)),
    }
    let view = View::new(&ask.camera);
    let show = Show::new(ask.show.as_deref());
    let names = Names::new(scene);
    let middle = solid::middle(scene, ask)?;
    let plane = ask.cut.as_ref().and_then(|cut| Plane::new(cut, middle));
    let crease = libm::cos(CREASE_DEGREES * std::f64::consts::PI / 180.0);

    let (faces, cuts, bodies) =
        solid::make_faces(scene, ask, &view, plane.as_ref(), &names, middle)?;
    let grid = Grid::new(&faces);
    let mut segments = edges::face_segments(&faces, crease);
    segments.extend(edges::cut_segments(&cuts));
    segments.extend(junctions::junctions(&faces, crease, middle));
    let mut rounds = Vec::new();
    for curve in &scene.curves {
        curves::curve_lines(
            curve,
            names.part(&curve.part),
            ask,
            &view,
            plane.as_ref(),
            |kind| show.tests(kind),
            middle,
            CurveOut {
                segments: &mut segments,
                rounds: &mut rounds,
            },
        )?;
    }
    if segments.len() > MOST_STRETCHES {
        return Err(too_many(segments.len(), MOST_STRETCHES));
    }
    let segments = clean::settle(segments, &faces, &view, &grid, &bodies);
    let segments = body::bury(segments, &faces, &bodies);

    let mut scratch = Scratch::new(faces.len());
    let mut tracks = Tracks::new();
    for segment in &segments {
        if !show.tests(segment.kind) || cross(view.along.d, minus(segment.b, segment.a)) == [0; 3] {
            continue;
        }
        for stretch in hide(segment, &faces, &view, &grid, &mut scratch, show.hidden()) {
            let kind = if stretch.qi == 0 {
                segment.kind
            } else {
                LineShow::Hidden
            };
            if show.wants(kind) {
                tracks.add(&view, segment, &stretch, kind);
            }
        }
    }
    let mut drawn: Vec<Drawn> = Vec::new();
    for round in &rounds {
        for (t0, t1, stretch) in curves::hide_round(
            round,
            &view,
            &faces,
            &grid,
            &mut scratch,
            show.hidden(),
            middle,
        ) {
            let kind = if stretch.qi == 0 {
                round.kind
            } else {
                LineShow::Hidden
            };
            if show.wants(kind) {
                drawn.push(Drawn::arc(round, &view, kind, (t0, t1), stretch, middle));
            }
        }
    }
    tracks.draw(&view, &mut drawn);
    if drawn.len() > MOST_LINES {
        return Err(too_many(drawn.len(), MOST_LINES));
    }
    drawn.sort_by(Drawn::compare);
    let on_paper = view.paper(middle.map(|v| v as f64));
    let lines = drawn
        .into_iter()
        .map(|d| d.answer(&names, on_paper, view.eye))
        .collect::<Answer<Vec<Line>>>()?;
    Ok(Lines {
        lines,
        fills: Vec::new(),
        anchors: BTreeMap::new(),
    })
}
