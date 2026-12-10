//! The files a scene names by SHA-256 and does not carry: models, pictures, scans and simulated
//! grids. The engine is handed them beside the scene, and refuses a scene whose file is missing.

use super::error::{Answer, EngineError, MISSING_FILE};
use super::types::{IdPath, InstanceOf, Scene, TextureData};
use serde_json::Value;
use std::collections::BTreeMap;

/// A file the scene names.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct NamedFile {
    /// Its SHA-256.
    pub sha256: String,
    /// The part, texture or volume that needs it.
    pub id: IdPath,
    /// Its name in the project, or its SHA-256 when it has none.
    pub name: String,
}

/// Every file the scene names, once each, in the order of their SHA-256; for two parts that need
/// one file, the first: placings, then assemblies' placings, textures, scans and volumes.
pub fn named_files(scene: &Scene) -> Vec<NamedFile> {
    let named = |sha256: &str, id: &str, name: &str| NamedFile {
        sha256: sha256.to_string(),
        id: id.to_string(),
        name: name.to_string(),
    };
    let mut out = Vec::new();
    for placing in scene
        .instances
        .iter()
        .chain(scene.assemblies.iter().flat_map(|a| &a.instances))
    {
        if let InstanceOf::Model { model, sha256 } = &placing.of {
            out.push(named(sha256, &placing.id, model));
        }
    }
    for texture in &scene.textures {
        if let TextureData::File { file } = &texture.data {
            out.push(named(&texture.sha256, &texture.name, file));
        }
    }
    for splats in &scene.splats {
        out.push(named(&splats.sha256, &splats.id, &splats.sha256));
    }
    for volume in &scene.volumes {
        if let Some(grid) = &volume.grid {
            out.push(named(
                &grid.density.sha256,
                &volume.id,
                &grid.density.sha256,
            ));
            if let Some(temperature) = &grid.temperature {
                out.push(named(&temperature.sha256, &volume.id, &temperature.sha256));
            }
        }
    }
    out.sort_by(|a, b| a.sha256.cmp(&b.sha256));
    out.dedup_by(|later, first| later.sha256 == first.sha256);
    out
}

/// Refuses a scene with `engine/missing-file` for the first file it names that is not handed over.
pub fn missing_file(scene: &Scene, has: impl Fn(&str) -> bool) -> Answer<()> {
    for file in named_files(scene) {
        if !has(&file.sha256) {
            let mut values = BTreeMap::new();
            values.insert("name".to_string(), Value::from(file.name));
            values.insert("sha256".to_string(), Value::from(file.sha256));
            return Err(EngineError {
                code: MISSING_FILE.to_string(),
                ids: vec![file.id],
                values,
            });
        }
    }
    Ok(())
}
