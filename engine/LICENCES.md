# Licences of the engine's Rust crates

Read this before adding a Rust crate to `engine/`, when the licence check fails, when you need the
notices that ship with the engine, or before changing the compiler. Rust is for people who work on the
engine: anyone who installs Grid, or builds it from npm, needs only Node.

## Which licences are accepted

Grid is Apache-2.0, so a crate may be built in only if it is under one of the licences in
[`deny.toml`](deny.toml): MIT, MIT-0, Apache-2.0 (also with the LLVM exception), BSD-2-Clause,
BSD-3-Clause, BSD-3-Clause-LBNL, ISC, Zlib, Unicode-3.0, CC0-1.0, BSL-1.0, Unlicense and IJG. Everything
else fails. So does a crate fetched from any registry other than crates.io, and any crate fetched from
a git address. Crates under a copyleft licence (GPL, LGPL, AGPL, MPL, EPL) are never dependencies.

- A crate that offers a choice, such as `MIT OR Apache-2.0`, passes when at least one choice is on the
  list. That is the choice Grid takes.
- A crate that only the build or the tests need is checked like any other.
- A crate that carries C code is read by hand once, and named in the change that adds it.
- Adding a licence to the list is the owner's decision, not a contributor's.

## How it is checked

- `cargo deny` reads `deny.toml`. The Engine workflow (`.github/workflows/engine.yml`) runs it through
  `node scripts/check-licenses.mjs` on every pull request. You can run the same script yourself once
  `cargo-deny` is installed (`cargo install cargo-deny --locked --version 0.22.3`). For each crate that
  fails it prints the crate, its licence and the crates that bring it in, for example:

  ```
  symphonia@0.5.5  MPL-2.0  (brought in by app@0.1.0)
  ```

- The same script scans the engine's source for a licence header outside the list: an
  `SPDX-License-Identifier` line, or the opening words of a GNU, Mozilla or Eclipse licence. The scan is
  blunt: it also flags a line of your own comment that merely names one of those licences. Reword the
  comment.
- Until `engine/Cargo.toml` exists there are no crates, and the crate check has nothing to do. Where
  `cargo-deny` is missing, the script says the crates were not checked. In the Engine workflow
  (`GRID_REQUIRE_ENGINE_LICENCES=1`) a missing tool is a failure instead.
- A test (`scripts/__tests__/engine-licences.test.ts`) builds small workspaces with a crate named
  `symphonia` under MPL-2.0 and expects the gate to fail. It is skipped, with the reason printed, on a
  computer without `cargo-deny`; the Engine workflow runs it and a missing tool fails there.

## The notices that ship

The engine ships the licence texts and copyright lines of the crates it contains.
`node scripts/write-engine-notices.mjs [output-file]` writes them with `cargo-about`, using
[`about.toml`](about.toml) (the same list of licences) and [`about.hbs`](about.hbs) (the layout). It fails
when a crate is under a licence off the list. It is a contributor and release step: no npm script
or install hook runs it. Install the tool with `cargo install cargo-about --locked --version 0.9.3 --features cli`.

## The compiler

[`rust-toolchain.toml`](rust-toolchain.toml) pins one exact version, never `stable`. `rustup` installs
it the first time `cargo` runs in `engine/`. To move it, change the channel there and nothing else, run
the checks on every system, and say why in the change.

## The Rust checks

The Engine workflow runs on Ubuntu, Windows, an Apple silicon Mac and an Intel Mac: `cargo fmt --all
--check`, `cargo clippy --locked --workspace --all-targets -- -D warnings` and `cargo test --locked
--workspace`, plus the licence checks on Ubuntu. `Cargo.lock` is committed and every build is
`--locked`.
