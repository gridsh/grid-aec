//! The scene, read in Rust. TypeScript writes the scene, so most fixtures here are written by
//! its tests (`packages/floorplan/src/picture/contracts/__tests__/scene.test.ts`): the scene with
//! every kind, the ids and seeds, and the scenes both languages refuse. The files Rust writes back
//! are read by those tests in turn.
//!
//! Run with GRID_WRITE_GOLDEN=1 to write the Rust side's fixtures again.

use grid_scene::*;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::BTreeMap;
use std::path::PathBuf;

fn fixture(name: &str) -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("tests/fixtures")
        .join(name)
}

fn read_fixture(name: &str) -> Vec<u8> {
    std::fs::read(fixture(name)).unwrap_or_else(|e| panic!("{name}: {e}"))
}

/// Writes a fixture when asked to, and reads it back.
fn golden(name: &str, made: &[u8]) -> Vec<u8> {
    if std::env::var("GRID_WRITE_GOLDEN").as_deref() == Ok("1") {
        std::fs::write(fixture(name), made).unwrap();
    }
    read_fixture(name)
}

#[derive(Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct EveryKind {
    engine_error: EngineError,
    line_ask: LineAsk,
    line_scene: LineScene,
    lines: Lines,
}

/// The reference implementation's answers for the bytes 0, 1, 2 … 250, 0, 1 … of each length.
const BLAKE3_VECTORS: &[(usize, &str)] = &[
    (
        0,
        "af1349b9f5f9a1a6a0404dea36dcc9499bcb25c9adc112b7cc9a93cae41f3262",
    ),
    (
        1,
        "2d3adedff11b61f14c886e35afa036736dcd87a74d27b5c1510225d0f592e213",
    ),
    (
        2,
        "7b7015bb92cf0b318037702a6cdd81dee41224f734684c2c122cd6359cb1ee63",
    ),
    (
        63,
        "e9bc37a594daad83be9470df7f7b3798297c3d834ce80ba85d6e207627b7db7b",
    ),
    (
        64,
        "4eed7141ea4a5cd4b788606bd23f46e212af9cacebacdc7d1f4c6dc7f2511b98",
    ),
    (
        65,
        "de1e5fa0be70df6d2be8fffd0e99ceaa8eb6e8c93a63f2d8d1c30ecb6b263dee",
    ),
    (
        127,
        "d81293fda863f008c09e92fc382a81f5a0b4a1251cba1634016a0f86a6bd640d",
    ),
    (
        128,
        "f17e570564b26578c33bb7f44643f539624b05df1a76c81f30acd548c44b45ef",
    ),
    (
        129,
        "683aaae9f3c5ba37eaaf072aed0f9e30bac0865137bae68b1fde4ca2aebdcb12",
    ),
    (
        1023,
        "10108970eeda3eb932baac1428c7a2163b0e924c9a9e25b35bba72b28f70bd11",
    ),
    (
        1024,
        "42214739f095a406f3fc83deb889744ac00df831c10daa55189b5d121c855af7",
    ),
    (
        1025,
        "d00278ae47eb27b34faecf67b4fe263f82d5412916c1ffd97c8cb7fb814b8444",
    ),
    (
        2048,
        "e776b6028c7cd22a4d0ba182a8bf62205d2ef576467e838ed6f2529b85fba24a",
    ),
    (
        2049,
        "5f4d72f40d7a5f82b15ca2b2e44b1de3c2ef86c426c95c1af0b6879522563030",
    ),
    (
        3072,
        "b98cb0ff3623be03326b373de6b9095218513e64f1ee2edd2525c7ad1e5cffd2",
    ),
    (
        3073,
        "7124b49501012f81cc7f11ca069ec9226cecb8a2c850cfe644e327d22d3e1cd3",
    ),
    (
        4096,
        "015094013f57a5277b59d8475c0501042c0b642e531b0a1c8f58d2163229e969",
    ),
    (
        4097,
        "9b4052b38f1c5fc8b1f9ff7ac7b27cd242487b3d890d15c96a1c25b8aa0fb995",
    ),
    (
        5120,
        "9cadc15fed8b5d854562b26a9536d9707cadeda9b143978f319ab34230535833",
    ),
    (
        5121,
        "628bd2cb2004694adaab7bbd778a25df25c47b9d4155a55f8fbd79f2fe154cff",
    ),
    (
        6144,
        "3e2e5b74e048f3add6d21faab3f83aa44d3b2278afb83b80b3c35164ebeca205",
    ),
    (
        7168,
        "61da957ec2499a95d6b8023e2b0e604ec7f6b50e80a9678b89d2628e99ada77a",
    ),
    (
        8192,
        "aae792484c8efe4f19e2ca7d371d8c467ffb10748d8a5a1ae579948f718a2a63",
    ),
    (
        8193,
        "bab6c09cb8ce8cf459261398d2e7aef35700bf488116ceb94a36d0f5f1b7bc3b",
    ),
    (
        16384,
        "f875d6646de28985646f34ee13be9a576fd515f76b5b0a26bb324735041ddde4",
    ),
    (
        31744,
        "62b6960e1a44bcc1eb1a611a8d6235b6b4b78f32e7abc4fb4c6cdcce94895c47",
    ),
    (
        102400,
        "bc3e3d41a1146b069abffad3c0d44860cf664390afce4d9661f7902e7943e085",
    ),
];

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

#[test]
fn blake3_gives_the_reference_answers() {
    for &(length, expected) in BLAKE3_VECTORS {
        let input: Vec<u8> = (0..length).map(|i| (i % 251) as u8).collect();
        assert_eq!(hex(&blake3(&input)), expected, "length {length}");
    }
    assert_eq!(
        hex(&blake3(b"abc")),
        "6437b3ac38465133ffb63b75273a8db548c558465d79db03fd359c6cd5bd9d85"
    );
}

#[test]
fn an_id_is_the_first_8_bytes_of_blake3_little_endian() {
    assert_eq!(id_of(""), 0xa6a1_f9f5_b949_13af);
    assert_eq!(id_of("abc"), 0x3351_4638_acb3_3764);
}

#[test]
fn ids_and_seeds_match_typescript() {
    let read: Value = serde_json::from_slice(&read_fixture("ids.json")).unwrap();
    let ids = read["ids"].as_array().unwrap();
    assert!(ids.len() >= 6);
    for entry in ids {
        let path = entry["path"].as_str().unwrap();
        assert_eq!(
            format!("{:016x}", id_of(path)),
            entry["id"].as_str().unwrap(),
            "{path}"
        );
    }
    for entry in read["seeds"].as_array().unwrap() {
        let seed = seed_of(
            entry["project"].as_str().unwrap(),
            entry["path"].as_str().unwrap(),
            entry["purpose"].as_str().unwrap(),
            entry["n"].as_u64().unwrap(),
        )
        .unwrap();
        assert_eq!(format!("{seed:016x}"), entry["seed"].as_str().unwrap());
    }
}

#[test]
fn a_seed_refuses_a_number_past_2_to_the_53_and_a_bar_in_a_key() {
    assert_eq!(
        seed_of("p", "a", "b", 1 << 53).unwrap_err().values["rule"],
        "range"
    );
    assert_eq!(
        seed_of("p|q", "a", "b", 0).unwrap_err().values["rule"],
        "id"
    );
    assert!(seed_of("p", "a", "b", (1 << 53) - 1).is_ok());
}

#[test]
fn reads_the_scene_typescript_wrote_with_every_kind() {
    let bytes = read_fixture("every-kind.gridscene");
    let read = read_scene(&bytes).unwrap();
    let scene = &read.scene;
    assert_eq!(scene.contract, SCENE_CONTRACT);
    assert_eq!(scene.version, SCENE_VERSION);
    assert_eq!(scene.project_id, "every-kind");
    assert_eq!(scene.origin, [512345.123456789, 6123456.987654321, 42.5]);
    assert_eq!(scene.made_from.style, None);
    assert_eq!(scene.floors.len(), 2);
    assert_eq!(scene.rooms[1].outline.len(), 2);
    assert_eq!(scene.rooms[1].r#use, "hall");
    let kinds: Vec<_> = scene.portals.iter().map(|p| p.kind).collect();
    assert_eq!(
        kinds,
        [
            PortalKind::Rooflight,
            PortalKind::Void,
            PortalKind::Door,
            PortalKind::GlassWall,
            PortalKind::Opening,
            PortalKind::Window
        ]
    );
    assert_eq!(
        scene.portals[1].sides,
        [
            Some("first/room/study".to_string()),
            Some("ground/room/hall".to_string())
        ]
    );

    let wall = &scene.meshes[1];
    assert_eq!(
        wall.positions,
        BufferRef {
            offset: 0,
            count: 4,
            kind: BufferKind::F32x3
        }
    );
    assert_eq!(wall.indices.kind, BufferKind::U16);
    assert_eq!(wall.triangle_materials.kind, BufferKind::U8);
    assert_eq!(wall.attributes.len(), 4);
    assert!(
        wall.attributes
            .contains_key(&MeshAttribute::HeightAboveGround)
    );
    assert_eq!(wall.bevel_group.as_deref(), Some("ground/walls"));
    assert_eq!(wall.edge_radius, 0.002_f32);
    assert!(scene.meshes[2].closed && scene.meshes[0].normals.is_none());

    let chair = &scene.generators[0];
    assert_eq!(chair.params["back"], Param::Text("cane".into()));
    assert_eq!(chair.params["height"], Param::Number(0.82));
    assert_eq!(chair.params["legs"], Param::Numbers(vec![0.1, 0.2, 0.3]));
    assert_eq!(chair.params["padded"], Param::Flag(true));
    assert_eq!(chair.materials["seat"], 3);

    assert_eq!(
        scene
            .assemblies
            .iter()
            .map(|a| a.id.as_str())
            .collect::<Vec<_>>(),
        ["@flat", "@floor", "@tower"]
    );
    let tower_floor = &scene.assemblies[2].instances[0];
    assert_eq!(
        tower_floor.of,
        InstanceOf::Assembly {
            assembly: "@floor".into()
        }
    );
    let copy = tower_floor.copy.as_ref().unwrap();
    assert_eq!(
        copy.params["@floor/a/@flat/blind"]["drop"],
        Param::Number(0.5)
    );
    assert_eq!(copy.without, ["@floor/a/@flat/wall/w1"]);

    assert_eq!(
        scene.instances[0].of,
        InstanceOf::Generator {
            generator: "ground/set/chair-cane".into()
        }
    );
    assert_eq!(scene.instances[0].source, Source::Set);
    assert_eq!(scene.instances[0].swap["seat"], 4);
    assert_eq!(
        scene.instances[1].of,
        InstanceOf::Model {
            model: "models/sofa.fbx".into(),
            sha256: "d".repeat(64)
        }
    );
    assert!(scene.instances[1].catcher);
    assert_eq!(
        scene.instances[2].of,
        InstanceOf::Mesh {
            mesh: "ground/wall/w1".into()
        }
    );
    assert!(!scene.instances[2].visible.light);

    let brick = &scene.materials[0];
    let graph = brick.graph.as_ref().unwrap();
    assert_eq!(
        graph.nodes[0].params["pattern"],
        PatternParam::Text("stretcher".into())
    );
    assert_eq!(graph.nodes[0].params["course"], PatternParam::Number(0.075));
    assert_eq!(
        graph.nodes[2].params["colour"],
        PatternParam::Colour([0.625, 0.25, 0.125])
    );
    assert_eq!(
        brick.base,
        ColourInput::Graph {
            graph: "colour".into(),
            tint: [1.0, 1.0, 1.0]
        }
    );
    assert_eq!(brick.layers[0].kind, LayerKind::Dirt);
    assert_eq!(brick.layers[1].mask, ValueInput::Value { value: 0.5 });
    assert_eq!(brick.layout.kind, LayoutKind::SetOut);
    assert_eq!(brick.normal_map, Some(0));
    let glass = &scene.materials[1];
    assert_eq!(
        (
            glass.panes,
            glass.visible_transmittance,
            glass.coated,
            glass.thin
        ),
        (2, Some(0.78), true, true)
    );
    assert_eq!(
        scene.materials[2].base,
        ColourInput::Texture {
            texture: 1,
            tint: [0.5, 0.75, 0.25]
        }
    );
    assert_eq!(scene.materials[2].layers[0].kind, LayerKind::Wet);
    assert_eq!(
        scene.materials[3].thin_film,
        Some(ThinFilm {
            thickness: 300.0,
            ior: 1.4
        })
    );
    assert_eq!(scene.materials[4].glow.as_ref().unwrap().cd, 250.0);

    assert_eq!(
        scene.textures[0].data,
        TextureData::File {
            file: "textures/bricks.png".into()
        }
    );
    assert!(matches!(scene.textures[1].data, TextureData::Pixels { .. }));
    assert_eq!(scene.textures[1].space, ColourSpace::Linear);

    assert!(matches!(scene.lights[0].shape, LightShape::Sphere { .. }));
    assert!(matches!(scene.lights[1].shape, LightShape::Spot { .. }));
    assert!(matches!(scene.lights[2].shape, LightShape::Panel { .. }));
    assert!(matches!(
        scene.lights[3].shape,
        LightShape::Pattern {
            vertical: 3,
            horizontal: 2,
            ..
        }
    ));
    assert_eq!(scene.lights[3].circuit, "site:bollard");
    assert_eq!(scene.circuits[2].room, None);
    assert_eq!(scene.splats[0].clear, ["site/clear/box"]);

    assert_eq!(scene.sky.kind, SkyKind::Computed);
    assert_eq!(
        scene.sky.model,
        SkyModel::Perez {
            epsilon: 1.25,
            delta: 0.25
        }
    );
    assert_eq!(scene.sky.picture, Some(1));
    assert_eq!(scene.sky.moon.as_ref().unwrap().phase, 0.75);

    assert!(matches!(scene.volumes[0].shape, VolumeShape::Box { .. }));
    assert_eq!(
        scene.volumes[0].grid.as_ref().unwrap().density.kind,
        BufferKind::F16
    );
    assert_eq!(
        scene.volumes[1].shape,
        VolumeShape::Height {
            height: 2.0,
            falloff: 0.5
        }
    );
    assert_eq!(
        scene.volumes[2].shape,
        VolumeShape::Mesh {
            mesh: "site/clear/box".into()
        }
    );

    assert_eq!(
        scene.cameras.iter().map(|c| c.kind).collect::<Vec<_>>(),
        [
            CameraKind::Around,
            CameraKind::Perspective,
            CameraKind::Parallel
        ]
    );
    assert_eq!(scene.cameras[1].projection, Projection::Pannini { d: 0.5 });
    assert_eq!(scene.cameras[0].exposure, Some(12.0));
    assert_eq!(scene.showings[0].only, None);
    assert_eq!(
        scene.showings[1].only.as_deref(),
        Some(&["ground/room/hall".to_string(), "ground/wall/w1".to_string()][..])
    );

    assert_eq!(read.block.len() % 4, 0);
    assert_eq!(read.block, &bytes[bytes.len() - read.block.len()..]);
}

#[test]
fn writes_back_what_it_read_and_reads_that_as_the_same_scene() {
    let bytes = read_fixture("every-kind.gridscene");
    let read = read_scene(&bytes).unwrap();
    let written = write_scene(&read.scene, read.block).unwrap();
    let again = read_scene(&written).unwrap();
    assert_eq!(again.scene, read.scene);
    assert_eq!(again.block, read.block);
    // TypeScript reads this file in its own tests.
    assert_eq!(golden("every-kind.rust.gridscene", &written), written);
}

#[test]
fn reads_and_writes_back_the_line_scene_line_ask_lines_and_error() {
    let text = read_fixture("every-kind.json");
    let read: EveryKind = serde_json::from_slice(&text).unwrap();
    check_line_scene(&read.line_scene).unwrap();
    assert_eq!(
        read.line_scene.faces[3].rings[0][0][0],
        -9_007_199_254_740_991
    );
    assert_eq!(read.line_scene.faces[3].phase, Phase::Demolished);
    assert_eq!(
        read.line_scene
            .curves
            .iter()
            .map(|c| c.kind)
            .collect::<Vec<_>>(),
        [CurveKind::Cylinder, CurveKind::Sphere, CurveKind::Vault]
    );
    assert_eq!(read.line_ask.kind, LineKind::Section);
    assert_eq!(
        read.line_ask.show.as_deref(),
        Some(&[LineShow::Outline, LineShow::Cut, LineShow::Hidden][..])
    );
    assert_eq!(
        read.line_ask.figures.as_ref().unwrap().wish[0].activity,
        FigurePose::Talk
    );
    assert_eq!(read.lines.lines[0].kind, LineShow::Figure);
    assert!(read.lines.lines[1].arc.is_some() && read.lines.lines[1].behind_glass);
    assert_eq!(
        read.lines.fills.iter().map(|f| f.kind).collect::<Vec<_>>(),
        [
            FillKind::Cut,
            FillKind::Pattern,
            FillKind::Shadow,
            FillKind::Tone,
            FillKind::Figure
        ]
    );
    assert_eq!(read.engine_error.code, "engine/bad-scene");

    let line_scene = write_line_scene(&read.line_scene).unwrap();
    assert_eq!(read_line_scene(&line_scene).unwrap(), read.line_scene);
    let mut written = serde_json::to_vec_pretty(&read).unwrap();
    written.push(b'\n');
    let again: EveryKind = serde_json::from_slice(&written).unwrap();
    assert_eq!(again, read);
    // TypeScript reads this file in its own tests.
    assert_eq!(golden("every-kind.rust.json", &written), written);
}

#[test]
fn a_line_ask_with_no_show_leaves_it_out_and_reads_it_as_none() {
    let read: EveryKind = serde_json::from_slice(&read_fixture("every-kind.json")).unwrap();
    let mut ask = read.line_ask;
    ask.show = None;
    ask.figures = None;
    let text = serde_json::to_string(&ask).unwrap();
    assert!(!text.contains("\"show\""));
    assert!(text.contains("\"figures\":null"));
    let back: LineAsk = serde_json::from_str(&text).unwrap();
    assert_eq!(back.show, None);
}

#[test]
fn a_line_ask_whose_figures_wish_for_nothing_may_leave_wish_out() {
    let mut read: Value = serde_json::from_slice(&read_fixture("every-kind.json")).unwrap();
    let figures = read["lineAsk"]["figures"].as_object_mut().unwrap();
    assert!(figures.remove("wish").is_some());
    let ask: LineAsk = serde_json::from_value(read["lineAsk"].clone()).unwrap();
    let figures = ask.figures.unwrap();
    assert!(figures.wish.is_empty());
    assert_eq!(figures.treatment, Treatment::Tone);
}

#[test]
fn every_sky_model_and_projection_reads_as_written() {
    for (text, model) in [
        (
            r#"{"kind":"multiple-scattering"}"#,
            SkyModel::MultipleScattering,
        ),
        (r#"{"kind":"hosek-wilkie"}"#, SkyModel::HosekWilkie),
        (r#"{"kind":"cie","type":12}"#, SkyModel::Cie { r#type: 12 }),
        (
            r#"{"kind":"perez","epsilon":1.5,"delta":0.25}"#,
            SkyModel::Perez {
                epsilon: 1.5,
                delta: 0.25,
            },
        ),
    ] {
        assert_eq!(serde_json::from_str::<SkyModel>(text).unwrap(), model);
        assert_eq!(serde_json::to_string(&model).unwrap(), text);
    }
    assert_eq!(
        serde_json::to_string(&Projection::Perspective).unwrap(),
        r#"{"kind":"perspective"}"#
    );
    assert_eq!(
        serde_json::to_string(&SkyKind::Picture).unwrap(),
        r#""picture""#
    );
    assert_eq!(
        serde_json::to_string(&LineKind::PlanOblique).unwrap(),
        r#""plan-oblique""#
    );
}

#[test]
fn ignores_a_field_it_does_not_know() {
    let bytes = read_fixture("every-kind.gridscene");
    let (json, block) = split_scene(&bytes).unwrap();
    let mut value: Value = serde_json::from_slice(json).unwrap();
    value["sky"]["rainbow"] = Value::from(1);
    value["later"] = Value::from("x");
    let framed = frame_scene(&serde_json::to_vec(&value).unwrap(), block);
    let read = read_scene(&framed).unwrap();
    assert_eq!(read.scene, read_scene(&bytes).unwrap().scene);
}

#[derive(Deserialize)]
struct Case {
    fault: String,
    #[serde(default)]
    set: Vec<(String, Value)>,
    #[serde(default)]
    remove: Vec<String>,
    #[serde(default)]
    buffer: Vec<BufferPatch>,
    #[serde(default)]
    bytes: Vec<(usize, u8)>,
    json: Option<String>,
    code: String,
    ids: Vec<String>,
    values: BTreeMap<String, Value>,
}

#[derive(Deserialize)]
struct BufferPatch {
    at: String,
    element: u64,
    r#type: String,
    value: Value,
}

#[derive(Deserialize)]
struct Cases {
    scene: Vec<Case>,
    #[serde(rename = "lineScene")]
    line_scene: Vec<Case>,
}

fn cases() -> Cases {
    serde_json::from_slice(&read_fixture("refused.json")).unwrap()
}

fn patch(value: &mut Value, case: &Case) {
    for (at, to) in &case.set {
        *value
            .pointer_mut(at)
            .unwrap_or_else(|| panic!("{}: no {at}", case.fault)) = to.clone();
    }
    for at in &case.remove {
        let (parent, key) = at.rsplit_once('/').unwrap();
        value
            .pointer_mut(parent)
            .unwrap()
            .as_object_mut()
            .unwrap()
            .remove(key);
    }
}

fn patch_block(scene: &Value, block: &[u8], case: &Case) -> Vec<u8> {
    let mut out = block.to_vec();
    for p in &case.buffer {
        let offset = scene.pointer(&p.at).unwrap()["offset"].as_u64().unwrap();
        let number = match &p.value {
            Value::String(s) => s.parse::<f64>().unwrap(),
            v => v.as_f64().unwrap(),
        };
        let (size, bytes): (u64, Vec<u8>) = match p.r#type.as_str() {
            "f32" => (4, (number as f32).to_le_bytes().to_vec()),
            "u32" => (4, (number as u32).to_le_bytes().to_vec()),
            "u16" => (2, (number as u16).to_le_bytes().to_vec()),
            _ => (1, vec![number as u8]),
        };
        let at = (offset + p.element * size) as usize;
        out[at..at + bytes.len()].copy_from_slice(&bytes);
    }
    out
}

fn expect_refusal(found: EngineError, case: &Case) {
    assert_eq!(found.code, case.code, "{}: {found:?}", case.fault);
    assert_eq!(found.ids, case.ids, "{}: {found:?}", case.fault);
    for (key, value) in &case.values {
        assert_eq!(
            found.values.get(key),
            Some(value),
            "{}: {key} in {found:?}",
            case.fault
        );
    }
}

#[test]
fn refuses_what_typescript_refuses_with_the_same_code_rule_and_place() {
    let golden = read_fixture("every-kind.gridscene");
    let (json, block) = split_scene(&golden).unwrap();
    let base: Value = serde_json::from_slice(json).unwrap();
    let cases = cases();
    assert!(cases.scene.len() >= 40);
    for case in &cases.scene {
        let bytes = if !case.bytes.is_empty() {
            let mut bytes = golden.clone();
            for &(at, value) in &case.bytes {
                bytes[at] = value;
            }
            bytes
        } else {
            let mut scene = base.clone();
            patch(&mut scene, case);
            let block = patch_block(&scene, block, case);
            let text = case
                .json
                .clone()
                .map(String::into_bytes)
                .unwrap_or_else(|| serde_json::to_vec(&scene).unwrap());
            frame_scene(&text, &block)
        };
        match read_scene(&bytes) {
            Ok(_) => panic!("{}: not refused", case.fault),
            Err(found) => expect_refusal(found, case),
        }
    }
}

#[test]
fn refuses_the_line_scenes_typescript_refuses() {
    let base: Value = serde_json::from_slice(&read_fixture("every-kind.json")).unwrap();
    let base = base["lineScene"].clone();
    for case in &cases().line_scene {
        let mut scene = base.clone();
        patch(&mut scene, case);
        let text = case
            .json
            .clone()
            .map(String::into_bytes)
            .unwrap_or_else(|| serde_json::to_vec(&scene).unwrap());
        match read_line_scene(&text) {
            Ok(_) => panic!("{}: not refused", case.fault),
            Err(found) => expect_refusal(found, case),
        }
    }
}

fn every_kind() -> (Scene, Vec<u8>) {
    let bytes = read_fixture("every-kind.gridscene");
    let read = read_scene(&bytes).unwrap();
    (read.scene, read.block.to_vec())
}

#[test]
fn refuses_two_id_paths_with_one_64_bit_id() {
    let (scene, block) = every_kind();
    fn clash(path: &str) -> u64 {
        if path == "site/fog" || path == "first" {
            7
        } else {
            id_of(path)
        }
    }
    let found = check_scene_with(&scene, &block, clash).unwrap_err();
    assert_eq!(found.code, "engine/bad-scene");
    assert_eq!(found.ids, ["first", "site/fog"]);
    assert_eq!(found.values["rule"], "id-clash");
    assert_eq!(found.values["id"], "0000000000000007");
    assert!(check_scene(&scene, &block).is_ok());
}

#[test]
fn refuses_assemblies_more_than_three_deep_and_one_that_places_itself() {
    let (mut scene, block) = every_kind();
    let mut placing = scene.instances[4].clone();
    placing.id = "@city/t1".into();
    placing.copy = None;
    scene.assemblies.insert(
        0,
        Assembly {
            id: "@city".into(),
            instances: vec![placing],
            lights: vec![],
            rooms: vec![],
            portals: vec![],
        },
    );
    scene.instances[4].of = InstanceOf::Assembly {
        assembly: "@city".into(),
    };
    let found = check_scene(&scene, &block).unwrap_err();
    assert_eq!(
        (
            found.ids.clone(),
            found.values["rule"].clone(),
            found.values["at"].clone()
        ),
        (
            vec!["@city".to_string()],
            Value::from("assembly"),
            Value::from("/assemblies/0")
        )
    );

    let (mut scene, block) = every_kind();
    scene.assemblies[0].instances[0].of = InstanceOf::Assembly {
        assembly: "@tower".into(),
    };
    let found = check_scene(&scene, &block).unwrap_err();
    assert_eq!(found.values["at"], "/assemblies/0");
}

#[test]
fn will_not_write_a_number_json_cannot_hold() {
    let (mut scene, block) = every_kind();
    scene.meshes[1].edge_radius = f32::NAN;
    let found = write_scene(&scene, &block).unwrap_err();
    assert_eq!(found.values["rule"], "finite");
    assert_eq!(found.values["at"], "/meshes/1/edgeRadius");
    assert_eq!(found.ids, ["ground/wall/w1"]);

    let (mut scene, block) = every_kind();
    scene.cameras[0].exposure = Some(f32::INFINITY);
    assert_eq!(
        write_scene(&scene, &block).unwrap_err().values["rule"],
        "finite"
    );
}

#[test]
fn names_a_missing_field_where_it_belongs() {
    let bytes = read_fixture("every-kind.gridscene");
    let (json, block) = split_scene(&bytes).unwrap();
    let mut value: Value = serde_json::from_slice(json).unwrap();
    value["meshes"][1].as_object_mut().unwrap().remove("uv");
    let found = read_scene(&frame_scene(&serde_json::to_vec(&value).unwrap(), block)).unwrap_err();
    assert_eq!(found.values["rule"], "shape");
    assert_eq!(found.values["at"], "/meshes/1/uv");
    assert_eq!(found.ids, ["ground/wall/w1"]);
}

#[test]
fn names_the_files_the_engine_must_be_handed() {
    let (scene, _) = every_kind();
    let named = named_files(&scene);
    let found: Vec<_> = named
        .iter()
        .map(|f| {
            (
                f.sha256.chars().next().unwrap(),
                f.id.as_str(),
                f.name.as_str(),
            )
        })
        .collect();
    let seven = "7".repeat(64);
    let nine = "9".repeat(64);
    assert_eq!(
        found,
        [
            ('7', "ground/mist/hall", seven.as_str()),
            ('9', "site/scan/garden", nine.as_str()),
            ('d', "ground/object/sofa", "models/sofa.fbx"),
            ('e', "bricks.png", "textures/bricks.png"),
        ]
    );
    let found = missing_file(&scene, |sha| sha != "9".repeat(64)).unwrap_err();
    assert_eq!(found.code, "engine/missing-file");
    assert_eq!(found.ids, ["site/scan/garden"]);
    assert_eq!(found.values["name"], nine.as_str());
    assert!(missing_file(&scene, |_| true).is_ok());
}

#[test]
fn an_error_shows_its_code_and_values_never_a_sentence() {
    let found = seed_of("p", "a", "b", 1 << 53).unwrap_err();
    let shown = found.to_string();
    assert!(shown.starts_with("engine/bad-scene"), "{shown}");
}
