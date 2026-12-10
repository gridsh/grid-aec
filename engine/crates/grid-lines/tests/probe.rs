//! The buildings the line crate is measured on, and the bytes every build must give for them.
//!
//! Three buildings of plain bays, made the same way here and in TypeScript
//! (`packages/floorplan/src/lines/__tests__/buildings.ts`): a small one of about 2,000 faces, one
//! of six floors and 300 rooms, and a tower of 50 floors. Each floor has its slab, outside walls
//! with a window in every bay (reveals and glass), inside walls with a door in every bay, and a
//! round column. `tests/fixtures/probe.json` names the buildings and the views, and holds the
//! BLAKE3 of the lines of each: the native build on every system checks them here, and the
//! WebAssembly build checks the same hashes in `load.test.ts`, so the two give the same bytes.
//!
//! All three are drawn on every run, the tower too. GRID_LINES_TIMES=1 prints how long each
//! drawing takes (`cargo test --release -p grid-lines --test probe -- --nocapture`).
//! GRID_WRITE_GOLDEN=1 writes the hashes again.

mod oracle;

use grid_lines::draw_json;
use grid_scene::{LineCurve, LineFace, LineScene, blake3};
use serde_json::{Value, json};
use std::path::PathBuf;
use std::time::Instant;

const BAY: i64 = 6_000_000;
const STOREY: i64 = 3_500_000;
const SLAB: i64 = 250_000;
const WALL: i64 = 200_000;
const DOOR: i64 = 450_000;
const LEAF: i64 = 20_000;

fn rect(axis: char, k: i64, u0: i64, v0: i64, u1: i64, v1: i64) -> Vec<[i64; 3]> {
    match axis {
        'z' => vec![[u0, v0, k], [u1, v0, k], [u1, v1, k], [u0, v1, k]],
        'y' => vec![[u0, k, v0], [u1, k, v0], [u1, k, v1], [u0, k, v1]],
        _ => vec![[k, u0, v0], [k, u1, v0], [k, u1, v1], [k, u0, v1]],
    }
}

fn reversed(mut ring: Vec<[i64; 3]>) -> Vec<[i64; 3]> {
    ring.reverse();
    ring
}

fn face(part: &str, kind: &str, rings: Vec<Vec<[i64; 3]>>) -> LineFace {
    serde_json::from_value(json!({
        "part": part, "kind": kind, "material": null, "phase": "new", "rings": rings
    }))
    .unwrap()
}

/// The six faces of a box: bottom, top, the two faces square to y, the two square to x.
fn boxed(faces: &mut Vec<LineFace>, part: &str, kind: &str, a: [i64; 3], b: [i64; 3]) {
    let [x0, y0, z0] = a;
    let [x1, y1, z1] = b;
    for ring in [
        rect('z', z0, x0, y0, x1, y1),
        rect('z', z1, x0, y0, x1, y1),
        rect('y', y0, x0, z0, x1, z1),
        rect('y', y1, x0, z0, x1, z1),
        rect('x', x0, y0, z0, y1, z1),
        rect('x', x1, y0, z0, y1, z1),
    ] {
        faces.push(face(part, kind, vec![ring]));
    }
}

struct Floor {
    name: String,
    bottom: i64,
    top: i64,
    depth: i64,
}

/// An outside wall along x, from y0 to y1, with a window in the middle of bay i.
fn wall_along_x(faces: &mut Vec<LineFace>, floor: &Floor, side: &str, i: i64, y0: i64, y1: i64) {
    let (x0, x1) = (i * BAY, (i + 1) * BAY);
    let (wx0, wx1) = (x0 + 1_500_000, x0 + 4_500_000);
    let (wz0, wz1) = (floor.bottom + 900_000, floor.bottom + 2_400_000);
    let (zb, zt) = (floor.bottom, floor.top);
    let part = format!("{}/wall/{side}{i:02}", floor.name);
    for rings in [
        vec![rect('z', zb, x0, y0, x1, y1)],
        vec![rect('z', zt, x0, y0, x1, y1)],
        vec![
            rect('y', y0, x0, zb, x1, zt),
            reversed(rect('y', y0, wx0, wz0, wx1, wz1)),
        ],
        vec![
            rect('y', y1, x0, zb, x1, zt),
            reversed(rect('y', y1, wx0, wz0, wx1, wz1)),
        ],
        vec![rect('x', x0, y0, zb, y1, zt)],
        vec![rect('x', x1, y0, zb, y1, zt)],
        vec![rect('z', wz0, wx0, y0, wx1, y1)],
        vec![rect('z', wz1, wx0, y0, wx1, y1)],
        vec![rect('x', wx0, y0, wz0, y1, wz1)],
        vec![rect('x', wx1, y0, wz0, y1, wz1)],
    ] {
        faces.push(face(&part, "wall", rings));
    }
    let glass = format!("{}/window/{side}{i:02}/glass", floor.name);
    let middle = (y0 + y1) / 2;
    faces.push(face(
        &glass,
        "glass",
        vec![rect('y', middle, wx0, wz0, wx1, wz1)],
    ));
}

/// An outside wall along y, from x0 to x1, with a window in the middle of bay j.
fn wall_along_y(faces: &mut Vec<LineFace>, floor: &Floor, side: &str, j: i64, x0: i64, x1: i64) {
    let (y0, y1) = ((j * BAY).max(WALL), ((j + 1) * BAY).min(floor.depth - WALL));
    let (wy0, wy1) = (j * BAY + 1_500_000, j * BAY + 4_500_000);
    let (wz0, wz1) = (floor.bottom + 900_000, floor.bottom + 2_400_000);
    let (zb, zt) = (floor.bottom, floor.top);
    let part = format!("{}/wall/{side}{j:02}", floor.name);
    for rings in [
        vec![rect('z', zb, x0, y0, x1, y1)],
        vec![rect('z', zt, x0, y0, x1, y1)],
        vec![
            rect('x', x0, y0, zb, y1, zt),
            reversed(rect('x', x0, wy0, wz0, wy1, wz1)),
        ],
        vec![
            rect('x', x1, y0, zb, y1, zt),
            reversed(rect('x', x1, wy0, wz0, wy1, wz1)),
        ],
        vec![rect('y', y0, x0, zb, x1, zt)],
        vec![rect('y', y1, x0, zb, x1, zt)],
        vec![rect('z', wz0, x0, wy0, x1, wy1)],
        vec![rect('z', wz1, x0, wy0, x1, wy1)],
        vec![rect('y', wy0, x0, wz0, x1, wz1)],
        vec![rect('y', wy1, x0, wz0, x1, wz1)],
    ] {
        faces.push(face(&part, "wall", rings));
    }
    let glass = format!("{}/window/{side}{j:02}/glass", floor.name);
    let middle = (x0 + x1) / 2;
    faces.push(face(
        &glass,
        "glass",
        vec![rect('x', middle, wy0, wz0, wy1, wz1)],
    ));
}

/// The building: `floors` floors of `nx` by `ny` bays.
fn building(floors: i64, nx: i64, ny: i64) -> LineScene {
    let (width, depth) = (nx * BAY, ny * BAY);
    let mut faces = Vec::new();
    let mut curves = Vec::new();
    for f in 0..floors {
        let floor = Floor {
            name: format!("f{f:02}"),
            bottom: f * STOREY + SLAB,
            top: (f + 1) * STOREY,
            depth,
        };
        let (zb, zt) = (floor.bottom, floor.top);
        let door_top = zb + 2_100_000;
        boxed(
            &mut faces,
            &format!("{}/slab/s", floor.name),
            "slab",
            [0, 0, f * STOREY],
            [width, depth, zb],
        );
        for i in 0..nx {
            wall_along_x(&mut faces, &floor, "s", i, 0, WALL);
        }
        for i in 0..nx {
            wall_along_x(&mut faces, &floor, "n", i, depth - WALL, depth);
        }
        for j in 0..ny {
            wall_along_y(&mut faces, &floor, "w", j, 0, WALL);
        }
        for j in 0..ny {
            wall_along_y(&mut faces, &floor, "e", j, width - WALL, width);
        }
        for i in 1..nx {
            for j in 0..ny {
                let (xa, xb) = (i * BAY - WALL / 2, i * BAY + WALL / 2);
                let ys = if j == 0 { WALL } else { j * BAY };
                let ye = if j == ny - 1 {
                    depth - WALL
                } else {
                    (j + 1) * BAY
                };
                let middle = j * BAY + BAY / 2;
                let (d0, d1) = (middle - DOOR, middle + DOOR);
                let wall = format!("{}/wall/x{i:02}{j:02}", floor.name);
                boxed(&mut faces, &wall, "wall", [xa, ys, zb], [xb, d0, zt]);
                boxed(&mut faces, &wall, "wall", [xa, d1, zb], [xb, ye, zt]);
                boxed(&mut faces, &wall, "wall", [xa, d0, door_top], [xb, d1, zt]);
                let door = format!("{}/door/x{i:02}{j:02}", floor.name);
                boxed(
                    &mut faces,
                    &door,
                    "door",
                    [i * BAY - LEAF, d0, zb],
                    [i * BAY + LEAF, d1, door_top],
                );
            }
        }
        for j in 1..ny {
            for i in 0..nx {
                let (ya, yb) = (j * BAY - WALL / 2, j * BAY + WALL / 2);
                let xs = if i == 0 { WALL } else { i * BAY };
                let xe = if i == nx - 1 {
                    width - WALL
                } else {
                    (i + 1) * BAY
                };
                let middle = i * BAY + BAY / 2;
                let (d0, d1) = (middle - DOOR, middle + DOOR);
                let wall = format!("{}/wall/y{i:02}{j:02}", floor.name);
                boxed(&mut faces, &wall, "wall", [xs, ya, zb], [d0, yb, zt]);
                boxed(&mut faces, &wall, "wall", [d1, ya, zb], [xe, yb, zt]);
                boxed(&mut faces, &wall, "wall", [d0, ya, door_top], [d1, yb, zt]);
                let door = format!("{}/door/y{i:02}{j:02}", floor.name);
                boxed(
                    &mut faces,
                    &door,
                    "door",
                    [d0, j * BAY - LEAF, zb],
                    [d1, j * BAY + LEAF, door_top],
                );
            }
        }
        curves.push(
            serde_json::from_value::<LineCurve>(json!({
                "part": format!("{}/column/c", floor.name),
                "kind": "cylinder",
                "centre": [BAY / 2, BAY / 2, zb],
                "axis": [0.0, 0.0, 1.0],
                "radius": 200_000,
                "from": 0.0,
                "to": std::f64::consts::TAU,
                "height": zt - zb,
            }))
            .unwrap(),
        );
    }
    boxed(
        &mut faces,
        "roof/slab/r",
        "roof",
        [0, 0, floors * STOREY],
        [width, depth, floors * STOREY + SLAB],
    );
    faces.sort_by(|a, b| a.part.as_bytes().cmp(b.part.as_bytes()));
    curves.sort_by(|a, b| a.part.as_bytes().cmp(b.part.as_bytes()));
    LineScene {
        contract: "grid-line-scene".to_string(),
        version: 1,
        origin: [0.0, 0.0, 0.0],
        faces,
        curves,
    }
}

fn fixture() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/probe.json")
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

/// How many straight lines are shorter than a nanometre on paper: two ends that differ only by
/// rounding, which would be a line of no length in a drawing and a degenerate entity in a file.
fn short_lines(lines: &Value) -> usize {
    lines["lines"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|line| line["arc"].is_null())
        .filter(|line| {
            let p = |i: usize, k: usize| line["points"][i][k].as_f64().unwrap();
            let (dx, dy) = (p(1, 0) - p(0, 0), p(1, 1) - p(0, 1));
            (dx * dx + dy * dy).sqrt() < 1e-6
        })
        .count()
}

fn flag(name: &str) -> bool {
    std::env::var(name).as_deref() == Ok("1")
}

#[test]
fn every_build_draws_the_buildings_to_the_same_bytes() {
    let mut probe: Value = serde_json::from_slice(&std::fs::read(fixture()).unwrap()).unwrap();
    let (write, times) = (flag("GRID_WRITE_GOLDEN"), flag("GRID_LINES_TIMES"));
    let mut answers = serde_json::Map::new();
    let mut checked = 0;
    let buildings = probe["buildings"].as_object().unwrap().clone();
    for (name, building_of) in &buildings {
        let made = Instant::now();
        let n = |key: &str| building_of[key].as_i64().unwrap();
        let scene = building(n("floors"), n("nx"), n("ny"));
        let scene_json = serde_json::to_vec(&scene).unwrap();
        if times {
            println!(
                "{name}: {} faces, {} curves, {} bytes of JSON, made in {:?}",
                scene.faces.len(),
                scene.curves.len(),
                scene_json.len(),
                made.elapsed()
            );
        }
        for view in building_of["views"].as_array().unwrap() {
            let view = view.as_str().unwrap();
            let ask = serde_json::to_vec(&probe["views"][view]).unwrap();
            let start = Instant::now();
            let drawn = draw_json(&scene_json, &ask)
                .unwrap_or_else(|e| panic!("{name} {view}: {}", String::from_utf8_lossy(&e)));
            let took = start.elapsed();
            let lines: Value = serde_json::from_slice(&drawn).unwrap();
            let key = format!("{name} {view}");
            assert_eq!(
                short_lines(&lines),
                0,
                "{key}: lines shorter than a nanometre"
            );
            let answer = json!({
                "faces": scene.faces.len(),
                "lines": lines["lines"].as_array().unwrap().len(),
                "bytes": drawn.len(),
                "blake3": hex(&blake3(&drawn)),
            });
            if times {
                println!(
                    "  {view}: {} lines, {} bytes, {took:?}",
                    answer["lines"], answer["bytes"]
                );
            }
            if !write {
                assert_eq!(answer, probe["answers"][&key], "{key}");
            }
            answers.insert(key, answer);
            checked += 1;
        }
    }
    assert_eq!(checked, 14);
    if write {
        probe["answers"] = Value::Object(answers);
        let text = serde_json::to_string_pretty(&probe).unwrap();
        std::fs::write(fixture(), format!("{text}\n")).unwrap();
    }
}

#[test]
fn the_buildings_have_the_sizes_they_are_named_for() {
    let probe: Value = serde_json::from_slice(&std::fs::read(fixture()).unwrap()).unwrap();
    let size = |name: &str| {
        let b = &probe["buildings"][name];
        let n = |key: &str| b[key].as_i64().unwrap();
        let scene = building(n("floors"), n("nx"), n("ny"));
        (
            scene.faces.len(),
            n("floors") * n("nx") * n("ny"),
            grid_scene::check_line_scene(&scene),
        )
    };
    let (faces, _, checked) = size("small");
    assert!((1_900..=2_100).contains(&faces), "{faces}");
    assert_eq!(checked, Ok(()));
    let (_, rooms, checked) = size("medium");
    assert_eq!(rooms, 300);
    assert_eq!(checked, Ok(()));
    assert_eq!(probe["buildings"]["tower"]["floors"], 50);
}

#[test]
fn the_small_building_draws_each_seen_edge_once() {
    let probe: Value = serde_json::from_slice(&std::fs::read(fixture()).unwrap()).unwrap();
    let b = &probe["buildings"]["small"];
    let n = |key: &str| b[key].as_i64().unwrap();
    let scene = building(n("floors"), n("nx"), n("ny"));
    let scene_json = serde_json::to_vec(&scene).unwrap();
    for view in ["plan", "elevation", "section", "axonometric"] {
        let ask: grid_scene::LineAsk =
            serde_json::from_value(probe["views"][view].clone()).unwrap();
        let drawn = draw_json(&scene_json, &serde_json::to_vec(&ask).unwrap()).unwrap();
        let lines: grid_scene::Lines = serde_json::from_slice(&drawn).unwrap();
        // Steps of 50 mm, half a millimetre on paper at 1:100: the building is large for a check
        // run without optimisation.
        let found = oracle::check(&scene, &ask, &lines, 50_000.0);
        eprintln!(
            "small {view}: {} points judged, {} not: {:?}",
            found.judged, found.unsure, found.why
        );
        assert!(found.clean(), "small {view}: {found:#?}");
    }
}
