//! Ids and seeds. A part's 64-bit id is the first 8 bytes, little-endian, of BLAKE3 of its id
//! path. A seed is the same of `projectId|id path|purpose|seed number`. TypeScript keys both the
//! same way (`idOf`, `seedOf`), and a test holds the two to one list of answers.
//!
//! BLAKE3 is written here from its published description: J. O'Connor, J.-P. Aumasson, S. Neves
//! and Z. Wilcox-O'Hearn, "BLAKE3: one function, fast everywhere" (2020). Only the plain hash with
//! a 32-byte answer; ids are short, so speed matters little, and the crate carries no C and needs
//! no other crate. The tests hold it to the reference implementation's answers.

use super::error::{Answer, EngineError, Rule};

const IV: [u32; 8] = [
    0x6a09_e667,
    0xbb67_ae85,
    0x3c6e_f372,
    0xa54f_f53a,
    0x510e_527f,
    0x9b05_688c,
    0x1f83_d9ab,
    0x5be0_cd19,
];
/// Where each message word moves from one round to the next.
const SCHEDULE: [usize; 16] = [2, 6, 3, 10, 7, 0, 4, 13, 1, 11, 12, 5, 9, 14, 15, 8];
const FIRST_BLOCK: u32 = 1;
const LAST_BLOCK: u32 = 2;
const JOIN: u32 = 4;
const ROOT: u32 = 8;
const BLOCK: usize = 64;
const CHUNK: usize = 1024;

/// The largest seed number: 2^53 − 1, the largest whole number TypeScript holds exactly.
pub const LARGEST_SEED: u64 = (1 << 53) - 1;

/// Mixes two message words into four words of the state.
#[allow(clippy::too_many_arguments)]
fn quarter(v: &mut [u32; 16], a: usize, b: usize, c: usize, d: usize, x: u32, y: u32) {
    v[a] = v[a].wrapping_add(v[b]).wrapping_add(x);
    v[d] = (v[d] ^ v[a]).rotate_right(16);
    v[c] = v[c].wrapping_add(v[d]);
    v[b] = (v[b] ^ v[c]).rotate_right(12);
    v[a] = v[a].wrapping_add(v[b]).wrapping_add(y);
    v[d] = (v[d] ^ v[a]).rotate_right(8);
    v[c] = v[c].wrapping_add(v[d]);
    v[b] = (v[b] ^ v[c]).rotate_right(7);
}

/// Seven rounds over one 64-byte block; the first eight words of the result.
fn compress(
    chaining: &[u32; 8],
    block: &[u32; 16],
    counter: u64,
    length: u32,
    flags: u32,
) -> [u32; 8] {
    let mut v = [0u32; 16];
    v[..8].copy_from_slice(chaining);
    v[8..12].copy_from_slice(&IV[..4]);
    v[12] = counter as u32;
    v[13] = (counter >> 32) as u32;
    v[14] = length;
    v[15] = flags;
    let mut m = *block;
    for round in 0..7 {
        quarter(&mut v, 0, 4, 8, 12, m[0], m[1]);
        quarter(&mut v, 1, 5, 9, 13, m[2], m[3]);
        quarter(&mut v, 2, 6, 10, 14, m[4], m[5]);
        quarter(&mut v, 3, 7, 11, 15, m[6], m[7]);
        quarter(&mut v, 0, 5, 10, 15, m[8], m[9]);
        quarter(&mut v, 1, 6, 11, 12, m[10], m[11]);
        quarter(&mut v, 2, 7, 8, 13, m[12], m[13]);
        quarter(&mut v, 3, 4, 9, 14, m[14], m[15]);
        if round < 6 {
            m = std::array::from_fn(|i| m[SCHEDULE[i]]);
        }
    }
    std::array::from_fn(|i| v[i] ^ v[i + 8])
}

/// Up to 64 bytes as 16 little-endian words, zero after their end.
fn words(bytes: &[u8]) -> [u32; 16] {
    let mut padded = [0u8; BLOCK];
    padded[..bytes.len()].copy_from_slice(bytes);
    std::array::from_fn(|i| {
        u32::from_le_bytes([
            padded[4 * i],
            padded[4 * i + 1],
            padded[4 * i + 2],
            padded[4 * i + 3],
        ])
    })
}

/// The last compression of a chunk or a join, kept until it is known whether it is the root.
struct Pending {
    chaining: [u32; 8],
    block: [u32; 16],
    counter: u64,
    length: u32,
    flags: u32,
}

impl Pending {
    fn chaining_value(&self) -> [u32; 8] {
        compress(
            &self.chaining,
            &self.block,
            self.counter,
            self.length,
            self.flags,
        )
    }
}

/// A chunk of at most 1024 bytes, every block but the last compressed.
fn chunk(bytes: &[u8], index: u64) -> Pending {
    let blocks = bytes.len().div_ceil(BLOCK).max(1);
    let mut chaining = IV;
    for b in 0..blocks - 1 {
        let flags = if b == 0 { FIRST_BLOCK } else { 0 };
        chaining = compress(
            &chaining,
            &words(&bytes[b * BLOCK..(b + 1) * BLOCK]),
            index,
            BLOCK as u32,
            flags,
        );
    }
    let last = &bytes[(blocks - 1) * BLOCK..];
    let first = if blocks == 1 { FIRST_BLOCK } else { 0 };
    Pending {
        chaining,
        block: words(last),
        counter: index,
        length: last.len() as u32,
        flags: first | LAST_BLOCK,
    }
}

fn join(left: &[u32; 8], right: &[u32; 8]) -> Pending {
    let mut block = [0u32; 16];
    block[..8].copy_from_slice(left);
    block[8..].copy_from_slice(right);
    Pending {
        chaining: IV,
        block,
        counter: 0,
        length: BLOCK as u32,
        flags: JOIN,
    }
}

/// BLAKE3's 32-byte hash.
pub fn blake3(bytes: &[u8]) -> [u8; 32] {
    let chunks = bytes.len().div_ceil(CHUNK).max(1);
    // The chaining values of whole subtrees not yet joined: after chunk n + 1, one join for each
    // trailing zero bit of n + 1.
    let mut stack: Vec<[u32; 8]> = Vec::new();
    for c in 0..chunks - 1 {
        let mut value = chunk(&bytes[c * CHUNK..(c + 1) * CHUNK], c as u64).chaining_value();
        let mut total = c + 1;
        while total & 1 == 0 {
            let left = stack.pop().unwrap_or(IV);
            value = join(&left, &value).chaining_value();
            total >>= 1;
        }
        stack.push(value);
    }
    let mut last = chunk(&bytes[(chunks - 1) * CHUNK..], (chunks - 1) as u64);
    while let Some(left) = stack.pop() {
        last = join(&left, &last.chaining_value());
    }
    let root = compress(
        &last.chaining,
        &last.block,
        0,
        last.length,
        last.flags | ROOT,
    );
    let mut out = [0u8; 32];
    for (i, word) in root.iter().enumerate() {
        out[4 * i..4 * i + 4].copy_from_slice(&word.to_le_bytes());
    }
    out
}

fn first_eight(bytes: &[u8]) -> u64 {
    let hash = blake3(bytes);
    u64::from_le_bytes([
        hash[0], hash[1], hash[2], hash[3], hash[4], hash[5], hash[6], hash[7],
    ])
}

/// The 64-bit id of an id path.
pub fn id_of(path: &str) -> u64 {
    first_eight(path.as_bytes())
}

/// The seed of one purpose of one part: `n` is a whole number from 0 to 2^53 − 1, and no part of
/// the key may hold the `|` that joins them.
pub fn seed_of(project_id: &str, path: &str, purpose: &str, n: u64) -> Answer<u64> {
    if n > LARGEST_SEED {
        return Err(EngineError::refused(Rule::Range, &[path]));
    }
    if [project_id, path, purpose]
        .iter()
        .any(|part| part.contains('|'))
    {
        return Err(EngineError::refused(Rule::Id, &[path]));
    }
    Ok(first_eight(
        format!("{project_id}|{path}|{purpose}|{n}").as_bytes(),
    ))
}

/// Whether an id path can be one: not empty, no empty part between slashes, and no `|`.
pub fn is_id_path(path: &str) -> bool {
    !path.is_empty() && !path.contains('|') && path.split('/').all(|part| !part.is_empty())
}
