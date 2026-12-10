//! The contracts between Grid's TypeScript and its engine, and their reading and checking.
//!
//! TypeScript (`packages/floorplan/src/picture/contracts/`) is the source of truth; every type
//! here mirrors one there, field for field, and reads the same JSON.

pub mod scene;

pub use scene::*;
