//! The scene: everything the engine needs to film, written by TypeScript and read here; the
//! line scene line drawings are made from; and what every call may fail with.
//!
//! Lengths are metres in 32-bit floats, relative to a 64-bit origin, so a building far from its
//! datum is as precise as one at 0; Z is up; angles are radians; transforms are three rows of
//! four, the last column the translation; colours are linear, Rec.709 primaries. Every part is
//! named by an id path, and its 64-bit id is the first 8 bytes of BLAKE3 of the path. Every list
//! is in the byte order of its ids, so one plan gives one scene, byte for byte.

mod check;
mod container;
mod error;
mod files;
mod finite;
mod ids;
mod lines;
mod types;

pub use check::{check_line_scene, check_scene, check_scene_with};
pub use container::*;
pub use error::*;
pub use files::*;
pub use ids::*;
pub use lines::*;
pub use types::*;
