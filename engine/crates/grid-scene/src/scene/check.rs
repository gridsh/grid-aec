//! The contract's rules. A scene is refused with `engine/bad-scene`, `values.rule` naming the rule
//! it broke and `values.at` the place, a JSON pointer. TypeScript holds a scene to the same rules
//! in the same order (`checkScene`), so the two refuse one fault with one code, rule and place.
//!
//! The order: the contract and its version; numbers JSON cannot hold; the shape; ranges; id paths;
//! the order of lists; assemblies' names and copies; ids that clash; buffers, and the numbers in
//! them; materials' inputs and other indices; names that point at nothing; transforms with no
//! volume; and assemblies placed too deep.

use super::container::{LINE_SCENE_CONTRACT, LINE_SCENE_VERSION, SCENE_CONTRACT, SCENE_VERSION};
use super::error::{Answer, EngineError, Rule, WRONG_VERSION};
use super::finite::first_not_finite;
use super::ids::{LARGEST_SEED, id_of, is_id_path};
use super::lines::LineScene;
use super::types::*;
use serde::Serialize;
use serde::de::DeserializeOwned;
use serde_json::Value;
use std::collections::{BTreeMap, HashMap, HashSet};

/// What a document is: its contract, its version, and where it keeps numbers at 64 bits.
pub(crate) struct Document {
    contract: &'static str,
    version: u32,
    wide: fn(&[String]) -> bool,
}

pub(crate) const SCENE: Document = Document {
    contract: SCENE_CONTRACT,
    version: SCENE_VERSION,
    wide: scene_wide,
};
pub(crate) const LINE: Document = Document {
    contract: LINE_SCENE_CONTRACT,
    version: LINE_SCENE_VERSION,
    wide: line_wide,
};

/// Where a scene keeps a number at 64 bits: the origin, and recipes' and patterns' settings.
fn scene_wide(p: &[String]) -> bool {
    let is = |i: usize, word: &str| p.get(i).is_some_and(|s| s == word);
    (is(0, "origin") && p.len() == 2)
        || (is(0, "generators") && is(2, "params"))
        || (is(0, "instances") && is(2, "copy") && is(3, "params"))
        || (is(0, "assemblies") && is(2, "instances") && is(4, "copy") && is(5, "params"))
        || (is(0, "materials")
            && is(2, "graph")
            && is(3, "nodes")
            && is(5, "params")
            && p.len() == 7)
}

/// Where a line scene keeps a number at 64 bits: the origin, and curves' axes and angles.
fn line_wide(p: &[String]) -> bool {
    let is = |i: usize, word: &str| p.get(i).is_some_and(|s| s == word);
    (is(0, "origin") && p.len() == 2)
        || (is(0, "curves") && is(2, "axis") && p.len() == 4)
        || (is(0, "curves") && (is(2, "from") || is(2, "to")) && p.len() == 3)
}

/// A JSON pointer to the place a path names.
pub(crate) fn pointer(path: &[String]) -> String {
    path.iter()
        .map(|part| format!("/{}", escape(part)))
        .collect()
}

fn escape(part: &str) -> String {
    part.replace('~', "~0").replace('/', "~1")
}

/// The lists whose items are records, and the field that names each item.
const RECORDS: [(&str, &str); 17] = [
    ("assemblies", "id"),
    ("cameras", "id"),
    ("circuits", "id"),
    ("curves", "part"),
    ("faces", "part"),
    ("floors", "id"),
    ("generators", "id"),
    ("instances", "id"),
    ("lights", "id"),
    ("materials", "id"),
    ("meshes", "id"),
    ("portals", "id"),
    ("rooms", "id"),
    ("showings", "id"),
    ("splats", "id"),
    ("textures", "name"),
    ("volumes", "id"),
];

/// The id of the innermost record on the way to a place, if there is one.
pub(crate) fn ids_at(root: &Value, path: &[String]) -> Vec<String> {
    let mut found: Option<&str> = None;
    let mut here = root;
    for (i, part) in path.iter().enumerate() {
        let next = match here {
            Value::Object(map) => map.get(part),
            Value::Array(items) => part.parse::<usize>().ok().and_then(|k| items.get(k)),
            _ => None,
        };
        let Some(next) = next else { break };
        if i > 0
            && here.is_array()
            && let Some((_, key)) = RECORDS.iter().find(|(list, _)| *list == path[i - 1])
            && let Some(id) = next.get(key).and_then(Value::as_str)
        {
            found = Some(id);
        }
        here = next;
    }
    found.map(|id| vec![id.to_string()]).unwrap_or_default()
}

fn refuse(rule: Rule, at: &str, ids: Vec<String>) -> EngineError {
    let mut error = EngineError::bad(rule, at, &[]);
    error.ids = ids;
    error
}

fn fail(rule: Rule, at: String, id: &str) -> EngineError {
    EngineError::bad(rule, &at, &[id])
}

fn wrong_version(document: &Document, found: Value) -> EngineError {
    let mut values = BTreeMap::new();
    values.insert("contract".to_string(), Value::from(document.contract));
    values.insert("found".to_string(), found);
    values.insert("known".to_string(), Value::from(document.version));
    EngineError {
        code: WRONG_VERSION.to_string(),
        ids: Vec::new(),
        values,
    }
}

/// The contract and the version, read before anything else, so a later version is named as one.
fn head(value: &Value, document: &Document) -> Answer<()> {
    let Some(object) = value.as_object() else {
        return Err(EngineError::bad(Rule::Shape, "", &[]));
    };
    if object.get("contract").and_then(Value::as_str) != Some(document.contract) {
        return Err(EngineError::bad(Rule::Contract, "/contract", &[]));
    }
    if let Some(version) = object.get("version")
        && let Some(number) = version.as_f64()
        && number.fract() == 0.0
        && number != f64::from(document.version)
    {
        return Err(wrong_version(document, version.clone()));
    }
    Ok(())
}

/// Every number finite, and finite at 32 bits where the contract keeps it at 32.
fn finite_walk(
    value: &Value,
    path: &mut Vec<String>,
    document: &Document,
    root: &Value,
) -> Answer<()> {
    match value {
        Value::Number(number) => {
            let x = number.as_f64().unwrap_or(f64::NAN);
            if !x.is_finite() || (!(document.wide)(path) && (x as f32).is_infinite()) {
                return Err(refuse(Rule::Finite, &pointer(path), ids_at(root, path)));
            }
        }
        Value::Array(items) => {
            for (i, item) in items.iter().enumerate() {
                path.push(i.to_string());
                finite_walk(item, path, document, root)?;
                path.pop();
            }
        }
        Value::Object(map) => {
            for (key, item) in map {
                path.push(key.clone());
                finite_walk(item, path, document, root)?;
                path.pop();
            }
        }
        _ => {}
    }
    Ok(())
}

/// Reads a document's JSON as far as its type: the JSON, the contract and version, its numbers and
/// its shape. The rest of the rules need the type.
pub(crate) fn read_json<T: DeserializeOwned>(json: &[u8], document: &Document) -> Answer<T> {
    let value: Value =
        serde_json::from_slice(json).map_err(|_| EngineError::refused(Rule::Json, &[]))?;
    head(&value, document)?;
    finite_walk(&value, &mut Vec::new(), document, &value)?;
    serde_path_to_error::deserialize(&value).map_err(|error| {
        let mut path = Vec::new();
        for segment in error.path().iter() {
            match segment {
                serde_path_to_error::Segment::Seq { index } => path.push(index.to_string()),
                serde_path_to_error::Segment::Map { key } => path.push(key.clone()),
                _ => {}
            }
        }
        // A missing field is found at the object that lacks it.
        let message = error.inner().to_string();
        if let Some(field) = message
            .strip_prefix("missing field `")
            .and_then(|rest| rest.split('`').next())
        {
            path.push(field.to_string());
        }
        refuse(Rule::Shape, &pointer(&path), ids_at(&value, &path))
    })
}

/// Refuses NaN and infinity in a value about to be written.
pub(crate) fn not_finite<T: Serialize + ?Sized>(value: &T) -> Answer<()> {
    match first_not_finite(value) {
        None => Ok(()),
        Some(path) => {
            let root = serde_json::to_value(value).unwrap_or(Value::Null);
            Err(refuse(Rule::Finite, &pointer(&path), ids_at(&root, &path)))
        }
    }
}

fn is_sha(text: &str) -> bool {
    text.len() == 64
        && text
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

/// The first place a list of ids is not in strictly increasing byte order, and the id there.
fn out_of_order<'a>(
    ids: impl IntoIterator<Item = &'a str>,
    strict: bool,
) -> Option<(usize, &'a str)> {
    let mut last: Option<&str> = None;
    for (i, id) in ids.into_iter().enumerate() {
        if let Some(before) = last
            && (id < before || (strict && id == before))
        {
            return Some((i, id));
        }
        last = Some(id);
    }
    None
}

fn in_order<'a>(
    ids: impl IntoIterator<Item = &'a str>,
    at: &str,
    owner: Option<&str>,
) -> Answer<()> {
    match out_of_order(ids, true) {
        Some((i, id)) => Err(fail(Rule::Order, format!("{at}/{i}"), owner.unwrap_or(id))),
        None => Ok(()),
    }
}

fn path_ok(path: &str, at: String) -> Answer<()> {
    if is_id_path(path) {
        Ok(())
    } else {
        Err(fail(Rule::Id, at, path))
    }
}

/// The determinant of a transform's turning part, in 64 bits.
fn determinant(m: &Mat34) -> f64 {
    let a = |k: usize| f64::from(m[k]);
    a(0) * (a(5) * a(10) - a(6) * a(9)) - a(1) * (a(4) * a(10) - a(6) * a(8))
        + a(2) * (a(4) * a(9) - a(5) * a(8))
}

/// Holds a scene to every rule of the contract: what `read_scene` and `write_scene` do after the
/// JSON, for a scene made in Rust.
pub fn check_scene(scene: &Scene, block: &[u8]) -> Answer<()> {
    check_scene_with(scene, block, id_of)
}

/// `check_scene` with another way of making 64-bit ids, so a test can make two clash.
pub fn check_scene_with(scene: &Scene, block: &[u8], id_of: impl Fn(&str) -> u64) -> Answer<()> {
    if scene.contract != SCENE_CONTRACT {
        return Err(EngineError::bad(Rule::Contract, "/contract", &[]));
    }
    if scene.version != SCENE_VERSION {
        return Err(wrong_version(&SCENE, Value::from(scene.version)));
    }
    not_finite(scene)?;
    let check = Check { scene, block };
    check.files()?;
    check.ranges()?;
    check.ids()?;
    check.order()?;
    check.assemblies()?;
    check.clashes(&id_of)?;
    check.buffers()?;
    check.inputs()?;
    check.references()?;
    check.transforms()?;
    check.depth()
}

struct Check<'a> {
    scene: &'a Scene,
    block: &'a [u8],
}

/// A list at the top of the scene and the same list in each assembly, with where each is.
fn lists<'a, T>(
    scene: &'a Scene,
    name: &str,
    top: &'a [T],
    inner: impl Fn(&'a Assembly) -> &'a [T],
) -> Vec<(String, &'a [T])> {
    let mut out = vec![(format!("/{name}"), top)];
    for (a, assembly) in scene.assemblies.iter().enumerate() {
        out.push((format!("/assemblies/{a}/{name}"), inner(assembly)));
    }
    out
}

/// Assemblies, by how deep they are placed; `TOO_DEEP` for more than three, or a loop.
const TOO_DEEP: u32 = u32::MAX;
const DEEPEST: u32 = 3;

#[derive(Clone, Copy)]
enum Visit {
    New,
    Open,
    Done(u32),
}

fn assembly_depth(
    i: usize,
    level: u32,
    scene: &Scene,
    index: &HashMap<&str, usize>,
    state: &mut [Visit],
) -> u32 {
    if level > DEEPEST {
        return TOO_DEEP;
    }
    match state[i] {
        Visit::Done(depth) => return depth,
        Visit::Open => return TOO_DEEP,
        Visit::New => {}
    }
    state[i] = Visit::Open;
    let mut depth = 1;
    for placing in &scene.assemblies[i].instances {
        if let InstanceOf::Assembly { assembly } = &placing.of
            && let Some(&j) = index.get(assembly.as_str())
        {
            let inner = assembly_depth(j, level + 1, scene, index, state);
            if inner == TOO_DEEP {
                return TOO_DEEP;
            }
            depth = depth.max(inner + 1);
        }
    }
    state[i] = Visit::Done(depth);
    depth
}

impl<'a> Check<'a> {
    fn rooms(&self) -> Vec<(String, &'a [SceneRoom])> {
        lists(self.scene, "rooms", &self.scene.rooms, |a| &a.rooms)
    }
    fn portals(&self) -> Vec<(String, &'a [Portal])> {
        lists(self.scene, "portals", &self.scene.portals, |a| &a.portals)
    }
    fn instances(&self) -> Vec<(String, &'a [Instance])> {
        lists(self.scene, "instances", &self.scene.instances, |a| {
            &a.instances
        })
    }
    fn lights(&self) -> Vec<(String, &'a [Light])> {
        lists(self.scene, "lights", &self.scene.lights, |a| &a.lights)
    }

    /// Every SHA-256 is 64 lowercase hexadecimal digits: a fault of shape, as TypeScript finds it.
    fn files(&self) -> Answer<()> {
        let s = self.scene;
        let shape = |sha: &str, at: String, id: Option<&str>| {
            if is_sha(sha) {
                Ok(())
            } else {
                Err(EngineError::bad(Rule::Shape, &at, id.as_slice()))
            }
        };
        shape(&s.made_from.plan, "/madeFrom/plan".into(), None)?;
        if let Some(style) = &s.made_from.style {
            shape(style, "/madeFrom/style".into(), None)?;
        }
        shape(&s.made_from.library, "/madeFrom/library".into(), None)?;
        shape(&s.made_from.models, "/madeFrom/models".into(), None)?;
        for (at, list) in self.instances() {
            for (i, placing) in list.iter().enumerate() {
                if let InstanceOf::Model { sha256, .. } = &placing.of {
                    shape(sha256, format!("{at}/{i}/of/sha256"), Some(&placing.id))?;
                }
            }
        }
        for (i, texture) in s.textures.iter().enumerate() {
            shape(
                &texture.sha256,
                format!("/textures/{i}/sha256"),
                Some(&texture.name),
            )?;
        }
        for (i, splats) in s.splats.iter().enumerate() {
            shape(
                &splats.sha256,
                format!("/splats/{i}/sha256"),
                Some(&splats.id),
            )?;
        }
        for (i, volume) in s.volumes.iter().enumerate() {
            if let Some(grid) = &volume.grid {
                shape(
                    &grid.density.sha256,
                    format!("/volumes/{i}/grid/density/sha256"),
                    Some(&volume.id),
                )?;
                if let Some(temperature) = &grid.temperature {
                    shape(
                        &temperature.sha256,
                        format!("/volumes/{i}/grid/temperature/sha256"),
                        Some(&volume.id),
                    )?;
                }
            }
        }
        Ok(())
    }

    fn ranges(&self) -> Answer<()> {
        let s = self.scene;
        if s.seed > LARGEST_SEED {
            return Err(EngineError::bad(Rule::Range, "/seed", &[]));
        }
        for (i, generator) in s.generators.iter().enumerate() {
            if generator.design > LARGEST_SEED {
                return Err(fail(
                    Rule::Range,
                    format!("/generators/{i}/design"),
                    &generator.id,
                ));
            }
        }
        for (i, material) in s.materials.iter().enumerate() {
            if material.seed > LARGEST_SEED {
                return Err(fail(
                    Rule::Range,
                    format!("/materials/{i}/seed"),
                    &material.id,
                ));
            }
            if !(1..=3).contains(&material.panes) {
                return Err(fail(
                    Rule::Range,
                    format!("/materials/{i}/panes"),
                    &material.id,
                ));
            }
        }
        for (i, texture) in s.textures.iter().enumerate() {
            let at = |field: &str| format!("/textures/{i}/{field}");
            if ![1, 3, 4].contains(&texture.channels) {
                return Err(fail(Rule::Range, at("channels"), &texture.name));
            }
            if texture.width == 0 {
                return Err(fail(Rule::Range, at("width"), &texture.name));
            }
            if texture.height == 0 {
                return Err(fail(Rule::Range, at("height"), &texture.name));
            }
        }
        for (at, lights) in self.lights() {
            for (i, light) in lights.iter().enumerate() {
                if let LightShape::Pattern {
                    vertical,
                    horizontal,
                    ..
                } = &light.shape
                {
                    if *vertical == 0 {
                        return Err(fail(Rule::Range, format!("{at}/{i}/vertical"), &light.id));
                    }
                    if *horizontal == 0 {
                        return Err(fail(Rule::Range, format!("{at}/{i}/horizontal"), &light.id));
                    }
                }
            }
        }
        if let SkyModel::Cie { r#type } = &s.sky.model
            && !(1..=15).contains(r#type)
        {
            return Err(EngineError::bad(Rule::Range, "/sky/model/type", &[]));
        }
        Ok(())
    }

    fn ids(&self) -> Answer<()> {
        let s = self.scene;
        for (i, floor) in s.floors.iter().enumerate() {
            path_ok(&floor.id, format!("/floors/{i}/id"))?;
        }
        for (at, rooms) in self.rooms() {
            for (i, room) in rooms.iter().enumerate() {
                path_ok(&room.id, format!("{at}/{i}/id"))?;
                path_ok(&room.floor, format!("{at}/{i}/floor"))?;
                for (j, circuit) in room.circuits.iter().enumerate() {
                    path_ok(circuit, format!("{at}/{i}/circuits/{j}"))?;
                }
            }
        }
        for (at, portals) in self.portals() {
            for (i, portal) in portals.iter().enumerate() {
                path_ok(&portal.id, format!("{at}/{i}/id"))?;
                for (k, side) in portal.sides.iter().enumerate() {
                    if let Some(side) = side {
                        path_ok(side, format!("{at}/{i}/sides/{k}"))?;
                    }
                }
            }
        }
        for (i, mesh) in s.meshes.iter().enumerate() {
            path_ok(&mesh.id, format!("/meshes/{i}/id"))?;
        }
        for (i, generator) in s.generators.iter().enumerate() {
            path_ok(&generator.id, format!("/generators/{i}/id"))?;
        }
        for (i, assembly) in s.assemblies.iter().enumerate() {
            path_ok(&assembly.id, format!("/assemblies/{i}/id"))?;
        }
        for (at, list) in self.instances() {
            for (i, placing) in list.iter().enumerate() {
                let here = format!("{at}/{i}");
                path_ok(&placing.id, format!("{here}/id"))?;
                match &placing.of {
                    InstanceOf::Mesh { mesh } => path_ok(mesh, format!("{here}/of/mesh"))?,
                    InstanceOf::Generator { generator } => {
                        path_ok(generator, format!("{here}/of/generator"))?
                    }
                    InstanceOf::Assembly { assembly } => {
                        path_ok(assembly, format!("{here}/of/assembly"))?
                    }
                    InstanceOf::Model { .. } => {}
                }
                if let Some(room) = &placing.room {
                    path_ok(room, format!("{here}/room"))?;
                }
                if let Some(circuit) = &placing.circuit {
                    path_ok(circuit, format!("{here}/circuit"))?;
                }
                if let Some(copy) = &placing.copy {
                    for (local, own) in &copy.names {
                        let at = format!("{here}/copy/names/{}", escape(local));
                        path_ok(local, at.clone())?;
                        path_ok(own, at)?;
                    }
                    for (j, local) in copy.without.iter().enumerate() {
                        path_ok(local, format!("{here}/copy/without/{j}"))?;
                    }
                    for local in copy.params.keys() {
                        path_ok(local, format!("{here}/copy/params/{}", escape(local)))?;
                    }
                }
            }
        }
        for (i, material) in s.materials.iter().enumerate() {
            path_ok(&material.id, format!("/materials/{i}/id"))?;
        }
        for (at, lights) in self.lights() {
            for (i, light) in lights.iter().enumerate() {
                path_ok(&light.id, format!("{at}/{i}/id"))?;
                path_ok(&light.circuit, format!("{at}/{i}/circuit"))?;
            }
        }
        for (i, circuit) in s.circuits.iter().enumerate() {
            path_ok(&circuit.id, format!("/circuits/{i}/id"))?;
            if let Some(room) = &circuit.room {
                path_ok(room, format!("/circuits/{i}/room"))?;
            }
        }
        for (i, splats) in s.splats.iter().enumerate() {
            path_ok(&splats.id, format!("/splats/{i}/id"))?;
            for (j, mesh) in splats.clear.iter().enumerate() {
                path_ok(mesh, format!("/splats/{i}/clear/{j}"))?;
            }
        }
        for (i, volume) in s.volumes.iter().enumerate() {
            path_ok(&volume.id, format!("/volumes/{i}/id"))?;
            if let VolumeShape::Mesh { mesh } = &volume.shape {
                path_ok(mesh, format!("/volumes/{i}/shape/mesh"))?;
            }
        }
        for (i, camera) in s.cameras.iter().enumerate() {
            path_ok(&camera.id, format!("/cameras/{i}/id"))?;
            if let Some(showing) = &camera.showing {
                path_ok(showing, format!("/cameras/{i}/showing"))?;
            }
            if let Some(floor) = &camera.cut_floor {
                path_ok(floor, format!("/cameras/{i}/cutFloor"))?;
            }
        }
        for (i, showing) in s.showings.iter().enumerate() {
            path_ok(&showing.id, format!("/showings/{i}/id"))?;
            for (j, part) in showing.hide.iter().enumerate() {
                path_ok(part, format!("/showings/{i}/hide/{j}"))?;
            }
            for (j, part) in showing.only.iter().flatten().enumerate() {
                path_ok(part, format!("/showings/{i}/only/{j}"))?;
            }
        }
        Ok(())
    }

    fn order(&self) -> Answer<()> {
        let s = self.scene;
        in_order(s.floors.iter().map(|f| f.id.as_str()), "/floors", None)?;
        for (at, rooms) in self.rooms() {
            in_order(rooms.iter().map(|r| r.id.as_str()), &at, None)?;
            for (i, room) in rooms.iter().enumerate() {
                in_order(
                    room.circuits.iter().map(String::as_str),
                    &format!("{at}/{i}/circuits"),
                    Some(&room.id),
                )?;
            }
        }
        for (at, portals) in self.portals() {
            in_order(portals.iter().map(|p| p.id.as_str()), &at, None)?;
        }
        in_order(s.meshes.iter().map(|m| m.id.as_str()), "/meshes", None)?;
        in_order(
            s.generators.iter().map(|g| g.id.as_str()),
            "/generators",
            None,
        )?;
        in_order(
            s.assemblies.iter().map(|a| a.id.as_str()),
            "/assemblies",
            None,
        )?;
        for (at, list) in self.instances() {
            in_order(list.iter().map(|t| t.id.as_str()), &at, None)?;
            for (i, placing) in list.iter().enumerate() {
                if let Some(copy) = &placing.copy {
                    in_order(
                        copy.without.iter().map(String::as_str),
                        &format!("{at}/{i}/copy/without"),
                        Some(&placing.id),
                    )?;
                }
            }
        }
        in_order(
            s.materials.iter().map(|m| m.id.as_str()),
            "/materials",
            None,
        )?;
        for (i, material) in s.materials.iter().enumerate() {
            if let Some(graph) = &material.graph {
                in_order(
                    graph.nodes.iter().map(|n| n.id.as_str()),
                    &format!("/materials/{i}/graph/nodes"),
                    Some(&material.id),
                )?;
            }
        }
        in_order(
            s.textures.iter().map(|t| t.name.as_str()),
            "/textures",
            None,
        )?;
        for (at, lights) in self.lights() {
            in_order(lights.iter().map(|l| l.id.as_str()), &at, None)?;
        }
        in_order(s.circuits.iter().map(|c| c.id.as_str()), "/circuits", None)?;
        in_order(s.splats.iter().map(|p| p.id.as_str()), "/splats", None)?;
        for (i, splats) in s.splats.iter().enumerate() {
            in_order(
                splats.clear.iter().map(String::as_str),
                &format!("/splats/{i}/clear"),
                Some(&splats.id),
            )?;
        }
        in_order(s.volumes.iter().map(|v| v.id.as_str()), "/volumes", None)?;
        in_order(s.cameras.iter().map(|c| c.id.as_str()), "/cameras", None)?;
        in_order(s.showings.iter().map(|w| w.id.as_str()), "/showings", None)?;
        for (i, showing) in s.showings.iter().enumerate() {
            in_order(
                showing.hide.iter().map(String::as_str),
                &format!("/showings/{i}/hide"),
                Some(&showing.id),
            )?;
            if let Some(only) = &showing.only {
                in_order(
                    only.iter().map(String::as_str),
                    &format!("/showings/{i}/only"),
                    Some(&showing.id),
                )?;
            }
        }
        Ok(())
    }

    /// An assembly's id begins with `@`, and every id inside it with its id and `/`; only a
    /// placing of an assembly has a copy's names.
    fn assemblies(&self) -> Answer<()> {
        for (a, assembly) in self.scene.assemblies.iter().enumerate() {
            if !assembly.id.starts_with('@') {
                return Err(fail(
                    Rule::Assembly,
                    format!("/assemblies/{a}/id"),
                    &assembly.id,
                ));
            }
            let prefix = format!("{}/", assembly.id);
            let within = |id: &str, list: &str, i: usize| {
                if id.starts_with(&prefix) {
                    Ok(())
                } else {
                    Err(fail(
                        Rule::Assembly,
                        format!("/assemblies/{a}/{list}/{i}/id"),
                        id,
                    ))
                }
            };
            for (i, placing) in assembly.instances.iter().enumerate() {
                within(&placing.id, "instances", i)?;
            }
            for (i, light) in assembly.lights.iter().enumerate() {
                within(&light.id, "lights", i)?;
            }
            for (i, room) in assembly.rooms.iter().enumerate() {
                within(&room.id, "rooms", i)?;
            }
            for (i, portal) in assembly.portals.iter().enumerate() {
                within(&portal.id, "portals", i)?;
            }
        }
        for (at, list) in self.instances() {
            for (i, placing) in list.iter().enumerate() {
                if placing.copy.is_some() && !matches!(placing.of, InstanceOf::Assembly { .. }) {
                    return Err(fail(Rule::Assembly, format!("{at}/{i}/copy"), &placing.id));
                }
            }
        }
        Ok(())
    }

    /// Two id paths of parts with one 64-bit id.
    fn clashes(&self, id_of: &impl Fn(&str) -> u64) -> Answer<()> {
        let s = self.scene;
        let mut paths: Vec<&str> = Vec::new();
        paths.extend(s.floors.iter().map(|f| f.id.as_str()));
        for (_, rooms) in self.rooms() {
            paths.extend(rooms.iter().map(|r| r.id.as_str()));
        }
        for (_, portals) in self.portals() {
            paths.extend(portals.iter().map(|p| p.id.as_str()));
        }
        paths.extend(s.meshes.iter().map(|m| m.id.as_str()));
        paths.extend(s.generators.iter().map(|g| g.id.as_str()));
        paths.extend(s.assemblies.iter().map(|a| a.id.as_str()));
        for (_, list) in self.instances() {
            paths.extend(list.iter().map(|t| t.id.as_str()));
        }
        for (_, lights) in self.lights() {
            paths.extend(lights.iter().map(|l| l.id.as_str()));
        }
        paths.extend(s.splats.iter().map(|p| p.id.as_str()));
        paths.extend(s.volumes.iter().map(|v| v.id.as_str()));
        let mut seen: HashMap<u64, &str> = HashMap::new();
        for path in paths {
            let id = id_of(path);
            match seen.get(&id) {
                Some(&other) if other != path => {
                    let mut both = [other, path];
                    both.sort_unstable();
                    return Err(
                        EngineError::refused(Rule::IdClash, &both).with("id", format!("{id:016x}"))
                    );
                }
                Some(_) => {}
                None => {
                    seen.insert(id, path);
                }
            }
        }
        Ok(())
    }

    fn bytes<const N: usize>(&self, at: u64) -> [u8; N] {
        let at = at as usize;
        let mut out = [0u8; N];
        out.copy_from_slice(&self.block[at..at + N]);
        out
    }

    /// The n-th number of a buffer: a float, a whole number, or a 16-bit float's bits.
    fn number(&self, buffer: &BufferRef, n: u64) -> f64 {
        let at = buffer.offset + n * buffer.kind.number_bytes();
        match buffer.kind {
            BufferKind::F32 | BufferKind::F32x2 | BufferKind::F32x3 => {
                f64::from(f32::from_le_bytes(self.bytes(at)))
            }
            BufferKind::U32 => f64::from(u32::from_le_bytes(self.bytes(at))),
            BufferKind::F16 | BufferKind::U16 => f64::from(u16::from_le_bytes(self.bytes(at))),
            BufferKind::U8 => f64::from(self.bytes::<1>(at)[0]),
        }
    }

    fn whole(&self, buffer: &BufferRef, n: u64) -> u64 {
        self.number(buffer, n) as u64
    }

    /// Inside the block, at a multiple of its number size, and of a kind the field allows.
    fn buffer(&self, buffer: &BufferRef, kinds: &[BufferKind], at: &str, id: &str) -> Answer<()> {
        let end = buffer
            .count
            .checked_mul(buffer.kind.element_bytes())
            .and_then(|n| n.checked_add(buffer.offset));
        if !kinds.contains(&buffer.kind)
            || !buffer.offset.is_multiple_of(buffer.kind.number_bytes())
            || end.is_none_or(|end| end > self.block.len() as u64)
        {
            return Err(fail(Rule::Buffer, at.to_string(), id));
        }
        Ok(())
    }

    fn count(&self, buffer: &BufferRef, count: u64, at: &str, id: &str) -> Answer<()> {
        if buffer.count != count {
            Err(fail(Rule::Buffer, at.to_string(), id))
        } else {
            Ok(())
        }
    }

    /// Every float of a buffer finite; a 16-bit float with every bit of its exponent set is not.
    fn finite(&self, buffer: &BufferRef, at: &str, id: &str) -> Answer<()> {
        let per = buffer.kind.numbers();
        for n in 0..buffer.count * per {
            let finite = match buffer.kind {
                BufferKind::F16 => (self.whole(buffer, n) >> 10) & 0x1f != 0x1f,
                BufferKind::F32 | BufferKind::F32x2 | BufferKind::F32x3 => {
                    self.number(buffer, n).is_finite()
                }
                _ => true,
            };
            if !finite {
                return Err(fail(Rule::Finite, at.to_string(), id).with("element", n / per));
            }
        }
        Ok(())
    }

    fn corner(&self, positions: &BufferRef, corner: u64) -> [f64; 3] {
        [
            self.number(positions, 3 * corner),
            self.number(positions, 3 * corner + 1),
            self.number(positions, 3 * corner + 2),
        ]
    }

    fn buffers(&self) -> Answer<()> {
        use BufferKind::*;
        let s = self.scene;
        for (i, mesh) in s.meshes.iter().enumerate() {
            let at = |field: &str| format!("/meshes/{i}/{field}");
            let id = mesh.id.as_str();
            let corners = mesh.positions.count;
            self.buffer(&mesh.positions, &[F32x3], &at("positions"), id)?;
            if let Some(normals) = &mesh.normals {
                self.buffer(normals, &[F32x3], &at("normals"), id)?;
                self.count(normals, corners, &at("normals"), id)?;
            }
            self.buffer(&mesh.uv, &[F32x2], &at("uv"), id)?;
            self.count(&mesh.uv, corners, &at("uv"), id)?;
            self.buffer(&mesh.indices, &[U32, U16], &at("indices"), id)?;
            if mesh.indices.count == 0 || !mesh.indices.count.is_multiple_of(3) {
                return Err(fail(Rule::Buffer, at("indices"), id));
            }
            self.buffer(
                &mesh.triangle_materials,
                &[U32, U16, U8],
                &at("triangleMaterials"),
                id,
            )?;
            self.count(
                &mesh.triangle_materials,
                mesh.indices.count / 3,
                &at("triangleMaterials"),
                id,
            )?;
            for (name, buffer) in &mesh.attributes {
                let here = at(&format!("attributes/{}", name.name()));
                self.buffer(buffer, &[F32], &here, id)?;
                self.count(buffer, corners, &here, id)?;
            }
            self.finite(&mesh.positions, &at("positions"), id)?;
            if let Some(normals) = &mesh.normals {
                self.finite(normals, &at("normals"), id)?;
            }
            self.finite(&mesh.uv, &at("uv"), id)?;
            for (name, buffer) in &mesh.attributes {
                self.finite(buffer, &at(&format!("attributes/{}", name.name())), id)?;
            }
            for k in 0..mesh.indices.count {
                if self.whole(&mesh.indices, k) >= corners {
                    return Err(fail(Rule::Index, at("indices"), id).with("element", k));
                }
            }
            for t in 0..mesh.triangle_materials.count {
                if self.whole(&mesh.triangle_materials, t) >= s.materials.len() as u64 {
                    return Err(fail(Rule::Index, at("triangleMaterials"), id).with("element", t));
                }
            }
            for t in 0..mesh.indices.count / 3 {
                let [p0, p1, p2] = [0, 1, 2]
                    .map(|k| self.corner(&mesh.positions, self.whole(&mesh.indices, 3 * t + k)));
                let e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
                let e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
                let cross = [
                    e1[1] * e2[2] - e1[2] * e2[1],
                    e1[2] * e2[0] - e1[0] * e2[2],
                    e1[0] * e2[1] - e1[1] * e2[0],
                ];
                if cross == [0.0, 0.0, 0.0] {
                    return Err(fail(Rule::ZeroArea, at("indices"), id).with("triangle", t));
                }
            }
        }
        for (i, texture) in s.textures.iter().enumerate() {
            if let TextureData::Pixels { pixels } = &texture.data {
                let at = format!("/textures/{i}/data/pixels");
                self.buffer(pixels, &[U8, U16, F16, F32], &at, &texture.name)?;
                // Width × height × channels may not fit 64 bits: no buffer that big fits the
                // block, so it is refused as one of the wrong count.
                let count = u64::from(texture.width)
                    .checked_mul(u64::from(texture.height))
                    .and_then(|n| n.checked_mul(u64::from(texture.channels)));
                match count {
                    Some(count) => self.count(pixels, count, &at, &texture.name)?,
                    None => return Err(fail(Rule::Buffer, at, &texture.name)),
                }
                self.finite(pixels, &at, &texture.name)?;
            }
        }
        for (list, lights) in self.lights() {
            for (i, light) in lights.iter().enumerate() {
                if let LightShape::Pattern {
                    candela,
                    vertical,
                    horizontal,
                    ..
                } = &light.shape
                {
                    let at = format!("{list}/{i}/candela");
                    self.buffer(candela, &[F32], &at, &light.id)?;
                    self.count(
                        candela,
                        u64::from(*vertical) * u64::from(*horizontal),
                        &at,
                        &light.id,
                    )?;
                    self.finite(candela, &at, &light.id)?;
                }
            }
        }
        Ok(())
    }

    /// Materials' textures and graph outputs, recipes' and copies' materials, the sky's picture.
    fn inputs(&self) -> Answer<()> {
        let s = self.scene;
        let textures = s.textures.len() as u64;
        let materials = s.materials.len() as u64;
        for (i, material) in s.materials.iter().enumerate() {
            let id = material.id.as_str();
            let has = |output: &str| {
                material
                    .graph
                    .as_ref()
                    .is_some_and(|g| g.outputs.contains_key(output))
            };
            let texture = |n: u32, at: String| {
                if u64::from(n) < textures {
                    Ok(())
                } else {
                    Err(fail(Rule::Index, format!("{at}/texture"), id))
                }
            };
            let graph = |output: &str, at: String| {
                if has(output) {
                    Ok(())
                } else {
                    Err(fail(Rule::Reference, at, id))
                }
            };
            let colour = |input: &ColourInput, at: String| match input {
                ColourInput::Rgb { .. } => Ok(()),
                ColourInput::Texture { texture: n, .. } => texture(*n, at),
                ColourInput::Graph { graph: output, .. } => graph(output, at),
            };
            let value = |input: &ValueInput, at: String| match input {
                ValueInput::Value { .. } => Ok(()),
                ValueInput::Texture { texture: n, .. } => texture(*n, at),
                ValueInput::Graph { graph: output, .. } => graph(output, at),
            };
            let at = |field: &str| format!("/materials/{i}/{field}");
            colour(&material.base, at("base"))?;
            value(&material.roughness, at("roughness"))?;
            for (k, layer) in material.layers.iter().enumerate() {
                value(&layer.mask, at(&format!("layers/{k}/mask")))?;
                if let Some(base) = &layer.base {
                    colour(base, at(&format!("layers/{k}/base")))?;
                }
                if let Some(roughness) = &layer.roughness {
                    value(roughness, at(&format!("layers/{k}/roughness")))?;
                }
            }
            value(&material.opacity, at("opacity"))?;
            if let Some(n) = material.normal_map
                && u64::from(n) >= textures
            {
                return Err(fail(Rule::Index, at("normalMap"), id));
            }
            if let Some(relief) = &material.relief {
                value(&relief.height, at("relief/height"))?;
            }
            if let Some(glow) = &material.glow {
                colour(&glow.colour, at("glow/colour"))?;
            }
        }
        for (i, generator) in s.generators.iter().enumerate() {
            for (slot, &n) in &generator.materials {
                if u64::from(n) >= materials {
                    return Err(fail(
                        Rule::Index,
                        format!("/generators/{i}/materials/{}", escape(slot)),
                        &generator.id,
                    ));
                }
            }
        }
        for (at, list) in self.instances() {
            for (i, placing) in list.iter().enumerate() {
                for (slot, &n) in &placing.swap {
                    if u64::from(n) >= materials {
                        return Err(fail(
                            Rule::Index,
                            format!("{at}/{i}/swap/{}", escape(slot)),
                            &placing.id,
                        ));
                    }
                }
            }
        }
        if let Some(n) = s.sky.picture
            && u64::from(n) >= textures
        {
            return Err(EngineError::bad(Rule::Index, "/sky/picture", &[]));
        }
        Ok(())
    }

    /// What placings place, a mist's mesh, a scan's clearing meshes.
    fn references(&self) -> Answer<()> {
        let s = self.scene;
        let meshes: HashSet<&str> = s.meshes.iter().map(|m| m.id.as_str()).collect();
        let generators: HashSet<&str> = s.generators.iter().map(|g| g.id.as_str()).collect();
        let assemblies: HashSet<&str> = s.assemblies.iter().map(|a| a.id.as_str()).collect();
        for (at, list) in self.instances() {
            for (i, placing) in list.iter().enumerate() {
                let found = match &placing.of {
                    InstanceOf::Mesh { mesh } => meshes.contains(mesh.as_str()),
                    InstanceOf::Generator { generator } => generators.contains(generator.as_str()),
                    InstanceOf::Assembly { assembly } => assemblies.contains(assembly.as_str()),
                    InstanceOf::Model { .. } => true,
                };
                if !found {
                    return Err(fail(Rule::Reference, format!("{at}/{i}/of"), &placing.id));
                }
            }
        }
        for (i, volume) in s.volumes.iter().enumerate() {
            if let VolumeShape::Mesh { mesh } = &volume.shape
                && !meshes.contains(mesh.as_str())
            {
                return Err(fail(
                    Rule::Reference,
                    format!("/volumes/{i}/shape/mesh"),
                    &volume.id,
                ));
            }
        }
        for (i, splats) in s.splats.iter().enumerate() {
            for (j, mesh) in splats.clear.iter().enumerate() {
                if !meshes.contains(mesh.as_str()) {
                    return Err(fail(
                        Rule::Reference,
                        format!("/splats/{i}/clear/{j}"),
                        &splats.id,
                    ));
                }
            }
        }
        Ok(())
    }

    /// Every transform keeps some volume: a determinant of exactly zero is refused, a negative one
    /// (a mirrored copy) is not.
    fn transforms(&self) -> Answer<()> {
        let s = self.scene;
        let check = |transform: &Mat34, at: String, id: &str| {
            if determinant(transform) == 0.0 {
                Err(fail(Rule::ZeroScale, at, id))
            } else {
                Ok(())
            }
        };
        for (at, list) in self.instances() {
            for (i, placing) in list.iter().enumerate() {
                check(
                    &placing.transform,
                    format!("{at}/{i}/transform"),
                    &placing.id,
                )?;
            }
        }
        for (i, splats) in s.splats.iter().enumerate() {
            check(
                &splats.transform,
                format!("/splats/{i}/transform"),
                &splats.id,
            )?;
        }
        for (at, lights) in self.lights() {
            for (i, light) in lights.iter().enumerate() {
                if let LightShape::Panel { transform, .. } | LightShape::Pattern { transform, .. } =
                    &light.shape
                {
                    check(transform, format!("{at}/{i}/transform"), &light.id)?;
                }
            }
        }
        Ok(())
    }

    /// No assembly places itself, and none is placed more than three deep.
    fn depth(&self) -> Answer<()> {
        let s = self.scene;
        let index: HashMap<&str, usize> = s
            .assemblies
            .iter()
            .enumerate()
            .map(|(i, a)| (a.id.as_str(), i))
            .collect();
        let mut state = vec![Visit::New; s.assemblies.len()];
        for (a, assembly) in s.assemblies.iter().enumerate() {
            if assembly_depth(a, 0, s, &index, &mut state) > DEEPEST {
                return Err(fail(
                    Rule::Assembly,
                    format!("/assemblies/{a}"),
                    &assembly.id,
                ));
            }
        }
        Ok(())
    }
}

/// Whether a ring's points span no area: fewer than three, or a Newell normal of exactly zero,
/// worked out in whole micrometres so no rounding hides or makes one.
fn ring_is_flat(ring: &[[i64; 3]]) -> bool {
    if ring.len() < 3 {
        return true;
    }
    let mut normal = [0i128; 3];
    for (k, a) in ring.iter().enumerate() {
        let b = ring[(k + 1) % ring.len()];
        let [ax, ay, az] = a.map(i128::from);
        let [bx, by, bz] = b.map(i128::from);
        let terms = [
            (ay - by) * (az + bz),
            (az - bz) * (ax + bx),
            (ax - bx) * (ay + by),
        ];
        for (sum, term) in normal.iter_mut().zip(terms) {
            match sum.checked_add(term) {
                Some(next) => *sum = next,
                // So large it cannot be flat.
                None => return false,
            }
        }
    }
    normal == [0, 0, 0]
}

/// Holds a line scene to every rule of the contract.
pub fn check_line_scene(scene: &LineScene) -> Answer<()> {
    if scene.contract != LINE_SCENE_CONTRACT {
        return Err(EngineError::bad(Rule::Contract, "/contract", &[]));
    }
    if scene.version != LINE_SCENE_VERSION {
        return Err(wrong_version(&LINE, Value::from(scene.version)));
    }
    not_finite(scene)?;
    let largest = LARGEST_SEED;
    let far = |v: i64| v.unsigned_abs() > largest;
    for (i, face) in scene.faces.iter().enumerate() {
        for (r, ring) in face.rings.iter().enumerate() {
            for (p, point) in ring.iter().enumerate() {
                for (c, &v) in point.iter().enumerate() {
                    if far(v) {
                        return Err(fail(
                            Rule::Range,
                            format!("/faces/{i}/rings/{r}/{p}/{c}"),
                            &face.part,
                        ));
                    }
                }
            }
        }
    }
    for (i, curve) in scene.curves.iter().enumerate() {
        for (c, &v) in curve.centre.iter().enumerate() {
            if far(v) {
                return Err(fail(
                    Rule::Range,
                    format!("/curves/{i}/centre/{c}"),
                    &curve.part,
                ));
            }
        }
        if curve.radius <= 0 || far(curve.radius) {
            return Err(fail(
                Rule::Range,
                format!("/curves/{i}/radius"),
                &curve.part,
            ));
        }
        if curve.height < 0 || far(curve.height) {
            return Err(fail(
                Rule::Range,
                format!("/curves/{i}/height"),
                &curve.part,
            ));
        }
    }
    for (i, face) in scene.faces.iter().enumerate() {
        path_ok(&face.part, format!("/faces/{i}/part"))?;
    }
    for (i, curve) in scene.curves.iter().enumerate() {
        path_ok(&curve.part, format!("/curves/{i}/part"))?;
    }
    if let Some((i, part)) = out_of_order(scene.faces.iter().map(|f| f.part.as_str()), false) {
        return Err(fail(Rule::Order, format!("/faces/{i}"), part));
    }
    if let Some((i, part)) = out_of_order(scene.curves.iter().map(|c| c.part.as_str()), false) {
        return Err(fail(Rule::Order, format!("/curves/{i}"), part));
    }
    for (i, face) in scene.faces.iter().enumerate() {
        if face.rings.is_empty() {
            return Err(fail(
                Rule::ZeroArea,
                format!("/faces/{i}/rings"),
                &face.part,
            ));
        }
        for (r, ring) in face.rings.iter().enumerate() {
            if ring_is_flat(ring) {
                return Err(fail(
                    Rule::ZeroArea,
                    format!("/faces/{i}/rings/{r}"),
                    &face.part,
                ));
            }
        }
    }
    Ok(())
}
