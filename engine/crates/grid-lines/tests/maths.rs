//! The same lines on every system. Rust's standard library leaves `sin`, `cos`, `atan2`, `powi`
//! and their kin to each platform's own maths library, whose last digit differs from one system to
//! the next, so the native and WebAssembly builds could disagree. The crate calls them from the
//! `libm` crate instead, the same software everywhere, and this test fails on any call to the
//! standard library's.

use std::path::{Path, PathBuf};

/// Float methods of the standard library whose result may differ by platform, or that this crate
/// leaves to `libm` so that every number has one source.
const PLATFORM_MATHS: &[&str] = &[
    "sin",
    "cos",
    "tan",
    "asin",
    "acos",
    "atan",
    "atan2",
    "sin_cos",
    "sinh",
    "cosh",
    "tanh",
    "asinh",
    "acosh",
    "atanh",
    "exp",
    "exp2",
    "exp_m1",
    "ln",
    "log",
    "log2",
    "log10",
    "ln_1p",
    "powi",
    "powf",
    "cbrt",
    "hypot",
    "sqrt",
    "mul_add",
    "rem_euclid",
    "div_euclid",
    "fract",
    "round",
    "floor",
    "ceil",
    "trunc",
];

fn sources(dir: &Path, out: &mut Vec<PathBuf>) {
    for entry in std::fs::read_dir(dir).unwrap() {
        let path = entry.unwrap().path();
        if path.is_dir() {
            sources(&path, out);
        } else if path.extension().is_some_and(|e| e == "rs") {
            out.push(path);
        }
    }
}

/// The code of a Rust file without its comments, which may name a function without calling it.
fn code(text: &str) -> String {
    text.lines()
        .map(|line| line.split("//").next().unwrap_or(""))
        .collect::<Vec<_>>()
        .join("\n")
}

/// Every call of a platform maths function in `code`: `x.sin(` or `f64::sin(`.
fn platform_calls(code: &str) -> Vec<String> {
    let mut found = Vec::new();
    for name in PLATFORM_MATHS {
        for call in [
            format!(".{name}("),
            format!("f64::{name}("),
            format!("f32::{name}("),
        ] {
            if code.contains(&call) {
                found.push(call);
            }
        }
    }
    found
}

#[test]
fn the_crate_calls_no_maths_function_of_the_platform() {
    let mut files = Vec::new();
    sources(
        &PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("src"),
        &mut files,
    );
    assert!(!files.is_empty());
    let mut found = Vec::new();
    for file in &files {
        let text = std::fs::read_to_string(file).unwrap();
        for call in platform_calls(&code(&text)) {
            found.push(format!("{}: {call}", file.display()));
        }
    }
    assert_eq!(found, Vec::<String>::new());
}

#[test]
fn the_crate_uses_libm_for_its_maths() {
    let mut files = Vec::new();
    sources(
        &PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("src"),
        &mut files,
    );
    let text: String = files
        .iter()
        .map(|file| std::fs::read_to_string(file).unwrap())
        .collect();
    for name in ["libm::sqrt(", "libm::cos(", "libm::sin(", "libm::atan2("] {
        assert!(text.contains(name), "{name}");
    }
}

#[test]
fn the_check_finds_a_call_where_one_is_written() {
    assert_eq!(platform_calls("let a = x.sin();"), vec![".sin("]);
    assert_eq!(
        platform_calls("let a = f64::atan2(y, x);"),
        vec!["f64::atan2("]
    );
    assert_eq!(
        platform_calls("let a = libm::sin(x);"),
        Vec::<String>::new()
    );
    assert_eq!(code("let a = 1; // x.cos() in words"), "let a = 1; ");
}
