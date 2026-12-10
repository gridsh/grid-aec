//! What every call may fail with: a code, the ids concerned and values. TypeScript turns the code
//! into Grid's sentence; Rust never writes one.

use super::types::IdPath;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;
use std::fmt;

/// A refusal: a code, the ids it concerns and the values its sentence is filled with.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct EngineError {
    /// Such as `engine/bad-scene`.
    pub code: String,
    /// The id paths concerned.
    pub ids: Vec<IdPath>,
    /// Text or numbers.
    pub values: BTreeMap<String, Value>,
}

/// An answer, or the refusal.
pub type Answer<T> = Result<T, EngineError>;

/// A scene or line scene broke one of the contract's rules; `values.rule` says which.
pub const BAD_SCENE: &str = "engine/bad-scene";
/// A contract's version the reader does not know.
pub const WRONG_VERSION: &str = "engine/wrong-version";
/// A file the scene names was not handed over.
pub const MISSING_FILE: &str = "engine/missing-file";

/// The rule a refused scene broke, the value of `values.rule`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Rule {
    /// The bytes around the JSON.
    Container,
    /// The JSON's text.
    Json,
    /// The `contract` field.
    Contract,
    /// A field missing, or not of its type.
    Shape,
    /// NaN, infinity, or a number past a 32-bit float.
    Finite,
    /// A number outside what its field allows.
    Range,
    /// An id path that is empty, has an empty part, or holds a `|`.
    Id,
    /// A list out of order, or an id twice in one list.
    Order,
    /// Two id paths with one 64-bit id.
    IdClash,
    /// A buffer outside the block, not at a multiple of its number size, of the wrong kind, or
    /// of the wrong count.
    Buffer,
    /// An index past its list.
    Index,
    /// A triangle or ring of zero area.
    ZeroArea,
    /// A transform with no volume.
    ZeroScale,
    /// A name that points at nothing.
    Reference,
    /// An assembly broken: its ids, its copies, or placed more than three deep.
    Assembly,
}

impl Rule {
    /// The rule's word.
    pub fn word(self) -> &'static str {
        match self {
            Rule::Container => "container",
            Rule::Json => "json",
            Rule::Contract => "contract",
            Rule::Shape => "shape",
            Rule::Finite => "finite",
            Rule::Range => "range",
            Rule::Id => "id",
            Rule::Order => "order",
            Rule::IdClash => "id-clash",
            Rule::Buffer => "buffer",
            Rule::Index => "index",
            Rule::ZeroArea => "zero-area",
            Rule::ZeroScale => "zero-scale",
            Rule::Reference => "reference",
            Rule::Assembly => "assembly",
        }
    }
}

impl EngineError {
    /// A refused scene: the rule, where (a JSON pointer), and the ids concerned.
    pub fn bad(rule: Rule, at: &str, ids: &[&str]) -> EngineError {
        EngineError::refused(rule, ids).with("at", at)
    }

    /// A refused scene with no one place to name: the container, the JSON's text, a clash of two
    /// ids, a seed's key.
    pub fn refused(rule: Rule, ids: &[&str]) -> EngineError {
        let mut values = BTreeMap::new();
        values.insert("rule".to_string(), Value::from(rule.word()));
        EngineError {
            code: BAD_SCENE.to_string(),
            ids: ids.iter().map(|s| s.to_string()).collect(),
            values,
        }
    }

    /// The same refusal with one more value.
    pub fn with(mut self, key: &str, value: impl Into<Value>) -> EngineError {
        self.values.insert(key.to_string(), value.into());
        self
    }

    /// The rule a refused scene broke, if it is one.
    pub fn rule(&self) -> Option<&str> {
        self.values.get("rule").and_then(Value::as_str)
    }
}

impl fmt::Display for EngineError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", self.code)?;
        if !self.ids.is_empty() {
            write!(f, " {:?}", self.ids)?;
        }
        for (key, value) in &self.values {
            write!(f, " {key}={value}")?;
        }
        Ok(())
    }
}

impl std::error::Error for EngineError {}
