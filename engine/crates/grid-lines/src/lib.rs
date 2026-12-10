//! The lines of a building's drawings, worked out from its faces and curves.
//!
//! TypeScript makes the line scene from the plan (flat faces in whole micrometres, and the curves
//! Grid knows exactly) and asks for one view of it. This crate answers the lines of that view:
//! the part each belongs to, what kind of line it is, how many faces hide it and which parts
//! they are, and whether it is seen through glass. It knows nothing of pens, hatches or styles.
//!
//! The same code runs natively and as WebAssembly inside grid-aec, and gives the same bytes on
//! both. It calls no maths function of Rust's standard library whose result may differ by
//! platform (`sin`, `cos`, `atan2`, `powi` and the like): every one comes from the `libm` crate,
//! the same software on every target. All it reads comes in as its two arguments, and all it
//! gives back is its answer, sorted, so one line scene and one ask give one answer, byte for byte.
//!
//! # How a view is drawn
//!
//! 1. Every point is turned onto paper: x to the right, y up, and its depth away from the eye.
//!    A plan, an elevation or a section looks along an axis, so this only swaps and negates
//!    whole numbers, and every test on paper below is exact. Tests against a face's plane are
//!    made on the building's own points, whole micrometres, so they are exact in every view.
//! 2. A section's plane removes what is in front of it and cuts the faces it crosses; where it
//!    meets a face is a cut line.
//! 3. Each edge of a face is drawn once, whichever faces share it, and is named by them: an
//!    outline where the faces fold away on paper or end, a crease where they meet at more than
//!    15°, a border or a change of material between faces in one plane.
//! 4. Each edge is checked against the faces in front of it, found through a grid of the faces'
//!    boxes on paper, nearest first. A face hides the stretch of the edge that lies strictly
//!    inside it on paper and strictly behind its plane; both tests are Shewchuk's adaptive
//!    predicates (J. R. Shewchuk, "Adaptive precision floating-point arithmetic and fast robust
//!    geometric predicates", 1997, through the `robust` crate), so a point on a face's boundary
//!    or in its plane is never hidden by it. The faces an edge belongs to are not tested against
//!    it, and a glass face only marks what lies behind it as seen through glass. Without hidden
//!    lines asked for, an edge stops being checked once it is wholly hidden.
//! 5. Pieces of lines that lie on one line on paper are merged, the nearest kept, so nothing is
//!    drawn twice.
//!
//! Curved faces are drawn as true curves: a circle on paper is a conic arc, the outlines of a
//! cylinder are found from the view, not from facets. An arc is hidden by checking short chords
//! of it. This version draws the parallel views (plan, elevation, section, axonometric,
//! exploded); points a section's plane makes are computed in floating point.

use grid_scene::{
    Answer, Camera, ConicArc, CurveKind, EngineError, Line, LineAsk, LineCurve, LineDrawer,
    LineKind, LineScene, LineShow, Lines, Rule, check_line_scene, read_line_scene,
};
use robust::{Coord, Coord3D, orient2d, orient3d};
use serde_json::Value;
use std::cmp::Ordering;
use std::collections::BTreeMap;

// Relaxed SIMD gives answers that may differ by processor, and atomics bring shared-memory
// threads: the crate will not build with either, so its WebAssembly file never carries them.
#[cfg(target_feature = "relaxed-simd")]
compile_error!(
    "grid-lines is built without relaxed SIMD, so its answers do not depend on the processor"
);
#[cfg(target_feature = "atomics")]
compile_error!("grid-lines is built without shared-memory threads");

/// A kind of view this version does not draw yet; `values.kind` names it.
pub const NOT_BUILT: &str = "lines/not-built";
/// A number came out as NaN or infinity: a fault of this crate, never of the scene. `ids` names
/// the part it was drawing.
pub const NOT_FINITE: &str = "lines/not-finite";

/// Above this angle, in degrees, the edge between two faces is drawn as a crease.
const CREASE_DEGREES: f64 = 15.0;
/// Micrometres in a metre, and in a millimetre of paper at 1:1.
const MICROMETRES_PER_METRE: f64 = 1_000_000.0;
const MICROMETRES_PER_MILLIMETRE: f64 = 1_000.0;

/// The line drawer: given a line scene and an ask, it answers the lines of that view.
#[derive(Clone, Copy, Debug, Default)]
pub struct Drawer;

impl LineDrawer for Drawer {
    fn lines(&self, scene: &LineScene, ask: &LineAsk) -> Answer<Lines> {
        check_line_scene(scene)?;
        draw(scene, ask)
    }
}

/// Draws from JSON, as the WebAssembly build is called: the line scene and the ask in, the lines'
/// JSON out, or the refusal's (an `EngineError`). The scene is held to every rule of its
/// contract first.
pub fn draw_json(scene: &[u8], ask: &[u8]) -> Result<Vec<u8>, Vec<u8>> {
    let answer = read_line_scene(scene).and_then(|scene| {
        let ask: LineAsk = serde_json::from_slice(ask).map_err(|error| {
            let rule = if error.is_data() {
                Rule::Shape
            } else {
                Rule::Json
            };
            EngineError::refused(rule, &[]).with("of", "ask")
        })?;
        draw(&scene, &ask)
    });
    match answer.and_then(|lines| {
        serde_json::to_vec(&lines).map_err(|_| EngineError::refused(Rule::Shape, &[]))
    }) {
        Ok(bytes) => Ok(bytes),
        Err(error) => Err(serde_json::to_vec(&error).unwrap_or_default()),
    }
}

/// The front door of the WebAssembly build: the input is written into the crate's memory, the
/// lines are drawn, and the output is read back. It holds one input and one output at a time;
/// JavaScript calls it from one thread.
mod front_door {
    #![allow(unsafe_code)]

    use std::cell::RefCell;

    thread_local! {
        static INPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
        static OUTPUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    }

    /// Makes room for `length` bytes, the line scene's JSON then the ask's, and gives where to
    /// write them.
    #[unsafe(no_mangle)]
    pub extern "C" fn grid_lines_input(length: usize) -> *mut u8 {
        INPUT.with_borrow_mut(|input| {
            input.clear();
            input.resize(length, 0);
            input.as_mut_ptr()
        })
    }

    /// Draws the input: 0 when the output holds the lines' JSON, 1 when it holds a refusal's.
    #[unsafe(no_mangle)]
    pub extern "C" fn grid_lines_draw(scene_length: usize, ask_length: usize) -> u32 {
        let answer = INPUT.with_borrow(|input| {
            if scene_length.checked_add(ask_length) != Some(input.len()) {
                let error = grid_scene::EngineError::refused(grid_scene::Rule::Container, &[]);
                return Err(serde_json::to_vec(&error).unwrap_or_default());
            }
            let (scene, ask) = input.split_at(scene_length);
            super::draw_json(scene, ask)
        });
        let (bytes, refused) = match answer {
            Ok(bytes) => (bytes, 0),
            Err(bytes) => (bytes, 1),
        };
        INPUT.with_borrow_mut(|input| *input = Vec::new());
        OUTPUT.with_borrow_mut(|output| *output = bytes);
        refused
    }

    /// Where the output starts.
    #[unsafe(no_mangle)]
    pub extern "C" fn grid_lines_output() -> *const u8 {
        OUTPUT.with_borrow(|output| output.as_ptr())
    }

    /// How many bytes the output holds.
    #[unsafe(no_mangle)]
    pub extern "C" fn grid_lines_output_length() -> usize {
        OUTPUT.with_borrow(|output| output.len())
    }
}

// ---- Small geometry --------------------------------------------------------------------------

/// A point in the view: x to the right and y up on paper, z its depth away from the eye, all in
/// micrometres; and `w`, where it is in the building. Tests on paper use the first three. Tests
/// against a face's plane use `w`: turning a view changes no orientation, and the scene's own
/// points are whole micrometres there, so a point in a face's plane is found to be in it exactly,
/// in a turned view as much as in a plan.
#[derive(Clone, Copy, Debug, PartialEq)]
struct P {
    x: f64,
    y: f64,
    z: f64,
    w: V3,
}

type V3 = [f64; 3];

fn dot(a: V3, b: V3) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn cross(a: V3, b: V3) -> V3 {
    [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ]
}

fn unit(v: V3) -> Option<V3> {
    let length = libm::sqrt(dot(v, v));
    (length > 0.0 && length.is_finite()).then(|| [v[0] / length, v[1] / length, v[2] / length])
}

fn wide(v: [f32; 3]) -> V3 {
    v.map(f64::from)
}

/// Metres to whole micrometres.
fn micrometres(v: V3) -> V3 {
    v.map(|m| libm::round(m * MICROMETRES_PER_METRE))
}

fn flat(p: P) -> Coord<f64> {
    Coord { x: p.x, y: p.y }
}

/// The point in the building, for Shewchuk's `orient3d`.
fn solid(p: P) -> Coord3D<f64> {
    Coord3D {
        x: p.w[0],
        y: p.w[1],
        z: p.w[2],
    }
}

fn sign(v: f64) -> f64 {
    if v > 0.0 {
        1.0
    } else if v < 0.0 {
        -1.0
    } else {
        0.0
    }
}

fn lerp(a: P, b: P, t: f64) -> P {
    if t == 0.0 {
        a
    } else if t == 1.0 {
        b
    } else {
        P {
            x: a.x + (b.x - a.x) * t,
            y: a.y + (b.y - a.y) * t,
            z: a.z + (b.z - a.z) * t,
            w: [
                a.w[0] + (b.w[0] - a.w[0]) * t,
                a.w[1] + (b.w[1] - a.w[1]) * t,
                a.w[2] + (b.w[2] - a.w[2]) * t,
            ],
        }
    }
}

/// Whether every number of the point is a number: an infinity or a NaN is refused, never drawn.
fn finite(p: &P) -> bool {
    p.x.is_finite() && p.y.is_finite() && p.z.is_finite() && p.w.iter().all(|v| v.is_finite())
}

/// Whole numbers that a 64-bit float holds exactly.
fn whole(v: f64) -> bool {
    v == libm::trunc(v) && v.abs() < 9_007_199_254_740_992.0
}

fn order(a: P, b: P) -> Ordering {
    a.x.total_cmp(&b.x)
        .then(a.y.total_cmp(&b.y))
        .then(a.z.total_cmp(&b.z))
}

// ---- The view --------------------------------------------------------------------------------

/// How the camera turns the building onto paper: right, up and toward the building, each a unit
/// vector in the building's frame, and the depth of the eye, in micrometres.
struct View {
    right: V3,
    up: V3,
    toward: V3,
    eye: f64,
}

impl View {
    fn new(camera: &Camera) -> View {
        let toward = unit(wide(camera.direction)).unwrap_or([0.0, 0.0, -1.0]);
        let right = unit(cross(toward, wide(camera.up)))
            .or_else(|| unit(cross(toward, [0.0, 1.0, 0.0])))
            .or_else(|| unit(cross(toward, [0.0, 0.0, 1.0])))
            .unwrap_or([1.0, 0.0, 0.0]);
        let up = cross(right, toward);
        let eye = dot(micrometres(wide(camera.position)), toward);
        View {
            right,
            up,
            toward,
            eye,
        }
    }

    fn point(&self, p: V3) -> P {
        P {
            x: dot(p, self.right),
            y: dot(p, self.up),
            z: dot(p, self.toward),
            w: p,
        }
    }

    fn vector(&self, v: V3) -> V3 {
        [dot(v, self.right), dot(v, self.up), dot(v, self.toward)]
    }
}

/// A section's plane, in the building: what lies where `distance` is negative is removed.
struct Plane {
    normal: V3,
    offset: f64,
    /// The one axis of the building the plane is square to, when it is: then a point the plane
    /// makes lies on it exactly.
    axis: Option<usize>,
}

impl Plane {
    fn new(cut: &grid_scene::Cut) -> Option<Plane> {
        let normal = unit(wide(cut.toward))?;
        let offset = dot(normal, micrometres(wide(cut.point)));
        let nonzero: Vec<usize> = (0..3).filter(|&i| normal[i] != 0.0).collect();
        let axis = match nonzero[..] {
            [i] if normal[i].abs() == 1.0 => Some(i),
            _ => None,
        };
        Some(Plane {
            normal,
            offset,
            axis,
        })
    }

    fn distance(&self, p: P) -> f64 {
        dot(self.normal, p.w) - self.offset
    }

    /// Where the segment from `a` (at distance `da`) to `b` (at `db`) meets the plane.
    fn meet(&self, view: &View, a: P, b: P, da: f64, db: f64) -> P {
        let mut w = lerp(a, b, da / (da - db)).w;
        if let Some(i) = self.axis {
            w[i] = self.offset * self.normal[i];
        }
        view.point(w)
    }
}

// ---- What is asked for -----------------------------------------------------------------------

/// The order of the kinds: where two pieces lie on one line at one depth, the first is drawn.
fn rank(kind: LineShow) -> usize {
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
                kinds[rank(LineShow::Hidden)] = false;
            }
            Some(list) => {
                for &kind in list {
                    kinds[rank(kind)] = true;
                }
            }
        }
        Show { kinds }
    }

    fn wants(&self, kind: LineShow) -> bool {
        self.kinds[rank(kind)]
    }

    fn hidden(&self) -> bool {
        self.wants(LineShow::Hidden)
    }
}

fn not_built(kind: LineKind) -> EngineError {
    let mut values = BTreeMap::new();
    values.insert(
        "kind".to_string(),
        serde_json::to_value(kind).unwrap_or(Value::Null),
    );
    EngineError {
        code: NOT_BUILT.to_string(),
        ids: Vec::new(),
        values,
    }
}

fn not_finite(part: &str) -> EngineError {
    EngineError {
        code: NOT_FINITE.to_string(),
        ids: vec![part.to_string()],
        values: BTreeMap::new(),
    }
}

// ---- Faces in the view -----------------------------------------------------------------------

/// A face turned onto paper, cut by the section's plane if it crosses it.
struct Face {
    part: u32,
    material: Option<u32>,
    glass: bool,
    rings: Vec<Vec<P>>,
    /// For each point of each ring: whether it lies on the section's plane of a face the plane
    /// cuts. An edge between two such points is part of a cut line, drawn as one.
    on_cut: Vec<Vec<bool>>,
    /// Three points spanning the face's plane, from its own points.
    plane: [P; 3],
    /// The sign `orient3d` of the plane gives a point on the eye's side; 0 when the face is seen
    /// edge-on and hides nothing.
    eye_side: f64,
    /// Its normal, by Newell's method, turned as its outer ring runs.
    normal: V3,
    /// For each ring: whether the face's inside lies to the left of the ring as it runs.
    inside_left: Vec<bool>,
    /// Its box on paper: least x, least y, most x, most y.
    bounds: [f64; 4],
    /// Its least depth.
    near: f64,
}

fn newell(ring: &[P]) -> V3 {
    let mut n = [0.0; 3];
    for (i, a) in ring.iter().enumerate() {
        let b = ring[(i + 1) % ring.len()];
        n[0] += (a.y - b.y) * (a.z + b.z);
        n[1] += (a.z - b.z) * (a.x + b.x);
        n[2] += (a.x - b.x) * (a.y + b.y);
    }
    n
}

fn square(v: f64) -> f64 {
    v * v
}

/// Three points of the ring that span its plane: the first, the farthest from it, and the one
/// farthest from the line through those two.
fn spanning(ring: &[P]) -> Option<[P; 3]> {
    let a = *ring.first()?;
    let far = |p: &P| square(p.x - a.x) + square(p.y - a.y) + square(p.z - a.z);
    let b = *ring.iter().max_by(|p, q| far(p).total_cmp(&far(q)))?;
    let ab = [b.x - a.x, b.y - a.y, b.z - a.z];
    let off = |p: &P| {
        let c = cross(ab, [p.x - a.x, p.y - a.y, p.z - a.z]);
        dot(c, c)
    };
    let c = *ring.iter().max_by(|p, q| off(p).total_cmp(&off(q)))?;
    (off(&c) > 0.0).then_some([a, b, c])
}

/// Where `p` lies against the face's plane, signed so that the eye's side is positive: Shewchuk's
/// `orient3d`, exact in sign.
fn against(face: &Face, p: P) -> f64 {
    let [a, b, c] = face.plane;
    orient3d(solid(a), solid(b), solid(c), solid(p)) * face.eye_side
}

/// The ring cut by the plane: what lies on the far side of it, with the points it adds, one
/// plane of I. E. Sutherland and G. W. Hodgman, "Reentrant polygon clipping" (1974).
fn clip(view: &View, ring: &[P], distances: &[f64], plane: &Plane) -> (Vec<P>, Vec<bool>) {
    let mut kept = Vec::with_capacity(ring.len() + 2);
    let mut on = Vec::with_capacity(ring.len() + 2);
    for i in 0..ring.len() {
        let j = (i + 1) % ring.len();
        let (a, b, da, db) = (ring[i], ring[j], distances[i], distances[j]);
        if da >= 0.0 {
            kept.push(a);
            on.push(da == 0.0);
        }
        if (da > 0.0 && db < 0.0) || (da < 0.0 && db > 0.0) {
            kept.push(meet(view, plane, a, b, da, db));
            on.push(true);
        }
    }
    (kept, on)
}

/// Where the plane meets the segment, the same point whichever way the segment is given.
fn meet(view: &View, plane: &Plane, a: P, b: P, da: f64, db: f64) -> P {
    if order(a, b) == Ordering::Greater {
        plane.meet(view, b, a, db, da)
    } else {
        plane.meet(view, a, b, da, db)
    }
}

/// The stretches where the plane goes through the face: its rings' crossings along the line the
/// two planes share, taken in pairs. A point on the plane counts with the far side, so a ring that
/// only touches the plane adds nothing.
fn cut_through(
    view: &View,
    rings: &[Vec<P>],
    distances: &[Vec<f64>],
    plane: &Plane,
    normal: V3,
) -> Vec<(P, P)> {
    let along = cross(view.vector(plane.normal), normal);
    let mut points = Vec::new();
    for (ring, ds) in rings.iter().zip(distances) {
        for i in 0..ring.len() {
            let j = (i + 1) % ring.len();
            let (a, b, da, db) = (ring[i], ring[j], ds[i], ds[j]);
            if (da >= 0.0) != (db >= 0.0) {
                points.push(if da == 0.0 {
                    a
                } else if db == 0.0 {
                    b
                } else {
                    meet(view, plane, a, b, da, db)
                });
            }
        }
    }
    let key = |p: &P| dot(along, [p.x, p.y, p.z]);
    points.sort_by(|p, q| key(p).total_cmp(&key(q)).then(order(*p, *q)));
    points
        .as_chunks::<2>()
        .0
        .iter()
        .filter(|[p, q]| p != q)
        .map(|&[p, q]| (p, q))
        .collect()
}

/// Names the scene uses, each given a number in byte order, so numbers sort as the names do.
struct Names {
    parts: Vec<String>,
    materials: Vec<String>,
}

impl Names {
    fn new(scene: &LineScene) -> Names {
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

    fn part(&self, id: &str) -> u32 {
        self.parts
            .binary_search_by(|p| p.as_str().cmp(id))
            .unwrap_or(0) as u32
    }

    fn material(&self, name: Option<&str>) -> Option<u32> {
        let name = name?;
        self.materials
            .binary_search_by(|m| m.as_str().cmp(name))
            .ok()
            .map(|i| i as u32)
    }
}

/// A straight stretch that may be drawn: an edge of a face, a cut line, or a curve's outline,
/// before it is checked against the faces in front of it.
struct Edge {
    a: P,
    b: P,
    kind: LineShow,
    part: u32,
    /// The faces it belongs to, which never hide it.
    owners: Vec<u32>,
}

/// A circle of a curve seen as an ellipse, to be drawn as arcs once the faces in front of it are
/// known. Its points are `base + r·(cos θ·e1 + sin θ·e2)` in the building, for θ from `from` to
/// `to`.
struct Round {
    part: u32,
    kind: LineShow,
    base: V3,
    e1: V3,
    e2: V3,
    r: f64,
    from: f64,
    to: f64,
    /// Whether the curve's own body hides the stretch where its surface faces away from the eye:
    /// true for the far end of a cylinder.
    far: bool,
}

impl Round {
    fn at(&self, view: &View, theta: f64) -> P {
        let (c, s) = (libm::cos(theta), libm::sin(theta));
        let (b, e1, e2, r) = (self.base, self.e1, self.e2, self.r);
        view.point([
            b[0] + r * (c * e1[0] + s * e2[0]),
            b[1] + r * (c * e1[1] + s * e2[1]),
            b[2] + r * (c * e1[2] + s * e2[2]),
        ])
    }

    /// Its half-axes on paper.
    fn axes(&self, view: &View) -> [[f64; 2]; 2] {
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

/// What the scene's faces and curves give before hiding: the faces, the edges to check, the cut
/// lines and the rounds.
struct Made {
    faces: Vec<Face>,
    edges: Vec<Edge>,
    cuts: Vec<Edge>,
    rounds: Vec<Round>,
}

/// Metres a part is lifted by, in an exploded view, as whole micrometres.
fn lifted(ask: &LineAsk, part: &str) -> f64 {
    ask.lift
        .get(part)
        .map_or(0.0, |m| libm::round(m * MICROMETRES_PER_METRE))
}

/// The scene's faces turned onto paper and cut by the section's plane, and the cut lines.
fn make_faces(
    scene: &LineScene,
    ask: &LineAsk,
    view: &View,
    plane: Option<&Plane>,
    names: &Names,
) -> Answer<(Vec<Face>, Vec<Edge>)> {
    let mut faces = Vec::with_capacity(scene.faces.len());
    let mut cuts = Vec::new();
    for face in &scene.faces {
        let part = names.part(&face.part);
        let lift = lifted(ask, &face.part);
        let rings: Vec<Vec<P>> = face
            .rings
            .iter()
            .map(|ring| {
                ring.iter()
                    .map(|p| view.point([p[0] as f64, p[1] as f64, p[2] as f64 + lift]))
                    .collect()
            })
            .collect();
        if !rings.iter().flatten().all(finite) {
            return Err(not_finite(&face.part));
        }
        let Some(span) = rings.first().and_then(|outer| spanning(outer)) else {
            continue;
        };
        let normal = newell(&rings[0]);
        let inside_left: Vec<bool> = rings
            .iter()
            .enumerate()
            .map(|(i, ring)| i == 0 || dot(newell(ring), normal) < 0.0)
            .collect();
        let untouched = |rings: Vec<Vec<P>>| {
            let on = rings.iter().map(|r| vec![false; r.len()]).collect();
            (rings, on)
        };
        let (rings, on_cut) = match plane {
            None => untouched(rings),
            Some(plane) => {
                let distances: Vec<Vec<f64>> = rings
                    .iter()
                    .map(|r| r.iter().map(|&p| plane.distance(p)).collect())
                    .collect();
                let before = distances.iter().flatten().any(|&d| d < 0.0);
                let beyond = distances.iter().flatten().any(|&d| d > 0.0);
                if !before {
                    untouched(rings)
                } else if !beyond {
                    continue;
                } else {
                    for (a, b) in cut_through(view, &rings, &distances, plane, normal) {
                        cuts.push(Edge {
                            a,
                            b,
                            kind: LineShow::Cut,
                            part,
                            owners: Vec::new(),
                        });
                    }
                    let mut kept = Vec::new();
                    let mut on = Vec::new();
                    for (i, (ring, ds)) in rings.iter().zip(&distances).enumerate() {
                        let (r, o) = clip(view, ring, ds, plane);
                        if r.len() >= 3 {
                            kept.push(r);
                            on.push(o);
                        } else if i == 0 {
                            break;
                        }
                    }
                    if kept.is_empty() {
                        continue;
                    }
                    (kept, on)
                }
            }
        };
        let [a, b, c] = span;
        // A point a little toward the eye from the face, in the building: the view's direction
        // scaled by a power of two, so only the sum rounds.
        let step = 1_048_576.0;
        let toward_eye = Coord3D {
            x: a.w[0] - view.toward[0] * step,
            y: a.w[1] - view.toward[1] * step,
            z: a.w[2] - view.toward[2] * step,
        };
        let eye_side = sign(orient3d(solid(a), solid(b), solid(c), toward_eye));
        let mut bounds = [
            f64::INFINITY,
            f64::INFINITY,
            f64::NEG_INFINITY,
            f64::NEG_INFINITY,
        ];
        let mut near = f64::INFINITY;
        for p in rings.iter().flatten() {
            bounds = [
                bounds[0].min(p.x),
                bounds[1].min(p.y),
                bounds[2].max(p.x),
                bounds[3].max(p.y),
            ];
            near = near.min(p.z);
        }
        faces.push(Face {
            part,
            material: names.material(face.material.as_deref()),
            glass: face.kind == "glass",
            rings,
            on_cut,
            plane: span,
            eye_side,
            normal,
            inside_left,
            bounds,
            near,
        });
    }
    Ok((faces, cuts))
}

// ---- Edges and what they are -----------------------------------------------------------------

/// One face's claim on an edge: the face, its ring, and whether the ring runs from the edge's
/// first point to its second.
#[derive(Clone, Copy)]
struct Claim {
    face: u32,
    ring: u32,
    forward: bool,
}

/// The side of the edge, on paper, where the face's inside lies: 1 left of a→b, −1 right, 0 when
/// the face is seen edge-on.
fn side_of(face: &Face, claim: Claim, a: P, b: P) -> f64 {
    let run = if claim.forward {
        [b.x - a.x, b.y - a.y, b.z - a.z]
    } else {
        [a.x - b.x, a.y - b.y, a.z - b.z]
    };
    let mut inward = cross(face.normal, run);
    if !face.inside_left[claim.ring as usize] {
        inward = inward.map(|v| -v);
    }
    sign((b.x - a.x) * inward[1] - (b.y - a.y) * inward[0])
}

fn coplanar(f: &Face, g: &Face) -> bool {
    let [a, b, c] = f.plane;
    g.plane
        .iter()
        .all(|&p| orient3d(solid(a), solid(b), solid(c), solid(p)) == 0.0)
}

fn angle_cos(f: &Face, g: &Face) -> f64 {
    let (m, n) = (f.normal, g.normal);
    dot(m, n).abs() / (libm::sqrt(dot(m, m)) * libm::sqrt(dot(n, n)))
}

/// What the edge is, from the faces that share it, and the part it is drawn for; none when it is
/// not drawn at all (two faces of one part, in one plane, of one material).
fn classify(claims: &[Claim], a: P, b: P, faces: &[Face], crease: f64) -> Option<(LineShow, u32)> {
    let opaque: Vec<Claim> = claims
        .iter()
        .copied()
        .filter(|c| !faces[c.face as usize].glass)
        .collect();
    let Some(&first) = opaque.first() else {
        return Some((LineShow::Glazing, faces[claims[0].face as usize].part));
    };
    let f = &faces[first.face as usize];
    let Some(&second) = opaque.get(1) else {
        return Some((LineShow::Outline, f.part));
    };
    let g = &faces[second.face as usize];
    let kind = if coplanar(f, g) {
        if f.part != g.part {
            LineShow::Border
        } else if f.material != g.material {
            LineShow::Material
        } else {
            return None;
        }
    } else {
        let (s, t) = (side_of(f, first, a, b), side_of(g, second, a, b));
        if s == 0.0 || t == 0.0 || s == t {
            LineShow::Outline
        } else if angle_cos(f, g) < crease {
            LineShow::Crease
        } else {
            return None;
        }
    };
    Some((kind, f.part))
}

/// Every edge of every face, once, with the faces that share it and what it is. An edge seen end
/// on is left out, and so is one a section's plane made: the cut line is drawn there instead.
fn face_edges(faces: &[Face], show: &Show, crease: f64) -> Vec<Edge> {
    let mut claims: Vec<([u64; 6], Claim, P, P)> = Vec::new();
    for (f, face) in faces.iter().enumerate() {
        for (r, (ring, on)) in face.rings.iter().zip(&face.on_cut).enumerate() {
            for i in 0..ring.len() {
                let j = (i + 1) % ring.len();
                let (a, b) = (ring[i], ring[j]);
                if (on[i] && on[j]) || (a.x == b.x && a.y == b.y) {
                    continue;
                }
                let forward = order(a, b) == Ordering::Less;
                let (p, q) = if forward { (a, b) } else { (b, a) };
                let key = [p.x, p.y, p.z, q.x, q.y, q.z].map(f64::to_bits);
                let claim = Claim {
                    face: f as u32,
                    ring: r as u32,
                    forward,
                };
                claims.push((key, claim, p, q));
            }
        }
    }
    claims.sort_by(|x, y| x.0.cmp(&y.0).then(x.1.face.cmp(&y.1.face)));
    let mut edges = Vec::new();
    let mut start = 0;
    while start < claims.len() {
        let mut end = start + 1;
        while end < claims.len() && claims[end].0 == claims[start].0 {
            end += 1;
        }
        let group: Vec<Claim> = claims[start..end].iter().map(|c| c.1).collect();
        let (a, b) = (claims[start].2, claims[start].3);
        if let Some((kind, part)) = classify(&group, a, b, faces, crease)
            && (show.wants(kind) || show.hidden())
        {
            let mut owners: Vec<u32> = group.iter().map(|c| c.face).collect();
            owners.dedup();
            edges.push(Edge {
                a,
                b,
                kind,
                part,
                owners,
            });
        }
        start = end;
    }
    edges
}

// ---- Curves ----------------------------------------------------------------------------------

/// The angle moved by whole turns to lie from `from` up to a turn beyond it.
fn turn_into(theta: f64, from: f64) -> f64 {
    let tau = std::f64::consts::TAU;
    let mut t = libm::fmod(theta - from, tau);
    if t < 0.0 {
        t += tau;
    }
    from + t
}

fn push_stretch(edges: &mut Vec<Edge>, a: P, b: P, kind: LineShow, part: u32) {
    if a.x == b.x && a.y == b.y {
        return;
    }
    let (a, b) = if order(a, b) == Ordering::Greater {
        (b, a)
    } else {
        (a, b)
    };
    edges.push(Edge {
        a,
        b,
        kind,
        part,
        owners: Vec::new(),
    });
}

/// A curve's lines: an arc where a circle is seen as an ellipse, and straight stretches, checked
/// like edges, where a circle is seen edge-on, along a cylinder's outline and at its ends.
fn curve_lines(
    curve: &LineCurve,
    made: &mut Made,
    ask: &LineAsk,
    view: &View,
    plane: Option<&Plane>,
    names: &Names,
    show: &Show,
) -> Answer<()> {
    let part = names.part(&curve.part);
    let lift = lifted(ask, &curve.part);
    let centre = [
        curve.centre[0] as f64,
        curve.centre[1] as f64,
        curve.centre[2] as f64 + lift,
    ];
    let r = curve.radius as f64;
    let tau = std::f64::consts::TAU;
    // The turn it covers, a whole turn at most; a curve that covers none draws nothing.
    let (from, to) = (curve.from, curve.from + (curve.to - curve.from).min(tau));
    let axis = unit(curve.axis).unwrap_or([0.0, 0.0, 1.0]);
    let e1 = unit(cross([0.0, 0.0, 1.0], axis)).unwrap_or([1.0, 0.0, 0.0]);
    let e2 = cross(axis, e1);
    let (v1, v2) = (view.vector(e1), view.vector(e2));
    let around = |base: V3, theta: f64| {
        let (c, s) = (libm::cos(theta), libm::sin(theta));
        view.point([
            base[0] + r * (c * e1[0] + s * e2[0]),
            base[1] + r * (c * e1[1] + s * e2[1]),
            base[2] + r * (c * e1[2] + s * e2[2]),
        ])
    };
    if !finite(&view.point(centre)) {
        return Err(not_finite(&curve.part));
    }
    if curve.kind == CurveKind::Sphere {
        // Its outline is the circle square to the view through its centre.
        made.rounds.push(Round {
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
    let top = [
        centre[0] + axis[0] * h,
        centre[1] + axis[1] * h,
        centre[2] + axis[2] * h,
    ];
    if !finite(&view.point(top)) {
        return Err(not_finite(&curve.part));
    }
    let mut ends = [(centre, LineShow::Outline), (top, LineShow::Outline)];
    if let Some(plane) = plane {
        let d = ends.map(|(p, _)| plane.distance(view.point(p)));
        if d[0] < 0.0 && d[1] < 0.0 {
            return Ok(());
        }
        let square_to_plane = cross(axis, plane.normal).iter().all(|&v| v == 0.0);
        if square_to_plane && (d[0] < 0.0) != (d[1] < 0.0) {
            // The plane cuts the cylinder across: the circle where it does is a cut line, and the
            // cylinder is drawn from there.
            let t = d[0] / (d[0] - d[1]);
            let at = [
                centre[0] + axis[0] * h * t,
                centre[1] + axis[1] * h * t,
                centre[2] + axis[2] * h * t,
            ];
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
    let circles: Vec<(usize, V3, LineShow)> = if along[0] == 0.0 && along[1] == 0.0 {
        let nearer = usize::from(view.point(ends[0].0).z > view.point(ends[1].0).z);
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
                push_stretch(
                    &mut made.edges,
                    around(base, low),
                    around(base, high),
                    kind,
                    part,
                );
            }
        } else if show.wants(kind) || show.hidden() {
            made.rounds.push(Round {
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
        push_stretch(
            &mut made.edges,
            around(ends[0].0, t),
            around(ends[1].0, t),
            LineShow::Outline,
            part,
        );
    }
    Ok(())
}

// ---- Finding the faces in front of an edge ---------------------------------------------------

/// The faces that can hide anything, by their boxes on paper, in a grid of about as many cells
/// as faces.
struct Grid {
    origin: [f64; 2],
    cell: [f64; 2],
    count: [usize; 2],
    starts: Vec<u32>,
    items: Vec<u32>,
}

impl Grid {
    fn new(faces: &[Face]) -> Grid {
        let live: Vec<u32> = (0..faces.len() as u32)
            .filter(|&f| faces[f as usize].eye_side != 0.0)
            .collect();
        let mut bounds = [
            f64::INFINITY,
            f64::INFINITY,
            f64::NEG_INFINITY,
            f64::NEG_INFINITY,
        ];
        for &f in &live {
            let b = faces[f as usize].bounds;
            bounds = [
                bounds[0].min(b[0]),
                bounds[1].min(b[1]),
                bounds[2].max(b[2]),
                bounds[3].max(b[3]),
            ];
        }
        if live.is_empty() {
            bounds = [0.0, 0.0, 1.0, 1.0];
        }
        let width = (bounds[2] - bounds[0]).max(1.0);
        let height = (bounds[3] - bounds[1]).max(1.0);
        let cells = live.len().clamp(1, 1 << 18) as f64;
        let nx = libm::round(libm::sqrt(cells * width / height)).clamp(1.0, 4096.0);
        let ny = libm::round(cells / nx).clamp(1.0, 4096.0);
        let origin = [bounds[0], bounds[1]];
        let cell = [width / nx, height / ny];
        let count = [nx as usize, ny as usize];
        let mut starts = vec![0u32; count[0] * count[1] + 1];
        for &f in &live {
            cells_of(origin, cell, count, faces[f as usize].bounds, |c| {
                starts[c] += 1
            });
        }
        let mut total = 0;
        for start in starts.iter_mut() {
            let n = *start;
            *start = total;
            total += n;
        }
        let mut fill = starts.clone();
        let mut items = vec![0; total as usize];
        for &f in &live {
            cells_of(origin, cell, count, faces[f as usize].bounds, |c| {
                items[fill[c] as usize] = f;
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

    /// The faces whose boxes may touch `bounds`, each once.
    fn near(&self, bounds: [f64; 4], seen: &mut [u32], mark: u32, out: &mut Vec<u32>) {
        out.clear();
        if self.items.is_empty() {
            return;
        }
        cells_of(self.origin, self.cell, self.count, bounds, |c| {
            let (from, to) = (self.starts[c] as usize, self.starts[c + 1] as usize);
            for &f in &self.items[from..to] {
                if seen[f as usize] != mark {
                    seen[f as usize] = mark;
                    out.push(f);
                }
            }
        });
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

/// Where along a→b, as a share from 0 to 1, the paper point `p` lies.
fn share(a: P, b: P, p: P) -> f64 {
    let (dx, dy) = (b.x - a.x, b.y - a.y);
    ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)
}

/// Whether the paper point lies strictly inside the face: on its boundary is outside. Even-odd,
/// every side test exact.
fn strictly_inside(face: &Face, p: Coord<f64>) -> bool {
    let mut inside = false;
    for ring in &face.rings {
        for i in 0..ring.len() {
            let (c, d) = (ring[i], ring[(i + 1) % ring.len()]);
            let o = orient2d(flat(c), flat(d), p);
            if o == 0.0
                && p.x >= c.x.min(d.x)
                && p.x <= c.x.max(d.x)
                && p.y >= c.y.min(d.y)
                && p.y <= c.y.max(d.y)
            {
                return false;
            }
            if (c.y > p.y) != (d.y > p.y) && ((d.y > c.y && o > 0.0) || (d.y < c.y && o < 0.0)) {
                inside = !inside;
            }
        }
    }
    inside
}

/// The stretches of a→b between `lo` and `hi` that lie strictly inside the face on paper.
fn inside(
    face: &Face,
    a: P,
    b: P,
    (lo, hi): (f64, f64),
    breaks: &mut Vec<f64>,
    out: &mut Vec<(f64, f64)>,
) {
    breaks.clear();
    breaks.push(lo);
    breaks.push(hi);
    let (pa, pb) = (flat(a), flat(b));
    for ring in &face.rings {
        for i in 0..ring.len() {
            let (mut c, mut d) = (ring[i], ring[(i + 1) % ring.len()]);
            if order(c, d) == Ordering::Greater {
                std::mem::swap(&mut c, &mut d);
            }
            let (pc, pd) = (flat(c), flat(d));
            let (oc, od) = (orient2d(pa, pb, pc), orient2d(pa, pb, pd));
            if (oc > 0.0 && od > 0.0) || (oc < 0.0 && od < 0.0) {
                continue;
            }
            if oc == 0.0 && od == 0.0 {
                breaks.push(share(a, b, c));
                breaks.push(share(a, b, d));
                continue;
            }
            let (oa, ob) = (orient2d(pc, pd, pa), orient2d(pc, pd, pb));
            if (oa > 0.0 && ob > 0.0) || (oa < 0.0 && ob < 0.0) || oa == ob {
                continue;
            }
            breaks.push(oa / (oa - ob));
        }
    }
    breaks.retain(|t| *t >= lo && *t <= hi);
    breaks.sort_by(f64::total_cmp);
    breaks.dedup();
    for w in breaks.windows(2) {
        let (t0, t1) = (w[0], w[1]);
        let m = (t0 + t1) * 0.5;
        let p = Coord {
            x: a.x + (b.x - a.x) * m,
            y: a.y + (b.y - a.y) * m,
        };
        if strictly_inside(face, p) {
            match out.last_mut() {
                Some(last) if last.1 == t0 => last.1 = t1,
                _ => out.push((t0, t1)),
            }
        }
    }
}

/// The share of a→b that lies behind the face's plane, seen from the eye; none when no point
/// does. A point in the plane is not behind it.
fn behind(face: &Face, a: P, b: P) -> Option<(f64, f64)> {
    let (va, vb) = (against(face, a), against(face, b));
    if va >= 0.0 && vb >= 0.0 {
        return None;
    }
    if va <= 0.0 && vb <= 0.0 {
        return Some((0.0, 1.0));
    }
    let t = va / (va - vb);
    Some(if va < 0.0 { (0.0, t) } else { (t, 1.0) })
}

/// A stretch of an edge, as a share from `t0` to `t1`, with how many faces hide it, their parts,
/// and whether it is seen through glass.
#[derive(Clone, PartialEq)]
struct Stretch {
    t0: f64,
    t1: f64,
    qi: u32,
    by: Vec<u32>,
    glass: bool,
}

/// What the search keeps from edge to edge, so it allocates once.
struct Scratch {
    seen: Vec<u32>,
    mark: u32,
    near: Vec<u32>,
    opaque: Vec<(f64, f64, u32)>,
    glass: Vec<(f64, f64)>,
    spans: Vec<(f64, f64)>,
    breaks: Vec<f64>,
}

fn covered(spans: &[(f64, f64, u32)]) -> bool {
    let mut sorted: Vec<(f64, f64)> = spans.iter().map(|s| (s.0, s.1)).collect();
    sorted.sort_by(|p, q| p.0.total_cmp(&q.0));
    let mut reach = 0.0;
    for (t0, t1) in sorted {
        if t0 > reach {
            return false;
        }
        reach = f64::max(reach, t1);
    }
    reach >= 1.0
}

/// The edge cut into stretches by the faces in front of it.
fn hide(
    edge: &Edge,
    faces: &[Face],
    grid: &Grid,
    scratch: &mut Scratch,
    all: bool,
) -> Vec<Stretch> {
    let (a, b) = (edge.a, edge.b);
    let bounds = [a.x.min(b.x), a.y.min(b.y), a.x.max(b.x), a.y.max(b.y)];
    let far = a.z.max(b.z);
    scratch.mark = scratch.mark.wrapping_add(1);
    if scratch.mark == 0 {
        scratch.seen.iter_mut().for_each(|s| *s = 0);
        scratch.mark = 1;
    }
    let mut near = std::mem::take(&mut scratch.near);
    grid.near(bounds, &mut scratch.seen, scratch.mark, &mut near);
    near.retain(|&f| {
        let face = &faces[f as usize];
        face.near < far
            && !edge.owners.contains(&f)
            && face.bounds[0] <= bounds[2]
            && face.bounds[2] >= bounds[0]
            && face.bounds[1] <= bounds[3]
            && face.bounds[3] >= bounds[1]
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
        let Some(span) = behind(face, a, b) else {
            continue;
        };
        if span.1 <= span.0 {
            continue;
        }
        scratch.spans.clear();
        inside(face, a, b, span, &mut scratch.breaks, &mut scratch.spans);
        if scratch.spans.is_empty() {
            continue;
        }
        if face.glass {
            scratch.glass.extend_from_slice(&scratch.spans);
        } else {
            scratch
                .opaque
                .extend(scratch.spans.iter().map(|&(t0, t1)| (t0, t1, f)));
            if !all && covered(&scratch.opaque) {
                break;
            }
        }
    }
    scratch.near = near;

    let mut ts = vec![0.0, 1.0];
    ts.extend(scratch.opaque.iter().flat_map(|s| [s.0, s.1]));
    ts.extend(scratch.glass.iter().flat_map(|s| [s.0, s.1]));
    ts.sort_by(f64::total_cmp);
    ts.dedup();
    let mut stretches: Vec<Stretch> = Vec::new();
    for w in ts.windows(2) {
        let (t0, t1) = (w[0], w[1]);
        let m = (t0 + t1) * 0.5;
        let mut qi = 0;
        let mut by: Vec<u32> = Vec::new();
        for s in scratch.opaque.iter().filter(|s| s.0 <= m && m <= s.1) {
            qi += 1;
            by.push(faces[s.2 as usize].part);
        }
        by.sort_unstable();
        by.dedup();
        let glass = scratch.glass.iter().any(|s| s.0 <= m && m <= s.1);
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

/// Chords to a full turn when a round is checked against the faces in front of it: on a column
/// 400 mm across, a chord strays under half a millimetre from the curve.
const CHORDS_PER_TURN: f64 = 48.0;

/// A round cut into arcs by the faces in front of it, each as the turn it runs from and to and
/// how it is hidden. It is checked as short chords, so where an arc goes behind a face is right to
/// within a chord's distance from the curve.
fn hide_round(
    round: &Round,
    view: &View,
    faces: &[Face],
    grid: &Grid,
    scratch: &mut Scratch,
    all: bool,
) -> Vec<Stretch> {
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
    let mut arcs: Vec<Stretch> = Vec::new();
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
            let edge = Edge {
                a: round.at(view, t0),
                b: round.at(view, t1),
                kind: round.kind,
                part: round.part,
                owners: Vec::new(),
            };
            for mut stretch in hide(&edge, faces, grid, scratch, all) {
                (stretch.t0, stretch.t1) =
                    (t0 + (t1 - t0) * stretch.t0, t0 + (t1 - t0) * stretch.t1);
                if behind_body {
                    stretch.qi += 1;
                    if let Err(i) = stretch.by.binary_search(&round.part) {
                        stretch.by.insert(i, round.part);
                    }
                }
                match arcs.last_mut() {
                    Some(last)
                        if last.qi == stretch.qi
                            && last.by == stretch.by
                            && last.glass == stretch.glass =>
                    {
                        last.t1 = stretch.t1;
                    }
                    _ => arcs.push(stretch),
                }
            }
        }
    }
    arcs
}

// ---- One line on paper, drawn once -----------------------------------------------------------

/// The line on paper a stretch lies on, as a key that pieces on one line share exactly.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Track {
    /// Through whole-number points on paper (a plan, an elevation, a section): its direction in
    /// lowest terms and its offset.
    Paper(i64, i64, i128),
    /// Through whole-micrometre points of the building, in a turned view: the line in the
    /// building, as its direction in lowest terms and its moment (Plücker's coordinates), so two
    /// edges on one line meet however their points round on paper; and which coordinate on paper
    /// runs along it.
    Solid([i64; 3], [i128; 3], u8),
    /// Otherwise: its unit direction and offset on paper.
    Float(u64, u64, u64),
}

fn gcd(mut a: u64, mut b: u64) -> u64 {
    while b != 0 {
        (a, b) = (b, a % b);
    }
    a
}

/// 0 when a line in direction (dx, dy) on paper runs more across than up, else 1.
fn across(dx: f64, dy: f64) -> u8 {
    u8::from(dx.abs() < dy.abs())
}

impl Track {
    fn of(view: &View, a: P, b: P) -> Track {
        if whole(a.x) && whole(a.y) && whole(b.x) && whole(b.y) {
            let (mut dx, mut dy) = ((b.x - a.x) as i64, (b.y - a.y) as i64);
            let g = gcd(dx.unsigned_abs(), dy.unsigned_abs()).max(1) as i64;
            (dx, dy) = (dx / g, dy / g);
            if dx < 0 || (dx == 0 && dy < 0) {
                (dx, dy) = (-dx, -dy);
            }
            let offset = dy as i128 * a.x as i128 - dx as i128 * a.y as i128;
            return Track::Paper(dx, dy, offset);
        }
        if a.w.iter().chain(&b.w).all(|&v| whole(v)) {
            let mut d = [0i64; 3];
            for k in 0..3 {
                d[k] = (b.w[k] - a.w[k]) as i64;
            }
            let g = d.iter().fold(0, |g, v| gcd(g, v.unsigned_abs())).max(1) as i64;
            d = d.map(|v| v / g);
            if d.iter().find(|&&v| v != 0).is_some_and(|&v| v < 0) {
                d = d.map(|v| -v);
            }
            let (p, q) = (a.w.map(|v| v as i128), d.map(i128::from));
            let moment = [
                p[1] * q[2] - p[2] * q[1],
                p[2] * q[0] - p[0] * q[2],
                p[0] * q[1] - p[1] * q[0],
            ];
            let on_paper = view.vector(d.map(|v| v as f64));
            return Track::Solid(d, moment, across(on_paper[0], on_paper[1]));
        }
        let (dx, dy) = (b.x - a.x, b.y - a.y);
        let length = libm::sqrt(dx * dx + dy * dy);
        let (mut nx, mut ny) = (dx / length + 0.0, dy / length + 0.0);
        if nx < 0.0 || (nx == 0.0 && ny < 0.0) {
            (nx, ny) = (0.0 - nx, 0.0 - ny);
        }
        let offset = ny * a.x - nx * a.y + 0.0;
        Track::Float(nx.to_bits(), ny.to_bits(), offset.to_bits())
    }

    /// Where along the line a point lies: its x when the line runs more across than up, else its
    /// y, so the measure is one of the point's own coordinates.
    fn along(self, p: P) -> f64 {
        let axis = match self {
            Track::Paper(dx, dy, _) => across(dx as f64, dy as f64),
            Track::Solid(_, _, axis) => axis,
            Track::Float(nx, ny, _) => across(f64::from_bits(nx), f64::from_bits(ny)),
        };
        if axis == 0 { p.x } else { p.y }
    }
}

/// A stretch on its line on paper, from `s0` to `s1` along it.
struct Piece {
    s0: f64,
    s1: f64,
    p0: P,
    p1: P,
    kind: LineShow,
    qi: u32,
    by: Vec<u32>,
    glass: bool,
    part: u32,
}

impl Piece {
    fn depth(&self, s: f64) -> f64 {
        self.p0.z + (self.p1.z - self.p0.z) * ((s - self.s0) / (self.s1 - self.s0))
    }

    fn same(&self, other: &Piece) -> bool {
        self.part == other.part
            && self.kind == other.kind
            && self.qi == other.qi
            && self.by == other.by
            && self.glass == other.glass
    }
}

/// A stretch of an edge, to be drawn as `kind`, put on its line on paper.
fn add_piece(
    tracks: &mut BTreeMap<Track, Vec<Piece>>,
    track: Track,
    (p, q): (P, P),
    kind: LineShow,
    stretch: &Stretch,
    part: u32,
) {
    let (s0, s1) = (track.along(p), track.along(q));
    if s0 == s1 {
        return;
    }
    let (p, q, s0, s1) = if s0 < s1 {
        (p, q, s0, s1)
    } else {
        (q, p, s1, s0)
    };
    tracks.entry(track).or_default().push(Piece {
        s0,
        s1,
        p0: p,
        p1: q,
        kind,
        qi: stretch.qi,
        by: stretch.by.clone(),
        glass: stretch.glass,
        part,
    });
}

/// Two breaks on one line on paper closer than this, in micrometres (a nanometre), differ only by
/// rounding: in a turned view, two edges that end at one point of the building may land an ulp
/// apart on paper.
const ROUNDING: f64 = 1e-3;

/// The pieces of one line on paper, drawn once: where several lie over each other, a seen one
/// wins over a hidden one, then the nearest, then by kind and part. On one line of the building
/// (`one_line`) every piece is at the same depth wherever they overlap, so depth is not asked:
/// only its rounding could tell them apart. Between two breaks closer than [`ROUNDING`] no line
/// starts: the line being drawn runs on through, so no line of no length comes out.
fn merge(mut pieces: Vec<Piece>, one_line: bool, out: &mut Vec<Drawn>) {
    let mut breaks: Vec<(f64, P)> = pieces
        .iter()
        .flat_map(|p| [(p.s0, p.p0), (p.s1, p.p1)])
        .collect();
    breaks.sort_by(|x, y| x.0.total_cmp(&y.0));
    breaks.dedup_by(|x, y| x.0 == y.0);
    pieces.sort_by(|x, y| x.s0.total_cmp(&y.s0));
    let mut active: Vec<usize> = Vec::new();
    let mut next = 0;
    // The line being drawn: its piece, where it starts and ends, and its least depth.
    let mut run: Option<(usize, P, P, f64)> = None;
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
                    if one_line {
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
                out.push(Drawn::line(&pieces[i], from, to, depth));
            }
            continue;
        };
        let depth = pieces[best].depth(u).min(pieces[best].depth(v));
        run = match run.take() {
            Some((i, from, _, d)) if pieces[i].same(&pieces[best]) => {
                Some((i, from, pv, d.min(depth)))
            }
            Some((i, from, to, d)) => {
                out.push(Drawn::line(&pieces[i], from, to, d));
                Some((best, pu, pv, depth))
            }
            None => Some((best, pu, pv, depth)),
        };
    }
    if let Some((i, from, to, depth)) = run {
        out.push(Drawn::line(&pieces[i], from, to, depth));
    }
}

/// An arc's centre and half-axes on paper, and the turn it runs from and to.
type Arc = ([f64; 2], [[f64; 2]; 2], [f64; 2]);

/// A line ready for the answer, still in micrometres of the view.
struct Drawn {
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
    fn line(piece: &Piece, from: P, to: P, depth: f64) -> Drawn {
        Drawn {
            part: piece.part,
            kind: piece.kind,
            depth,
            points: [[from.x, from.y], [to.x, to.y]],
            arc: None,
            qi: piece.qi,
            by: piece.by.clone(),
            glass: piece.glass,
        }
    }

    /// A stretch of a round, from turn `t0` to `t1`, drawn as `kind`.
    fn arc(round: &Round, view: &View, kind: LineShow, stretch: Stretch) -> Drawn {
        let centre = view.point(round.base);
        let (a, b) = (round.at(view, stretch.t0), round.at(view, stretch.t1));
        Drawn {
            part: round.part,
            kind,
            depth: centre.z,
            points: [[a.x, a.y], [b.x, b.y]],
            arc: Some((
                [centre.x, centre.y],
                round.axes(view),
                [stretch.t0, stretch.t1],
            )),
            qi: stretch.qi,
            by: stretch.by,
            glass: stretch.glass,
        }
    }

    fn compare(&self, other: &Drawn) -> Ordering {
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

    /// The answer's line: millimetres on paper at 1:1, and the depth from the eye.
    fn answer(self, names: &Names, eye: f64) -> Answer<Line> {
        let mm = |v: f64| v / MICROMETRES_PER_MILLIMETRE + 0.0;
        let part = &names.parts[self.part as usize];
        let mut numbers = vec![self.depth - eye];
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
            depth: mm(self.depth - eye),
            points: self.points.iter().map(|p| p.map(mm)).collect(),
            arc: self.arc.map(|(centre, axes, turn)| ConicArc {
                centre: centre.map(mm),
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

// ---- The drawing -----------------------------------------------------------------------------

fn draw(scene: &LineScene, ask: &LineAsk) -> Answer<Lines> {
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
    let plane = ask.cut.as_ref().and_then(Plane::new);
    let names = Names::new(scene);
    let crease = libm::cos(CREASE_DEGREES * std::f64::consts::PI / 180.0);

    let (faces, cuts) = make_faces(scene, ask, &view, plane.as_ref(), &names)?;
    let mut made = Made {
        edges: face_edges(&faces, &show, crease),
        faces,
        cuts,
        rounds: Vec::new(),
    };
    for curve in &scene.curves {
        curve_lines(curve, &mut made, ask, &view, plane.as_ref(), &names, &show)?;
    }
    let Made {
        faces,
        edges,
        cuts,
        rounds,
    } = made;

    let grid = Grid::new(&faces);
    let mut scratch = Scratch {
        seen: vec![0; faces.len()],
        mark: 0,
        near: Vec::new(),
        opaque: Vec::new(),
        glass: Vec::new(),
        spans: Vec::new(),
        breaks: Vec::new(),
    };
    let mut tracks: BTreeMap<Track, Vec<Piece>> = BTreeMap::new();
    for edge in &edges {
        let track = Track::of(&view, edge.a, edge.b);
        for stretch in hide(edge, &faces, &grid, &mut scratch, show.hidden()) {
            let kind = if stretch.qi == 0 {
                edge.kind
            } else {
                LineShow::Hidden
            };
            if !show.wants(kind) {
                continue;
            }
            let ends = (
                lerp(edge.a, edge.b, stretch.t0),
                lerp(edge.a, edge.b, stretch.t1),
            );
            add_piece(&mut tracks, track, ends, kind, &stretch, edge.part);
        }
    }
    if show.wants(LineShow::Cut) {
        // Nothing is left in front of the plane, so a cut line is seen whole.
        let seen = Stretch {
            t0: 0.0,
            t1: 1.0,
            qi: 0,
            by: Vec::new(),
            glass: false,
        };
        for cut in &cuts {
            let track = Track::of(&view, cut.a, cut.b);
            add_piece(
                &mut tracks,
                track,
                (cut.a, cut.b),
                LineShow::Cut,
                &seen,
                cut.part,
            );
        }
    }
    let mut drawn = Vec::new();
    for round in &rounds {
        for stretch in hide_round(round, &view, &faces, &grid, &mut scratch, show.hidden()) {
            let kind = if stretch.qi == 0 {
                round.kind
            } else {
                LineShow::Hidden
            };
            if show.wants(kind) {
                drawn.push(Drawn::arc(round, &view, kind, stretch));
            }
        }
    }
    for (track, pieces) in tracks {
        merge(pieces, matches!(track, Track::Solid(..)), &mut drawn);
    }
    drawn.sort_by(Drawn::compare);
    let lines = drawn
        .into_iter()
        .map(|d| d.answer(&names, view.eye))
        .collect::<Answer<Vec<Line>>>()?;
    Ok(Lines {
        lines,
        fills: Vec::new(),
        anchors: BTreeMap::new(),
    })
}
