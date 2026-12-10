//! The `.gridscene` file: 8 bytes `GRIDSCN1`; the JSON's length in bytes, a 32-bit little-endian
//! whole number and a multiple of 16; a 32-bit zero; the JSON, padded with spaces to that length;
//! then the binary block, which the JSON's buffers point into. The block starts 16 bytes after a
//! multiple of 16, so a buffer laid at a multiple of its number size is aligned in memory too.
//!
//! The JSON is written with every object's keys in the byte order of their UTF-8, the same text
//! every time.

use super::check::{LINE, SCENE, check_line_scene, check_scene, not_finite, read_json};
use super::error::{Answer, EngineError, Rule};
use super::lines::LineScene;
use super::types::Scene;
use serde::Serialize;
use serde_json::Value;

/// The first 8 bytes of a scene file.
pub const SCENE_MAGIC: &[u8; 8] = b"GRIDSCN1";
/// The scene's `contract`.
pub const SCENE_CONTRACT: &str = "grid-scene";
/// The scene's version this crate reads and writes.
pub const SCENE_VERSION: u32 = 1;
/// The line scene's `contract`.
pub const LINE_SCENE_CONTRACT: &str = "grid-line-scene";
/// The line scene's version this crate reads and writes.
pub const LINE_SCENE_VERSION: u32 = 1;

const HEAD: usize = 16;

/// A scene read from a file, and its binary block.
#[derive(Clone, Debug, PartialEq)]
pub struct ReadScene<'a> {
    /// The scene.
    pub scene: Scene,
    /// The bytes after the JSON.
    pub block: &'a [u8],
}

fn container() -> EngineError {
    EngineError::refused(Rule::Container, &[])
}

fn word(bytes: &[u8], at: usize) -> u32 {
    let mut four = [0u8; 4];
    four.copy_from_slice(&bytes[at..at + 4]);
    u32::from_le_bytes(four)
}

/// The JSON, with its padding, and the binary block of a scene file.
pub fn split_scene(bytes: &[u8]) -> Answer<(&[u8], &[u8])> {
    if bytes.len() < HEAD || &bytes[..8] != SCENE_MAGIC || word(bytes, 12) != 0 {
        return Err(container());
    }
    let length = word(bytes, 8) as usize;
    if !length.is_multiple_of(16) || length > bytes.len() - HEAD {
        return Err(container());
    }
    Ok((&bytes[HEAD..HEAD + length], &bytes[HEAD + length..]))
}

/// A scene file of JSON text shorter than 4 GiB and a block, the JSON padded with spaces. It does
/// not read the JSON: `write_scene` writes a scene the rules allow.
pub fn frame_scene(json: &[u8], block: &[u8]) -> Vec<u8> {
    let padded = json.len().div_ceil(16) * 16;
    let mut out = Vec::with_capacity(HEAD + padded + block.len());
    out.extend_from_slice(SCENE_MAGIC);
    out.extend_from_slice(&(padded as u32).to_le_bytes());
    out.extend_from_slice(&0u32.to_le_bytes());
    out.extend_from_slice(json);
    out.resize(HEAD + padded, b' ');
    out.extend_from_slice(block);
    out
}

/// Reads a scene file and holds it to every rule of the contract.
pub fn read_scene(bytes: &[u8]) -> Answer<ReadScene<'_>> {
    let (json, block) = split_scene(bytes)?;
    let scene: Scene = read_json(json, &SCENE)?;
    check_scene(&scene, block)?;
    Ok(ReadScene { scene, block })
}

/// The JSON of a value, every object's keys in byte order. Refuses NaN and infinity, which JSON
/// would write as null.
fn canonical<T: Serialize>(value: &T) -> Answer<Vec<u8>> {
    not_finite(value)?;
    let shape = || EngineError::refused(Rule::Shape, &[]);
    // serde writes a 32-bit number in the fewest digits that read back as it; read as a JSON
    // value, the keys of every object sort.
    let direct = serde_json::to_vec(value).map_err(|_| shape())?;
    let sorted: Value = serde_json::from_slice(&direct).map_err(|_| shape())?;
    serde_json::to_vec(&sorted).map_err(|_| shape())
}

/// Writes a scene file, and reads it back to hold it to every rule of the contract first.
pub fn write_scene(scene: &Scene, block: &[u8]) -> Answer<Vec<u8>> {
    let json = canonical(scene)?;
    if json.len() > (u32::MAX as usize) - 15 {
        return Err(container());
    }
    let bytes = frame_scene(&json, block);
    read_scene(&bytes)?;
    Ok(bytes)
}

/// Reads a line scene's JSON and holds it to every rule of the contract.
pub fn read_line_scene(json: &[u8]) -> Answer<LineScene> {
    let scene: LineScene = read_json(json, &LINE)?;
    check_line_scene(&scene)?;
    Ok(scene)
}

/// Writes a line scene's JSON, and reads it back to hold it to every rule of the contract first.
pub fn write_line_scene(scene: &LineScene) -> Answer<Vec<u8>> {
    let json = canonical(scene)?;
    read_line_scene(&json)?;
    Ok(json)
}
