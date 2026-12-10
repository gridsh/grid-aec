//! What line drawings are made from, what is asked of them and what they answer. TypeScript makes
//! the line scene from the plan alone, with no engine and no set; the line crate draws it.

use super::error::Answer;
use super::types::{Camera, IdPath, Vec3};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// The building as flat faces, every point in whole micrometres from `origin`, so a building far
/// from its datum draws as well as one at 0.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct LineScene {
    /// Always `grid-line-scene`.
    pub contract: String,
    /// The contract's version: 1.
    pub version: u32,
    /// The plan's metres at the local origin.
    pub origin: [f64; 3],
    /// Flat faces, in order of part; a part may have several.
    pub faces: Vec<LineFace>,
    /// Curves Grid knows exactly, drawn as true curves.
    pub curves: Vec<LineCurve>,
}

/// Whether a part is there before the works, taken down, or new.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Phase {
    /// There before the works.
    Existing,
    /// Taken down.
    Demolished,
    /// New.
    New,
}

/// One flat face.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct LineFace {
    /// The part it belongs to.
    pub part: IdPath,
    /// What the drawing's look keys its pens on: wall, slab, roof, glass, figure and so on.
    pub kind: String,
    /// Its material, if it has one.
    pub material: Option<String>,
    /// Its phase.
    pub phase: Phase,
    /// The outer ring, then any holes; every point on one plane, in whole micrometres.
    pub rings: Vec<Vec<[i64; 3]>>,
}

/// What kind of curve.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CurveKind {
    /// A curved wall's face.
    Cylinder,
    /// A dome.
    Sphere,
    /// A vault.
    Vault,
}

/// A curved face: centre, radius and height in micrometres, a unit axis, and the part of the turn
/// it covers, in radians.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct LineCurve {
    /// The part it belongs to.
    pub part: IdPath,
    /// What kind.
    pub kind: CurveKind,
    /// Micrometres.
    pub centre: [i64; 3],
    /// A unit vector.
    pub axis: [f64; 3],
    /// Micrometres.
    pub radius: i64,
    /// Radians.
    pub from: f64,
    /// Radians.
    pub to: f64,
    /// Micrometres.
    pub height: i64,
}

/// What kind of drawing.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum LineKind {
    /// A plan.
    Plan,
    /// An elevation.
    Elevation,
    /// A section.
    Section,
    /// An axonometric.
    Axonometric,
    /// A plan oblique.
    PlanOblique,
    /// An elevation oblique.
    ElevationOblique,
    /// A perspective.
    Perspective,
    /// A section perspective.
    SectionPerspective,
    /// An exploded view.
    Exploded,
}

/// What a line is. `Figure` is only ever in an answer; the others may be asked for.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum LineShow {
    /// An outline.
    Outline,
    /// A crease.
    Crease,
    /// A border between faces.
    Border,
    /// A change of material.
    Material,
    /// Where two parts cross.
    Crossing,
    /// The cut's outline.
    Cut,
    /// A shadow's edge.
    Shadow,
    /// A glazing edge.
    Glazing,
    /// A hidden line.
    Hidden,
    /// A scale figure's line.
    Figure,
}

/// What a scale figure is doing.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FigurePose {
    /// Standing.
    Stand,
    /// Walking.
    Walk,
    /// Sitting.
    Sit,
    /// Leaning.
    Lean,
    /// Reaching.
    Reach,
    /// Talking.
    Talk,
    /// Climbing.
    Climb,
    /// Pushing.
    Push,
    /// In a wheelchair.
    Wheelchair,
}

/// Figures wished for in one place.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct FigureWish {
    /// A room or place by name.
    pub place: String,
    /// What they do.
    pub activity: FigurePose,
    /// How many.
    pub count: u32,
    /// What they face, or none for Grid to choose.
    pub facing: Option<String>,
}

/// How figures are drawn.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Treatment {
    /// White and opaque.
    White,
    /// A tone.
    Tone,
    /// Lines only.
    Line,
}

/// Scale figures in a drawing.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Figures {
    /// How they are drawn.
    pub treatment: Treatment,
    /// Their seed.
    pub seed: u64,
    /// 0 to 1 of the figures the rooms' uses suggest.
    pub density: f32,
    /// What they are wished to do, where; left out, none.
    #[serde(default)]
    pub wish: Vec<FigureWish>,
}

/// A section's plane.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Cut {
    /// A point on it.
    pub point: Vec3,
    /// The way it looks.
    pub toward: Vec3,
}

/// What is asked of the line crate.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct LineAsk {
    /// The view.
    pub camera: Camera,
    /// What kind of drawing.
    pub kind: LineKind,
    /// A section's plane.
    pub cut: Option<Cut>,
    /// Metres each part is lifted by, for exploded views.
    pub lift: BTreeMap<IdPath, f64>,
    /// Toward the sun, for shadows.
    pub sun: Option<Vec3>,
    /// What lines to give; left out, every kind but hidden ones.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub show: Option<Vec<LineShow>>,
    /// Scale figures, or none.
    pub figures: Option<Figures>,
}

/// A curve as a conic arc on paper, from `start` to `end`, counter-clockwise.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct ConicArc {
    /// Its centre.
    pub centre: [f64; 2],
    /// Its two half-axes, as vectors.
    pub axes: [[f64; 2]; 2],
    /// Radians.
    pub start: f64,
    /// Radians.
    pub end: f64,
}

/// One drawn line.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Line {
    /// The part it belongs to.
    pub part: IdPath,
    /// What it is.
    pub kind: LineShow,
    /// How far from the eye.
    pub depth: f64,
    /// Its points on paper.
    pub points: Vec<[f64; 2]>,
    /// The curve it follows, if it is one.
    pub arc: Option<ConicArc>,
    /// How many faces hide it; 0 is seen.
    pub qi: u32,
    /// The parts that hide it.
    pub hidden_by: Vec<IdPath>,
    /// Whether it is seen through glass.
    pub behind_glass: bool,
}

/// What a fill is.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FillKind {
    /// What the cut goes through.
    Cut,
    /// A shadow.
    Shadow,
    /// A material's hatch.
    Pattern,
    /// A shade by use or depth.
    Tone,
    /// A scale figure.
    Figure,
}

/// A region of paper, clipped to what is seen of the face.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Fill {
    /// The part it belongs to.
    pub part: IdPath,
    /// What it is.
    pub kind: FillKind,
    /// Its material, if it has one.
    pub material: Option<String>,
    /// The outer ring, then any holes.
    pub rings: Vec<Vec<[f64; 2]>>,
}

/// Where a label for a part may go.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Anchor {
    /// On paper.
    pub at: [f64; 2],
    /// 0 to 1: how much of the part is seen.
    pub seen: f64,
}

/// What the line crate answers: millimetres on paper at 1:1 for a parallel drawing, a share of
/// the width for a perspective; sorted, so one ask gives the same bytes on every system.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Lines {
    /// The lines.
    pub lines: Vec<Line>,
    /// The fills.
    pub fills: Vec<Fill>,
    /// Where labels may go, by part.
    pub anchors: BTreeMap<IdPath, Anchor>,
}

/// What the line crate offers. It opens no file and no socket.
pub trait LineDrawer {
    /// The lines of one drawing.
    fn lines(&self, scene: &LineScene, ask: &LineAsk) -> Answer<Lines>;
}
