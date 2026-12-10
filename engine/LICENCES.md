# Licences of the engine's Rust crates

Read this before adding a Rust crate to `engine/`, when the licence check turns red, or before
changing the compiler. Rust is for people who work on the engine: everyone who installs Grid, or
builds it from npm, needs only Node.

## What is allowed

Grid is Apache-2.0, so every crate it builds in must be under one of these licences, listed in
[`deny.toml`](deny.toml): MIT, MIT-0, Apache-2.0 (with or without the LLVM exception), BSD-2-Clause,
BSD-3-Clause, BSD-3-Clause-LBNL (for files adapted from Mitsuba 3 or Radiance), ISC, Zlib,
Unicode-3.0, CC0-1.0, BSL-1.0, Unlicense and IJG. Any other licence fails, and so does a crate from
a registry other than crates.io or from a git address. GPL, LGPL, AGPL, MPL and EPL code is never a
dependency, and is never pasted or ported into Grid; it may be read, and Grid's own code written
differently.

- A crate that offers a choice (`MIT OR Apache-2.0`) passes when one side is on the list; that is
  the side Grid uses.
- A crate only the build or the tests need is checked the same as any other.
- A crate with C code inside is read by hand once, and listed in the change that adds it.
- Adding a licence to the list is the owner's decision, never an agent's.

## How it is checked

- `cargo deny --manifest-path engine/Cargo.toml check licenses bans sources` runs in the Engine
  workflow (`.github/workflows/engine.yml`) on every pull request, and `node scripts/check-licenses.mjs`
  runs it for you, if `cargo-deny` is installed (`cargo install cargo-deny --locked --version 0.22.3`).
  It prints each crate that fails, its licence and the crates that bring it in, for example:

  ```
  symphonia@0.5.5  MPL-2.0  (brought in by app@0.1.0)
  ```

- The same script scans the engine's source for a licence header outside the list: an
  `SPDX-License-Identifier` line, or the words of a GNU, Mozilla or Eclipse licence header.
- Until `engine/Cargo.toml` exists there are no crates, and the crate check does nothing. Where
  `cargo-deny` is not installed it says the crates were not checked; in the Engine workflow
  (`GRID_REQUIRE_ENGINE_LICENCES=1`) that is a failure.

## The compiler

[`rust-toolchain.toml`](rust-toolchain.toml) pins one exact version, never `stable`. `rustup` installs
it the first time you run `cargo` in `engine/`. To move it, change the channel there and nothing else,
run the checks on every system, and say why in the change.

## The Rust checks

The Engine workflow runs on Ubuntu, Windows, an Apple silicon Mac and an Intel Mac: `cargo fmt --all
--check`, `cargo clippy --locked --workspace --all-targets -- -D warnings` and `cargo test --locked
--workspace`, plus the licence check on Ubuntu. `Cargo.lock` is committed and every build is
`--locked`.
