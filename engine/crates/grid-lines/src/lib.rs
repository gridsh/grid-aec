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
//! How a view is drawn is in the `hidden` module: every decision about what hides what is the
//! sign of a determinant of whole numbers, so it is exact in every view. Curved faces are drawn as
//! true curves: a circle on paper is a conic arc, the outlines of a cylinder are found from the
//! view, not from facets. This version draws the parallel views (plan, elevation, section,
//! axonometric, exploded).

use grid_scene::{
    Answer, EngineError, LineAsk, LineDrawer, LineScene, Lines, Rule, check_line_scene,
    read_line_scene,
};

mod hidden;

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
/// The drawing would test or give more lines than the crate draws at once; `values.count` says
/// how many and `values.most` how many it allows.
pub const TOO_MANY: &str = "lines/too-many";
/// A part lies too far from the rest of the drawing for its tests to be exact; `ids` names it and
/// `values.most` gives the farthest, in metres from the drawing's middle.
pub const TOO_LARGE: &str = "lines/too-large";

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

fn draw(scene: &LineScene, ask: &LineAsk) -> Answer<Lines> {
    hidden::draw(scene, ask)
}
