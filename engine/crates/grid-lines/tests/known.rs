//! Small scenes whose lines were worked out by hand (`tests/fixtures/known.json`), drawn by the
//! native build. The WebAssembly build draws the same file in
//! `packages/floorplan/src/lines/__tests__/load.test.ts` and must give the same lines.

use grid_lines::{Drawer, draw_json};
use grid_scene::{EngineError, LineAsk, LineDrawer, LineScene, Lines};
use serde::Deserialize;
use serde_json::{Value, json};
use std::path::PathBuf;

#[derive(Deserialize)]
struct Known {
    cases: Vec<Case>,
}

#[derive(Deserialize)]
struct Case {
    name: String,
    scene: Value,
    ask: Value,
    lines: Option<Lines>,
    error: Option<EngineError>,
}

fn cases() -> Vec<Case> {
    let path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/known.json");
    let text = std::fs::read(&path).unwrap_or_else(|e| panic!("{}: {e}", path.display()));
    serde_json::from_slice::<Known>(&text).unwrap().cases
}

fn draw(case: &Case) -> Result<Vec<u8>, Vec<u8>> {
    draw_json(
        &serde_json::to_vec(&case.scene).unwrap(),
        &serde_json::to_vec(&case.ask).unwrap(),
    )
}

#[test]
fn every_case_draws_the_lines_worked_out_by_hand() {
    let cases = cases();
    assert!(cases.len() >= 8);
    for case in &cases {
        match draw(case) {
            Ok(bytes) => {
                let lines: Lines = serde_json::from_slice(&bytes).unwrap();
                assert_eq!(Some(&lines), case.lines.as_ref(), "{}", case.name);
            }
            Err(bytes) => {
                let error: EngineError = serde_json::from_slice(&bytes).unwrap();
                assert_eq!(Some(&error), case.error.as_ref(), "{}", case.name);
            }
        }
    }
}

#[test]
fn the_drawer_answers_as_the_json_door_does() {
    for case in cases().iter().filter(|case| case.lines.is_some()) {
        let scene: LineScene = serde_json::from_value(case.scene.clone()).unwrap();
        let ask: LineAsk = serde_json::from_value(case.ask.clone()).unwrap();
        assert_eq!(
            Drawer.lines(&scene, &ask).as_ref(),
            Ok(case.lines.as_ref().unwrap()),
            "{}",
            case.name
        );
    }
}

#[test]
fn one_ask_gives_the_same_bytes_every_time() {
    for case in &cases() {
        assert_eq!(draw(case), draw(case), "{}", case.name);
    }
}

/// x becomes −x, in the scene, the camera and the lines.
fn mirror_point(point: &mut Value) {
    let x = point[0].as_f64().unwrap();
    point[0] = Value::from(-x);
}

#[test]
fn a_mirrored_building_draws_the_mirrored_lines() {
    for case in cases().iter().filter(|case| case.lines.is_some()) {
        let mut scene = case.scene.clone();
        for face in scene["faces"].as_array_mut().unwrap() {
            for ring in face["rings"].as_array_mut().unwrap() {
                for point in ring.as_array_mut().unwrap() {
                    let x = point[0].as_i64().unwrap();
                    point[0] = Value::from(-x);
                }
            }
        }
        let mut ask = case.ask.clone();
        mirror_point(&mut ask["camera"]["position"]);
        mirror_point(&mut ask["camera"]["direction"]);
        mirror_point(&mut ask["camera"]["up"]);
        if !ask["cut"].is_null() {
            mirror_point(&mut ask["cut"]["point"]);
            mirror_point(&mut ask["cut"]["toward"]);
        }
        let drawn = draw_json(
            &serde_json::to_vec(&scene).unwrap(),
            &serde_json::to_vec(&ask).unwrap(),
        )
        .unwrap_or_else(|_| panic!("{}", case.name));
        let drawn: Lines = serde_json::from_slice(&drawn).unwrap();

        // Seen in a mirror, paper is mirrored too: every line comes back at −x, its two ends
        // swapped so the left one comes first, as the crate writes them.
        let mut want = case.lines.clone().unwrap();
        for line in &mut want.lines {
            for point in &mut line.points {
                point[0] = 0.0 - point[0];
            }
            line.points.sort_by(|a, b| a.partial_cmp(b).unwrap());
        }
        let mut got = drawn;
        for lines in [&mut want, &mut got] {
            lines.lines.sort_by(|a, b| {
                (&a.part, format!("{:?}", a.kind))
                    .cmp(&(&b.part, format!("{:?}", b.kind)))
                    .then(a.points.partial_cmp(&b.points).unwrap())
            });
        }
        assert_eq!(got, want, "{}", case.name);
    }
}

/// `point` moved by `by`, coordinate by coordinate.
fn move_point(point: &mut Value, by: [f64; 3]) {
    for (k, d) in by.iter().enumerate() {
        point[k] = Value::from(point[k].as_f64().unwrap() + d);
    }
}

fn cross(a: [f64; 3], b: [f64; 3]) -> [f64; 3] {
    [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ]
}

fn dot(a: [f64; 3], b: [f64; 3]) -> f64 {
    a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

fn vector(v: &Value) -> [f64; 3] {
    [0, 1, 2].map(|k| v[k].as_f64().unwrap())
}

#[test]
fn a_building_moved_500_km_draws_the_same_lines_moved() {
    // 500 km east, 300 km south and 200 km up: 5e11, 3e11 and 2e11 micrometres, whole numbers a
    // double holds exactly. The camera and the section's plane move with the building, so every
    // line keeps its depth and moves on paper by the move seen from the camera: exactly, not to
    // within a rounding.
    let by_metres = [500_000.0, -300_000.0, 200_000.0];
    let by_micrometres = by_metres.map(|v| v * 1_000_000.0);
    for case in cases().iter().filter(|case| case.lines.is_some()) {
        let mut scene = case.scene.clone();
        for face in scene["faces"].as_array_mut().unwrap() {
            for ring in face["rings"].as_array_mut().unwrap() {
                for point in ring.as_array_mut().unwrap() {
                    for (k, d) in by_micrometres.iter().enumerate() {
                        point[k] = Value::from(point[k].as_i64().unwrap() + *d as i64);
                    }
                }
            }
        }
        let mut ask = case.ask.clone();
        move_point(&mut ask["camera"]["position"], by_metres);
        if !ask["cut"].is_null() {
            move_point(&mut ask["cut"]["point"], by_metres);
        }
        let drawn = draw_json(
            &serde_json::to_vec(&scene).unwrap(),
            &serde_json::to_vec(&ask).unwrap(),
        )
        .unwrap_or_else(|_| panic!("{}", case.name));
        let got: Lines = serde_json::from_slice(&drawn).unwrap();

        // On paper, x runs to the camera's right (its direction across its up) and y up it.
        let (direction, up) = (
            vector(&ask["camera"]["direction"]),
            vector(&ask["camera"]["up"]),
        );
        let by_millimetres = by_metres.map(|v| v * 1_000.0);
        let shift = [
            dot(by_millimetres, cross(direction, up)),
            dot(by_millimetres, up),
        ];
        assert!(shift[0] != 0.0 || shift[1] != 0.0, "{}", case.name);
        let mut want = case.lines.clone().unwrap();
        for line in &mut want.lines {
            for point in &mut line.points {
                *point = [point[0] + shift[0], point[1] + shift[1]];
            }
        }
        assert_eq!(got, want, "{}", case.name);
    }
}

#[test]
fn a_number_out_of_reach_is_refused_with_the_part_it_was_drawing() {
    // A part lifted by 1e308 m lands at infinity. A NaN or an infinity is a fault of the crate,
    // never drawn and never dropped: it is refused, naming the part.
    let case = &cases()[0];
    let column = json!({
        "contract": "grid-line-scene", "version": 1, "origin": [0.0, 0.0, 0.0], "faces": [],
        "curves": [{
            "part": "site/column/c", "kind": "cylinder", "centre": [0, 0, 0],
            "axis": [0.0, 0.0, 1.0], "radius": 200_000, "from": 0.0,
            "to": std::f64::consts::TAU, "height": 3_000_000
        }]
    });
    for (scene, part) in [(&case.scene, "site/item/box"), (&column, "site/column/c")] {
        let mut ask = case.ask.clone();
        ask["kind"] = json!("exploded");
        ask["lift"] = json!({ part: 1e308 });
        let refused = draw_json(
            &serde_json::to_vec(scene).unwrap(),
            &serde_json::to_vec(&ask).unwrap(),
        )
        .expect_err(part);
        let error: EngineError = serde_json::from_slice(&refused).unwrap();
        assert_eq!(error.code, grid_lines::NOT_FINITE, "{part}");
        assert_eq!(error.ids, vec![part.to_string()]);
    }
}
