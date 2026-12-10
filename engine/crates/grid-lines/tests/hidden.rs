//! Hidden lines checked against the building itself.
//!
//! A two-floor house (slabs, walls in pieces that touch, a window with reveals and glass, an inner
//! wall with a door, a table on the floor, a pitched roof, a shallow canopy whose ridge is too
//! flat to draw) and the same blocks turned by 30° about a vertical axis, drawn in plans,
//! elevations, sections and axonometric views. Every view is checked by the ray-casting check in
//! `oracle/` (nothing missed, nothing wrong, nothing doubled), and moving, turning and mirroring
//! the building moves, turns and mirrors its lines.

mod oracle;
mod solids;

use grid_lines::{Drawer, TOO_LARGE};
use grid_scene::{LineAsk, LineDrawer, LineScene, LineShow, Lines};
use serde_json::{Value, json};

type P = [i64; 3];

const M: i64 = 1_000_000;

fn rect(axis: char, k: i64, u0: i64, v0: i64, u1: i64, v1: i64) -> Vec<P> {
    match axis {
        'z' => vec![[u0, v0, k], [u1, v0, k], [u1, v1, k], [u0, v1, k]],
        'y' => vec![[u0, k, v0], [u1, k, v0], [u1, k, v1], [u0, k, v1]],
        _ => vec![[k, u0, v0], [k, u1, v0], [k, u1, v1], [k, u0, v1]],
    }
}

fn reversed(mut ring: Vec<P>) -> Vec<P> {
    ring.reverse();
    ring
}

struct Faces(Vec<Value>);

impl Faces {
    fn add(&mut self, part: &str, kind: &str, material: Option<&str>, rings: Vec<Vec<P>>) {
        self.0.push(json!({
            "part": part, "kind": kind, "material": material, "phase": "new", "rings": rings
        }));
    }

    /// A box with every face facing out.
    fn cuboid(&mut self, part: &str, kind: &str, material: Option<&str>, a: P, b: P) {
        let ([x0, y0, z0], [x1, y1, z1]) = (a, b);
        for ring in [
            reversed(rect('z', z0, x0, y0, x1, y1)),
            rect('z', z1, x0, y0, x1, y1),
            rect('y', y0, x0, z0, x1, z1),
            reversed(rect('y', y1, x0, z0, x1, z1)),
            reversed(rect('x', x0, y0, z0, y1, z1)),
            rect('x', x1, y0, z0, y1, z1),
        ] {
            self.add(part, kind, material, vec![ring]);
        }
    }

    /// A wall along x with a window through it, its reveals, and the glass in the middle.
    #[allow(clippy::too_many_arguments)]
    fn wall_with_window(
        &mut self,
        part: &str,
        glass: &str,
        a: P,
        b: P,
        (wx0, wx1): (i64, i64),
        (wz0, wz1): (i64, i64),
    ) {
        let ([x0, y0, z0], [x1, y1, z1]) = (a, b);
        let brick = Some("brick");
        self.add(
            part,
            "wall",
            brick,
            vec![reversed(rect('z', z0, x0, y0, x1, y1))],
        );
        self.add(part, "wall", brick, vec![rect('z', z1, x0, y0, x1, y1)]);
        self.add(
            part,
            "wall",
            brick,
            vec![
                rect('y', y0, x0, z0, x1, z1),
                reversed(rect('y', y0, wx0, wz0, wx1, wz1)),
            ],
        );
        self.add(
            part,
            "wall",
            brick,
            vec![
                reversed(rect('y', y1, x0, z0, x1, z1)),
                rect('y', y1, wx0, wz0, wx1, wz1),
            ],
        );
        self.add(
            part,
            "wall",
            brick,
            vec![reversed(rect('x', x0, y0, z0, y1, z1))],
        );
        self.add(part, "wall", brick, vec![rect('x', x1, y0, z0, y1, z1)]);
        self.add(part, "wall", brick, vec![rect('z', wz0, wx0, y0, wx1, y1)]);
        self.add(
            part,
            "wall",
            brick,
            vec![reversed(rect('z', wz1, wx0, y0, wx1, y1))],
        );
        self.add(part, "wall", brick, vec![rect('x', wx0, y0, wz0, y1, wz1)]);
        self.add(
            part,
            "wall",
            brick,
            vec![reversed(rect('x', wx1, y0, wz0, y1, wz1))],
        );
        let middle = (y0 + y1) / 2;
        self.add(
            glass,
            "glass",
            None,
            vec![rect('y', middle, wx0, wz0, wx1, wz1)],
        );
    }

    /// A prism along x over `x0..x1`, `y0..y1`, from `z0` up to eaves at `eave` and a ridge at
    /// `ridge` over the middle.
    #[allow(clippy::too_many_arguments)]
    fn gable(
        &mut self,
        part: &str,
        material: Option<&str>,
        x0: i64,
        x1: i64,
        y0: i64,
        y1: i64,
        eave: i64,
        ridge: i64,
        z0: i64,
    ) {
        let ym = (y0 + y1) / 2;
        let kind = "roof";
        self.add(
            part,
            kind,
            material,
            vec![reversed(rect('z', z0, x0, y0, x1, y1))],
        );
        if eave > z0 {
            self.add(part, kind, material, vec![rect('y', y0, x0, z0, x1, eave)]);
            self.add(
                part,
                kind,
                material,
                vec![reversed(rect('y', y1, x0, z0, x1, eave))],
            );
        }
        self.add(
            part,
            kind,
            material,
            vec![vec![
                [x0, y0, eave],
                [x1, y0, eave],
                [x1, ym, ridge],
                [x0, ym, ridge],
            ]],
        );
        self.add(
            part,
            kind,
            material,
            vec![vec![
                [x1, y1, eave],
                [x0, y1, eave],
                [x0, ym, ridge],
                [x1, ym, ridge],
            ]],
        );
        let end = |x: i64| {
            let mut ring = vec![[x, y0, z0]];
            if eave > z0 {
                ring.push([x, y0, eave]);
            }
            ring.push([x, ym, ridge]);
            if eave > z0 {
                ring.push([x, y1, eave]);
            }
            ring.push([x, y1, z0]);
            ring
        };
        self.add(part, kind, material, vec![reversed(end(x0))]);
        self.add(part, kind, material, vec![end(x1)]);
    }
}

fn scene(mut faces: Vec<Value>) -> LineScene {
    faces.sort_by(|a, b| {
        a["part"]
            .as_str()
            .unwrap()
            .as_bytes()
            .cmp(b["part"].as_str().unwrap().as_bytes())
    });
    serde_json::from_value(json!({
        "contract": "grid-line-scene",
        "version": 1,
        "origin": [0.0, 0.0, 0.0],
        "faces": faces,
        "curves": []
    }))
    .unwrap()
}

/// The house: ten by eight metres, two floors and a roof.
fn house() -> LineScene {
    let mut f = Faces(Vec::new());
    let (w, d, t) = (10 * M, 8 * M, 200_000);
    let concrete = Some("concrete");
    let brick = Some("brick");
    f.cuboid("g/slab/s", "slab", concrete, [0, 0, -300_000], [w, d, 0]);
    f.cuboid(
        "f/slab/s",
        "slab",
        concrete,
        [0, 0, 3 * M],
        [w, d, 3_250_000],
    );
    for (floor, z0, z1) in [("g", 0, 3 * M), ("f", 3_250_000, 6 * M)] {
        if floor == "g" {
            f.wall_with_window(
                "g/wall/s1",
                "g/window/w1",
                [0, 0, z0],
                [6 * M, t, z1],
                (2 * M, 4 * M),
                (900_000, 2_100_000),
            );
            f.cuboid("g/wall/s2", "wall", brick, [6 * M, 0, z0], [w, t, z1]);
        } else {
            f.wall_with_window(
                "f/wall/s",
                "f/window/w1",
                [0, 0, z0],
                [w, t, z1],
                (6 * M, 8 * M),
                (4 * M, 5_200_000),
            );
        }
        f.cuboid(
            &format!("{floor}/wall/n"),
            "wall",
            brick,
            [0, d - t, z0],
            [w, d, z1],
        );
        f.cuboid(
            &format!("{floor}/wall/w"),
            "wall",
            brick,
            [0, t, z0],
            [t, d - t, z1],
        );
        f.cuboid(
            &format!("{floor}/wall/e"),
            "wall",
            brick,
            [w - t, t, z0],
            [w, d - t, z1],
        );
    }
    // An inner wall with a door in it, and the door's leaf.
    let (xa, xb) = (5 * M - 50_000, 5 * M + 50_000);
    f.cuboid("g/wall/i1", "wall", brick, [xa, t, 0], [xb, 3 * M, 3 * M]);
    f.cuboid(
        "g/wall/i1",
        "wall",
        brick,
        [xa, 3_900_000, 0],
        [xb, d - t, 3 * M],
    );
    f.cuboid(
        "g/wall/i1",
        "wall",
        brick,
        [xa, 3 * M, 2_100_000],
        [xb, 3_900_000, 3 * M],
    );
    f.cuboid(
        "g/door/d1",
        "door",
        Some("oak"),
        [5 * M - 20_000, 3 * M, 0],
        [5 * M + 20_000, 3_900_000, 2_100_000],
    );
    // A table standing on the floor.
    f.cuboid(
        "g/item/t",
        "item",
        Some("oak"),
        [M, M, 0],
        [2 * M, 2 * M, 750_000],
    );
    // The roof, standing on the upper walls, and a canopy too flat to draw its ridge.
    f.gable("roof/r", Some("tile"), 0, w, 0, d, 6 * M, 8 * M, 6 * M);
    f.gable(
        "site/canopy",
        Some("steel"),
        11 * M,
        14 * M,
        2 * M,
        6 * M,
        2_600_000,
        2_774_978,
        2_500_000,
    );
    scene(f.0)
}

/// Blocks turned by 30° about a vertical axis.
fn turned() -> LineScene {
    turned_by(30.0)
}

/// Blocks turned by an angle in degrees about a vertical axis: walls with a window, the slab they
/// stand on, a box on the slab and a pitched roof on the walls.
fn turned_by(degrees: f64) -> LineScene {
    let mut f = Faces(Vec::new());
    f.cuboid(
        "g/slab/s",
        "slab",
        Some("concrete"),
        [0, 0, -300_000],
        [8 * M, 6 * M, 0],
    );
    f.wall_with_window(
        "g/wall/s",
        "g/window/w",
        [0, 0, 0],
        [8 * M, 300_000, 3 * M],
        (3 * M, 5 * M),
        (M, 2 * M),
    );
    f.cuboid(
        "g/wall/w",
        "wall",
        Some("brick"),
        [0, 300_000, 0],
        [300_000, 6 * M, 3 * M],
    );
    f.cuboid(
        "g/item/box",
        "item",
        None,
        [2 * M, 2 * M, 0],
        [3 * M, 4 * M, 1_500_000],
    );
    f.gable(
        "roof/r",
        Some("tile"),
        0,
        8 * M,
        0,
        6 * M,
        3 * M,
        4_500_000,
        3 * M,
    );
    let (c, s) = (degrees.to_radians().cos(), degrees.to_radians().sin());
    for face in &mut f.0 {
        for ring in face["rings"].as_array_mut().unwrap() {
            for p in ring.as_array_mut().unwrap() {
                let (x, y) = (p[0].as_f64().unwrap(), p[1].as_f64().unwrap());
                p[0] = json!((x * c - y * s).round() as i64 + 3 * M);
                p[1] = json!((x * s + y * c).round() as i64 - 2 * M);
            }
        }
    }
    scene(f.0)
}

fn camera(direction: [f64; 3], position: [f64; 3], up: [f64; 3]) -> Value {
    json!({
        "aperture": 0, "cutFloor": null, "direction": direction, "exposure": null,
        "focalLength": 50, "focus": 50, "height": 3000, "id": "view", "kind": "parallel",
        "near": 0.1, "position": position, "projection": {"kind": "perspective"},
        "shift": [0, 0], "showing": null, "span": 100, "up": up, "verticals": 1, "width": 4000
    })
}

fn ask(
    kind: &str,
    camera: Value,
    cut: Option<([f64; 3], [f64; 3])>,
    show: Option<Value>,
) -> LineAsk {
    let mut ask = json!({
        "camera": camera,
        "cut": cut.map(|(point, toward)| json!({"point": point, "toward": toward})),
        "figures": null,
        "kind": kind,
        "lift": {},
        "sun": null
    });
    if let Some(show) = show {
        ask["show"] = show;
    }
    serde_json::from_value(ask).unwrap()
}

const UP: [f64; 3] = [0.0, 0.0, 1.0];
const NORTH: [f64; 3] = [0.0, 1.0, 0.0];

/// Every view the house is drawn in, by name.
fn views() -> Vec<(&'static str, LineAsk)> {
    let hidden = json!([
        "outline", "crease", "border", "material", "crossing", "cut", "glazing", "hidden"
    ]);
    vec![
        (
            "plan",
            ask(
                "plan",
                camera([0.0, 0.0, -1.0], [5.0, 4.0, 50.0], NORTH),
                Some(([0.0, 0.0, 1.5], [0.0, 0.0, -1.0])),
                None,
            ),
        ),
        (
            "upper plan",
            ask(
                "plan",
                camera([0.0, 0.0, -1.0], [5.0, 4.0, 50.0], NORTH),
                Some(([0.0, 0.0, 4.5], [0.0, 0.0, -1.0])),
                None,
            ),
        ),
        (
            "roof plan",
            ask(
                "plan",
                camera([0.0, 0.0, -1.0], [5.0, 4.0, 50.0], NORTH),
                None,
                None,
            ),
        ),
        (
            "south",
            ask(
                "elevation",
                camera([0.0, 1.0, 0.0], [5.0, -50.0, 3.0], UP),
                None,
                None,
            ),
        ),
        (
            "east",
            ask(
                "elevation",
                camera([-1.0, 0.0, 0.0], [60.0, 4.0, 3.0], UP),
                None,
                None,
            ),
        ),
        (
            "north",
            ask(
                "elevation",
                camera([0.0, -1.0, 0.0], [5.0, 60.0, 3.0], UP),
                None,
                None,
            ),
        ),
        (
            "west hidden",
            ask(
                "elevation",
                camera([1.0, 0.0, 0.0], [-50.0, 4.0, 3.0], UP),
                None,
                Some(hidden),
            ),
        ),
        (
            "section across",
            ask(
                "section",
                camera([1.0, 0.0, 0.0], [-50.0, 4.0, 3.0], UP),
                Some(([3.0, 0.0, 0.0], [1.0, 0.0, 0.0])),
                None,
            ),
        ),
        (
            "section along",
            ask(
                "section",
                camera([0.0, 1.0, 0.0], [5.0, -50.0, 3.0], UP),
                Some(([0.0, 3.5, 0.0], [0.0, 1.0, 0.0])),
                None,
            ),
        ),
        (
            "axonometric",
            ask(
                "axonometric",
                camera([0.6, 0.48, -0.64], [-60.0, -45.0, 80.0], UP),
                None,
                None,
            ),
        ),
        (
            "axonometric from the back",
            ask(
                "axonometric",
                camera([-0.5, 0.7, -0.5], [60.0, -40.0, 60.0], UP),
                None,
                None,
            ),
        ),
        (
            "steep cut axonometric",
            ask(
                "axonometric",
                camera([0.3, 0.3, -0.9], [-30.0, -30.0, 90.0], UP),
                Some(([0.0, 0.0, 1.5], [0.0, 0.0, -1.0])),
                None,
            ),
        ),
        (
            "cut axonometric",
            ask(
                "axonometric",
                camera([0.6, 0.48, -0.64], [-60.0, -45.0, 80.0], UP),
                Some(([0.0, 0.0, 1.5], [0.0, 0.0, -1.0])),
                None,
            ),
        ),
    ]
}

fn draw(scene: &LineScene, ask: &LineAsk) -> Lines {
    Drawer.lines(scene, ask).unwrap()
}

/// Steps of ten millimetres: a tenth of a millimetre on paper at 1:100.
const STEP: f64 = 10_000.0;

/// Steps of fifty millimetres for the check by solids, which asks more of each point.
const SOLID_STEP: f64 = 50_000.0;

fn checked(name: &str, scene: &LineScene, ask: &LineAsk) {
    let (judged, unsure) = clean(name, scene, ask);
    assert!(
        judged > 2 * unsure,
        "{name}: too few points judged: {judged} judged, {unsure} not"
    );
}

/// Draws the view and checks it both ways, edge by edge and by the parts' solids; gives the
/// points the first check judged and those it did not.
fn clean(name: &str, scene: &LineScene, ask: &LineAsk) -> (usize, usize) {
    let lines = draw(scene, ask);
    let found = oracle::check(scene, ask, &lines, STEP);
    let solid = solids::check(scene, ask, &lines, SOLID_STEP);
    eprintln!(
        "{name}: {} lines, {} points judged, {} not: {:?}; {} judged by solids",
        lines.lines.len(),
        found.judged,
        found.unsure,
        found.why,
        solid.judged
    );
    assert!(found.clean(), "{name}: {found:#?}");
    assert!(solid.clean(), "{name}: {solid:#?}");
    (found.judged, found.unsure)
}

#[test]
fn every_view_of_the_house_draws_each_seen_edge_once() {
    let house = house();
    for (name, ask) in views() {
        checked(name, &house, &ask);
    }
}

/// The four views each fixture building is drawn in, worked out from its size: a plan cut 1.2 m
/// above the ground floor, the front elevation, a section across its middle and an axonometric.
fn fixture_views(scene: &LineScene) -> Vec<(&'static str, LineAsk)> {
    let mut lo = [f64::INFINITY; 3];
    let mut hi = [f64::NEG_INFINITY; 3];
    for p in scene.faces.iter().flat_map(|f| f.rings.iter().flatten()) {
        for k in 0..3 {
            lo[k] = lo[k].min(p[k] as f64 / 1e6);
            hi[k] = hi[k].max(p[k] as f64 / 1e6);
        }
    }
    let middle = [0, 1, 2].map(|k| (lo[k] + hi[k]) / 2.0);
    vec![
        (
            "plan",
            ask(
                "plan",
                camera(
                    [0.0, 0.0, -1.0],
                    [middle[0], middle[1], hi[2] + 50.0],
                    NORTH,
                ),
                Some(([middle[0], middle[1], 1.2], [0.0, 0.0, -1.0])),
                None,
            ),
        ),
        (
            "front",
            ask(
                "elevation",
                camera([0.0, 1.0, 0.0], [middle[0], lo[1] - 50.0, middle[2]], UP),
                None,
                None,
            ),
        ),
        (
            "section",
            ask(
                "section",
                camera([1.0, 0.0, 0.0], [lo[0] - 50.0, middle[1], middle[2]], UP),
                Some(([middle[0], middle[1], middle[2]], [1.0, 0.0, 0.0])),
                None,
            ),
        ),
        (
            "axonometric",
            ask(
                "axonometric",
                camera(
                    [0.6, 0.48, -0.64],
                    [middle[0] - 60.0, middle[1] - 48.0, middle[2] + 64.0],
                    UP,
                ),
                None,
                None,
            ),
        ),
    ]
}

/// The ten fixture buildings' line scenes, as the plan's TypeScript makes them
/// (`packages/floorplan/src/lines/scene.ts`), each drawn in four views: forty in all.
#[test]
fn every_fixture_building_draws_each_seen_edge_once() {
    let folder =
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/drawings");
    let mut names: Vec<_> = std::fs::read_dir(&folder)
        .unwrap()
        .map(|e| e.unwrap().path())
        .filter(|p| p.extension().is_some_and(|e| e == "json"))
        .collect();
    names.sort();
    assert_eq!(names.len(), 10);
    let mut views = 0;
    for path in names {
        let scene: LineScene = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
        let building = path.file_stem().unwrap().to_string_lossy().to_string();
        for (view, ask) in fixture_views(&scene) {
            checked(&format!("{building} {view}"), &scene, &ask);
            views += 1;
        }
    }
    assert_eq!(views, 40);
}

#[test]
fn every_view_of_turned_blocks_draws_each_seen_edge_once() {
    let blocks = turned();
    for (name, ask) in views() {
        checked(name, &blocks, &ask);
    }
}

/// The blocks turned to angles that put no edge on an axis, in a plan, an elevation, a section and
/// an axonometric.
#[test]
fn blocks_turned_to_many_angles_draw_each_seen_edge_once() {
    let count: usize = std::env::var("GRID_TURNS").map_or(12, |v| v.parse().unwrap());
    let views = views();
    let (mut judged, mut unsure) = (0, 0);
    for k in 0..count {
        let degrees = 3.7 + 360.0 * k as f64 / count as f64;
        let blocks = turned_by(degrees);
        for i in [0, 3, 7, 9] {
            let (name, ask) = &views[i];
            let (j, u) = clean(&format!("{name} at {degrees:.2}°"), &blocks, ask);
            judged += j;
            unsure += u;
        }
    }
    // A turned face's corners, rounded, may not lie in one plane: near its outline, the check
    // cannot tell, so fewer points are judged in some views. Over all of them, most are.
    assert!(judged > 2 * unsure, "{judged} judged, {unsure} not");
}

fn kinds_near(lines: &Lines, at: [f64; 2], reach: f64) -> Vec<(String, LineShow)> {
    let mut found: Vec<(String, LineShow)> = lines
        .lines
        .iter()
        .filter(|l| l.qi == 0 && l.arc.is_none())
        .filter(|l| {
            let (a, b) = (l.points[0], l.points[1]);
            let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
            let t =
                (((at[0] - a[0]) * dx + (at[1] - a[1]) * dy) / (dx * dx + dy * dy)).clamp(0.0, 1.0);
            let (x, y) = (a[0] + dx * t - at[0], a[1] + dy * t - at[1]);
            (x * x + y * y).sqrt() < reach
        })
        .map(|l| (l.part.as_str().to_string(), l.kind))
        .collect();
    found.sort_by(|a, b| a.0.cmp(&b.0));
    found
}

#[test]
fn walls_that_touch_are_cut_as_one_solid() {
    let views = views();
    let plan = &views[0].1;
    let lines = draw(&house(), plan);
    // Where the two pieces of the south wall meet, halfway through its thickness: no line.
    assert_eq!(kinds_near(&lines, [6_000.0, 100.0], 1.0), vec![]);
    // Where the west wall runs into the south wall, inside the south wall: no line.
    assert_eq!(kinds_near(&lines, [100.0, 200.0], 1.0), vec![]);
    // The south wall's outside face is cut in three lines: either side of the window, and the
    // second piece of wall.
    let outside: Vec<_> = lines
        .lines
        .iter()
        .filter(|l| l.kind == LineShow::Cut && l.points.iter().all(|p| p[1].abs() < 1e-9))
        .collect();
    assert_eq!(outside.len(), 3, "{outside:#?}");
}

#[test]
fn a_crease_flatter_than_fifteen_degrees_is_not_drawn() {
    let views = views();
    let roof_plan = &views[2].1;
    let lines = draw(&house(), roof_plan);
    // The roof's ridge, at 53°, is drawn; the canopy's, at 10°, is not.
    assert!(
        kinds_near(&lines, [5_000.0, 4_000.0], 1.0)
            .contains(&("roof/r".to_string(), LineShow::Crease))
    );
    assert_eq!(kinds_near(&lines, [12_500.0, 4_000.0], 1.0), vec![]);
}

#[test]
fn where_parts_meet_out_of_plane_the_line_is_a_crossing() {
    let views = views();
    let axonometric = &views[11].1;
    assert_eq!(views[11].0, "steep cut axonometric");
    let lines = draw(&house(), axonometric);
    // The table's foot on the floor is where two parts cross: it is drawn, once.
    let crossings: Vec<_> = lines
        .lines
        .iter()
        .filter(|l| l.kind == LineShow::Crossing && l.part.as_str() == "g/item/t")
        .collect();
    assert!(!crossings.is_empty());
}

fn shifted(scene: &LineScene, by: P) -> LineScene {
    let mut out = scene.clone();
    for face in &mut out.faces {
        for ring in &mut face.rings {
            for p in ring.iter_mut() {
                *p = [p[0] + by[0], p[1] + by[1], p[2] + by[2]];
            }
        }
    }
    out
}

fn moved_ask(ask: &LineAsk, by: [f64; 3]) -> LineAsk {
    let mut value = serde_json::to_value(ask).unwrap();
    let shift = |v: &mut Value| {
        for k in 0..3 {
            v[k] = json!(v[k].as_f64().unwrap() + by[k]);
        }
    };
    shift(&mut value["camera"]["position"]);
    if !value["cut"].is_null() {
        shift(&mut value["cut"]["point"]);
    }
    serde_json::from_value(value).unwrap()
}

/// The lines as plain numbers, each line's ends in order, the lines sorted, for comparing.
fn plain(
    lines: &Lines,
    map: impl Fn([f64; 2]) -> [f64; 2],
) -> Vec<(String, String, u32, [f64; 4])> {
    let mut out: Vec<_> = lines
        .lines
        .iter()
        .filter(|l| l.arc.is_none())
        .map(|l| {
            let (a, b) = (map(l.points[0]), map(l.points[1]));
            let key = |p: [f64; 2]| ((p[0] / 0.01).round() as i64, (p[1] / 0.01).round() as i64);
            let (a, b) = if key(a) <= key(b) { (a, b) } else { (b, a) };
            (
                l.part.as_str().to_string(),
                format!("{:?}", l.kind),
                l.qi,
                [a[0], a[1], b[0], b[1]],
            )
        })
        .collect();
    out.sort_by(|x, y| {
        (&x.0, &x.1, x.2).cmp(&(&y.0, &y.1, y.2)).then_with(|| {
            x.3.iter()
                .zip(&y.3)
                .map(|(p, q)| (p / 0.01).round().total_cmp(&(q / 0.01).round()))
                .find(|o| o.is_ne())
                .unwrap_or(std::cmp::Ordering::Equal)
        })
    });
    out
}

fn same(
    name: &str,
    x: &[(String, String, u32, [f64; 4])],
    y: &[(String, String, u32, [f64; 4])],
    within: f64,
) {
    assert_eq!(x.len(), y.len(), "{name}: line counts differ");
    for (p, q) in x.iter().zip(y) {
        assert_eq!((&p.0, &p.1, p.2), (&q.0, &q.1, q.2), "{name}");
        for (u, v) in p.3.iter().zip(&q.3) {
            assert!((u - v).abs() <= within, "{name}: {p:?} against {q:?}");
        }
    }
}

#[test]
fn the_house_moved_500_km_draws_the_same_lines_moved() {
    let house = house();
    let by = [500_000 * M, -300_000 * M, 0];
    let far = shifted(&house, by);
    for (name, ask) in views() {
        let here = draw(&house, &ask);
        let there = draw(&far, &moved_ask(&ask, by.map(|v| v as f64 / 1e6)));
        let frame = oracle::Frame::new(&ask);
        let offset = frame.paper_of([by[0] as f64, by[1] as f64, by[2] as f64]);
        same(
            name,
            &plain(&here, |p| [p[0] + offset[0], p[1] + offset[1]]),
            &plain(&there, |p| p),
            1e-6,
        );
    }
}

#[test]
fn the_house_mirrored_draws_the_mirrored_lines() {
    let house = house();
    let mut mirrored = house.clone();
    for face in &mut mirrored.faces {
        for ring in &mut face.rings {
            for p in ring.iter_mut() {
                p[0] = -p[0];
            }
            ring.reverse();
        }
    }
    for (name, ask) in views() {
        let mut value = serde_json::to_value(&ask).unwrap();
        for key in [
            &["camera", "position"][..],
            &["camera", "direction"],
            &["camera", "up"],
        ] {
            let v = &mut value[key[0]][key[1]];
            v[0] = json!(-v[0].as_f64().unwrap());
        }
        if !value["cut"].is_null() {
            for key in ["point", "toward"] {
                let v = &mut value["cut"][key];
                v[0] = json!(-v[0].as_f64().unwrap());
            }
        }
        let mirror_ask: LineAsk = serde_json::from_value(value).unwrap();
        let here = draw(&house, &ask);
        let there = draw(&mirrored, &mirror_ask);
        // Mirrored in x, the view's right turns to its left: x on paper changes sign.
        same(
            name,
            &plain(&here, |p| [-p[0], p[1]]),
            &plain(&there, |p| p),
            1e-6,
        );
    }
}

/// A turn this small moves no point of the house by a whole micrometre, so the scene, rounded, is
/// the same: this shows only that the lines depend on the scene's whole micrometres and on nothing
/// finer, such as the camera turning with the building by less than its 2^24 steps.
#[test]
fn the_house_turned_a_billionth_of_a_radian_draws_the_same_lines_turned() {
    let house = house();
    let angle: f64 = 1e-9;
    let (c, s) = (angle.cos(), angle.sin());
    let centre = [5.0 * M as f64, 4.0 * M as f64];
    let mut turned = house.clone();
    for face in &mut turned.faces {
        for ring in &mut face.rings {
            for p in ring.iter_mut() {
                let (x, y) = (p[0] as f64 - centre[0], p[1] as f64 - centre[1]);
                p[0] = (centre[0] + x * c - y * s).round() as i64;
                p[1] = (centre[1] + x * s + y * c).round() as i64;
            }
        }
    }
    // Looking down, the lines turn with the building, to well within a micrometre.
    for (name, ask) in views().into_iter().take(3) {
        let here = draw(&house, &ask);
        let there = draw(&turned, &ask);
        let turn = |p: [f64; 2]| {
            let (x, y) = (p[0] - 5_000.0, p[1] - 4_000.0);
            [5_000.0 + x * c - y * s, 4_000.0 + x * s + y * c]
        };
        same(name, &plain(&here, turn), &plain(&there, |p| p), 1e-3);
    }
}

#[test]
fn a_part_beyond_the_reach_of_exact_tests_is_refused_by_name() {
    let mut f = Faces(Vec::new());
    f.cuboid("site/item/a", "item", None, [0, 0, 0], [M, M, M]);
    f.cuboid(
        "site/item/b",
        "item",
        None,
        [200_000 * M, 0, 0],
        [200_001 * M, M, M],
    );
    let views = views();
    let error = Drawer.lines(&scene(f.0), &views[3].1).unwrap_err();
    assert_eq!(error.code, TOO_LARGE);
    assert_eq!(error.ids.len(), 1);
}

/// The ask with every kind of line shown, hidden ones too.
fn with_hidden(ask: &LineAsk) -> LineAsk {
    let mut value = serde_json::to_value(ask).unwrap();
    value["show"] = json!([
        "outline", "crease", "border", "material", "crossing", "cut", "glazing", "hidden"
    ]);
    serde_json::from_value(value).unwrap()
}

#[test]
fn turned_blocks_moved_500_km_draw_the_same_lines_moved() {
    let blocks = turned();
    let by = [500_000 * M, -300_000 * M, 0];
    let far = shifted(&blocks, by);
    for (name, ask) in views() {
        let ask = with_hidden(&ask);
        let here = draw(&blocks, &ask);
        let there = draw(&far, &moved_ask(&ask, by.map(|v| v as f64 / 1e6)));
        let frame = oracle::Frame::new(&ask);
        let offset = frame.paper_of([by[0] as f64, by[1] as f64, by[2] as f64]);
        same(
            name,
            &plain(&here, |p| [p[0] + offset[0], p[1] + offset[1]]),
            &plain(&there, |p| p),
            1e-6,
        );
    }
}

/// A slab ten by six metres with a hole two metres square, cut a metre in front of the hole: the
/// hole's sides lie behind the slab's cut, inside the slab, and are not seen.
#[test]
fn a_section_hides_what_lies_behind_the_cut_inside_the_part() {
    let mut f = Faces(Vec::new());
    let (z0, z1) = (-300_000, 0);
    let concrete = Some("concrete");
    let (hx0, hy0, hx1, hy1) = (4 * M, 2 * M, 6 * M, 4 * M);
    let slab = "g/slab/s";
    f.add(
        slab,
        "slab",
        concrete,
        vec![
            rect('z', z1, 0, 0, 10 * M, 6 * M),
            reversed(rect('z', z1, hx0, hy0, hx1, hy1)),
        ],
    );
    f.add(
        slab,
        "slab",
        concrete,
        vec![
            reversed(rect('z', z0, 0, 0, 10 * M, 6 * M)),
            rect('z', z0, hx0, hy0, hx1, hy1),
        ],
    );
    f.add(
        slab,
        "slab",
        concrete,
        vec![rect('y', 0, 0, z0, 10 * M, z1)],
    );
    f.add(
        slab,
        "slab",
        concrete,
        vec![reversed(rect('y', 6 * M, 0, z0, 10 * M, z1))],
    );
    f.add(
        slab,
        "slab",
        concrete,
        vec![reversed(rect('x', 0, 0, z0, 6 * M, z1))],
    );
    f.add(
        slab,
        "slab",
        concrete,
        vec![rect('x', 10 * M, 0, z0, 6 * M, z1)],
    );
    // The hole's sides face into the hole.
    f.add(
        slab,
        "slab",
        concrete,
        vec![rect('x', hx0, hy0, z0, hy1, z1)],
    );
    f.add(
        slab,
        "slab",
        concrete,
        vec![reversed(rect('x', hx1, hy0, z0, hy1, z1))],
    );
    f.add(
        slab,
        "slab",
        concrete,
        vec![reversed(rect('y', hy0, hx0, z0, hx1, z1))],
    );
    f.add(
        slab,
        "slab",
        concrete,
        vec![rect('y', hy1, hx0, z0, hx1, z1)],
    );
    let slab = scene(f.0);
    let section = ask(
        "section",
        camera([0.0, 1.0, 0.0], [5.0, -50.0, 0.0], UP),
        Some(([0.0, 1.0, 0.0], [0.0, 1.0, 0.0])),
        None,
    );
    checked("slab with a hole", &slab, &section);
    let lines = draw(&slab, &section);
    for x in [4_000.0, 6_000.0] {
        assert_eq!(kinds_near(&lines, [x, -150.0], 1.0), vec![], "at {x}");
    }
    // The cut's outline: its top and foot, and its two ends.
    let cut: Vec<_> = lines
        .lines
        .iter()
        .filter(|l| l.kind == LineShow::Cut)
        .collect();
    assert_eq!(cut.len(), 4, "{cut:#?}");
}

/// A beam through a wall: where it goes in, the line where the two cross.
#[test]
fn a_beam_through_a_wall_draws_where_it_goes_in() {
    let mut f = Faces(Vec::new());
    f.cuboid(
        "g/wall/a",
        "wall",
        Some("brick"),
        [0, 0, 0],
        [6 * M, 300_000, 3 * M],
    );
    f.cuboid(
        "g/beam/b",
        "beam",
        Some("steel"),
        [2_800_000, -M, 2 * M],
        [3_200_000, 1_300_000, 2_400_000],
    );
    let wall = scene(f.0);
    let views = views();
    for i in [3, 7, 9, 10] {
        checked(views[i].0, &wall, &views[i].1);
    }
    // Seen from the front and above, the top and the left of where it goes into the wall.
    let lines = draw(&wall, &views[9].1);
    let crossings = lines
        .lines
        .iter()
        .filter(|l| l.kind == LineShow::Crossing && l.qi == 0)
        .count();
    assert_eq!(crossings, 2, "{lines:#?}");
}

/// Two slabs of different parts that overlap in one plane: one surface on top, with no line
/// across it where either ends.
#[test]
fn slabs_overlapping_in_one_plane_draw_no_line_across_their_top() {
    let mut f = Faces(Vec::new());
    let concrete = Some("concrete");
    f.cuboid(
        "g/slab/a",
        "slab",
        concrete,
        [0, 0, -300_000],
        [6 * M, 4 * M, 0],
    );
    f.cuboid(
        "g/slab/b",
        "slab",
        concrete,
        [4 * M, 0, -300_000],
        [10 * M, 4 * M, 0],
    );
    let slabs = scene(f.0);
    let views = views();
    for i in [2, 3, 9] {
        checked(views[i].0, &slabs, &views[i].1);
    }
    let lines = draw(&slabs, &views[2].1);
    for x in [4_000.0, 6_000.0] {
        assert_eq!(kinds_near(&lines, [x, 2_000.0], 1.0), vec![], "at {x}");
    }
}

/// A face given twice is drawn as if given once.
#[test]
fn a_face_given_twice_is_drawn_once() {
    let mut f = Faces(Vec::new());
    f.add(
        "g/item/p",
        "item",
        Some("oak"),
        vec![rect('y', 0, 0, 0, 2 * M, 2 * M)],
    );
    let once = scene(f.0.clone());
    let twice = scene(f.0.iter().chain(&f.0).cloned().collect());
    for (name, ask) in views() {
        let lines = draw(&once, &ask);
        same(
            name,
            &plain(&lines, |p| p),
            &plain(&draw(&twice, &ask), |p| p),
            0.0,
        );
    }
    let south = &views()[3].1;
    checked("a panel given twice", &twice, south);
    assert_eq!(draw(&twice, south).lines.len(), 4);
}

/// A wall a micrometre thick, cut across: its cut is drawn three metres tall.
#[test]
fn a_wall_a_micrometre_thick_keeps_its_cut() {
    let mut f = Faces(Vec::new());
    f.cuboid(
        "g/wall/thin",
        "wall",
        Some("brick"),
        [0, 0, 0],
        [10 * M, 1, 3 * M],
    );
    let wall = scene(f.0);
    let section = &views()[7].1;
    let lines = draw(&wall, section);
    let tall = lines
        .lines
        .iter()
        .filter(|l| {
            let (a, b) = (l.points[0], l.points[1]);
            l.kind == LineShow::Cut && l.qi == 0 && (b[1] - a[1]).abs() > 2_999.999
        })
        .count();
    assert!(tall >= 1, "{lines:#?}");
}

/// Where the split-level house's walls of two levels overlap in its front, the front is one
/// surface: no line where either wall ends inside the other.
#[test]
fn walls_of_two_levels_overlapping_in_one_front_draw_no_line_there() {
    let path = std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("tests/fixtures/drawings/split-level-house.json");
    let house: LineScene = serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap();
    let views = fixture_views(&house);
    assert_eq!(views[1].0, "front");
    let lines = draw(&house, &views[1].1);
    for at in [[5_550.0, 2_000.0], [5_850.0, 2_000.0], [5_700.0, 1_400.0]] {
        assert!(
            !kinds_near(&lines, at, 1.0)
                .iter()
                .any(|(_, kind)| *kind == LineShow::Crossing),
            "at {at:?}: {:?}",
            kinds_near(&lines, at, 1.0)
        );
    }
}
