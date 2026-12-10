//! The scene's types, field for field as TypeScript writes them (`scene.ts`). Lengths are metres,
//! angles radians, colours linear Rec.709, brightness photometric: 1.0 in a picture is 1,000 cd/m².

use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// Two numbers: x and y of the plan, or u and v.
pub type Vec2 = [f32; 2];
/// Three numbers: x and y of the plan, z up from the ground floor's floor level.
pub type Vec3 = [f32; 3];
/// Three rows of four, row by row; the last column is the translation.
pub type Mat34 = [f32; 12];
/// A colour: linear light, Rec.709 primaries, D65 white.
pub type Rgb = [f32; 3];
/// `<floor>/<kind>/<plan id>[/<part>]`; `site` is the floor of the site's parts. Inside an
/// assembly, `@<assembly>/…`.
pub type IdPath = String;

/// A run of bytes in the binary block after the JSON: where it starts, how many elements it holds, and
/// what each element is.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct BufferRef {
    /// Bytes from the start of the block.
    pub offset: u64,
    /// Elements: a `f32x3` element is three numbers.
    pub count: u64,
    /// What one element is.
    pub kind: BufferKind,
}

/// What one element of a buffer is. Every number is little-endian.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum BufferKind {
    /// One 32-bit float.
    #[serde(rename = "f32")]
    F32,
    /// One 16-bit float.
    #[serde(rename = "f16")]
    F16,
    /// Two 32-bit floats.
    #[serde(rename = "f32x2")]
    F32x2,
    /// Three 32-bit floats.
    #[serde(rename = "f32x3")]
    F32x3,
    /// One 32-bit whole number.
    #[serde(rename = "u32")]
    U32,
    /// One 16-bit whole number.
    #[serde(rename = "u16")]
    U16,
    /// One byte.
    #[serde(rename = "u8")]
    U8,
}

impl BufferKind {
    /// Bytes of one number of the element: where a buffer of this kind may start.
    pub fn number_bytes(self) -> u64 {
        match self {
            BufferKind::F32 | BufferKind::F32x2 | BufferKind::F32x3 | BufferKind::U32 => 4,
            BufferKind::F16 | BufferKind::U16 => 2,
            BufferKind::U8 => 1,
        }
    }

    /// Numbers in one element.
    pub fn numbers(self) -> u64 {
        match self {
            BufferKind::F32x2 => 2,
            BufferKind::F32x3 => 3,
            _ => 1,
        }
    }

    /// Bytes of one element.
    pub fn element_bytes(self) -> u64 {
        self.number_bytes() * self.numbers()
    }
}

/// A stretch of a file handed over beside the scene, named by its SHA-256.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct FileRef {
    /// The file's SHA-256, 64 lowercase hexadecimal digits.
    pub sha256: String,
    /// Bytes from the start of the file.
    pub offset: u64,
    /// Elements.
    pub count: u64,
    /// What one element is.
    pub kind: BufferKind,
}

/// A recipe's settings by name.
pub type Params = BTreeMap<String, Param>;

/// One setting of a recipe.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum Param {
    /// Yes or no.
    Flag(bool),
    /// A number, kept at 64 bits.
    Number(f64),
    /// A word.
    Text(String),
    /// Several numbers, kept at 64 bits.
    Numbers(Vec<f64>),
}

/// Everything the engine needs to film.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Scene {
    /// Always `grid-scene`.
    pub contract: String,
    /// The contract's version: 1.
    pub version: u32,
    /// What the scene was made from.
    pub made_from: MadeFrom,
    /// The project, for seeds.
    pub project_id: String,
    /// The scene's seed: a whole number from 0 to 2^53 − 1.
    pub seed: u64,
    /// Plan metres at 64 bits, added to every position to give the plan's own coordinates.
    pub origin: [f64; 3],
    /// The floors.
    pub floors: Vec<SceneFloor>,
    /// The rooms.
    pub rooms: Vec<SceneRoom>,
    /// The holes light comes through.
    pub portals: Vec<Portal>,
    /// Triangles.
    pub meshes: Vec<Mesh>,
    /// Shapes made from recipes.
    pub generators: Vec<Generator>,
    /// Things placed together many times.
    pub assemblies: Vec<Assembly>,
    /// Placings of meshes, generators, assemblies and models.
    pub instances: Vec<Instance>,
    /// Materials, by index.
    pub materials: Vec<Material>,
    /// Textures, by index.
    pub textures: Vec<Texture>,
    /// Lamps.
    pub lights: Vec<Light>,
    /// Lamps switched together.
    pub circuits: Vec<Circuit>,
    /// Scans of real places.
    pub splats: Vec<Splats>,
    /// The sun and sky.
    pub sky: Sky,
    /// Mist, smoke and fog.
    pub volumes: Vec<Volume>,
    /// Cameras.
    pub cameras: Vec<Camera>,
    /// What shows in which picture.
    pub showings: Vec<Showing>,
}

/// The SHA-256 of each thing the scene was made from.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct MadeFrom {
    /// The plan's text.
    pub plan: String,
    /// The style file, if there is one.
    pub style: Option<String>,
    /// The recipe library's index.
    pub library: String,
    /// The list of the person's own models.
    pub models: String,
}

/// A floor.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SceneFloor {
    /// Its id path.
    pub id: IdPath,
    /// Its id in the plan.
    pub plan_id: String,
    /// Metres above the ground floor's floor level.
    pub level: f32,
    /// Metres.
    pub clear_height: f32,
}

/// A room.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SceneRoom {
    /// Its id path.
    pub id: IdPath,
    /// Its id in the plan.
    pub plan_id: String,
    /// Its use, one of Grid's words.
    pub r#use: String,
    /// The floor it is on.
    pub floor: IdPath,
    /// The outer ring, then any holes, in the plan's x and y.
    pub outline: Vec<Vec<Vec2>>,
    /// Metres up to its floor.
    pub base: f32,
    /// Metres up to its ceiling.
    pub top: f32,
    /// The circuits of its lamps, in order.
    pub circuits: Vec<String>,
}

/// What kind of hole a portal is.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum PortalKind {
    /// A window.
    Window,
    /// A door, glazed or open.
    Door,
    /// An opening.
    Opening,
    /// A rooflight.
    Rooflight,
    /// A void between floors.
    Void,
    /// A glazed wall.
    GlassWall,
}

/// A hole light can come through.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Portal {
    /// Its id path.
    pub id: IdPath,
    /// What it is.
    pub kind: PortalKind,
    /// The room on each side, or none for outside.
    pub sides: [Option<IdPath>; 2],
    /// A flat polygon whose corners turn anticlockwise when looked at from the first side.
    pub outline: Vec<Vec3>,
    /// 0 shut and opaque, 1 fully open; glass counts as open.
    pub open: f32,
    /// What it lets through.
    pub transmission: Rgb,
}

/// Triangles.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Mesh {
    /// Its id path.
    pub id: IdPath,
    /// Corners: `f32x3`.
    pub positions: BufferRef,
    /// One `f32x3` a corner, or none for a part with no curved face.
    pub normals: Option<BufferRef>,
    /// Metres along and up the face from its set-out point: one `f32x2` a corner.
    pub uv: BufferRef,
    /// Three corners a triangle: `u32` or `u16`.
    pub indices: BufferRef,
    /// One material index a triangle: `u32`, `u16` or `u8`.
    pub triangle_materials: BufferRef,
    /// Closed and facing out.
    pub closed: bool,
    /// Metres of edge rounding in shading; 0 is sharp.
    pub edge_radius: f32,
    /// Parts in one group round across their joins.
    pub bevel_group: Option<String>,
    /// Facts of the building at each corner: one `f32` a corner.
    pub attributes: BTreeMap<MeshAttribute, BufferRef>,
}

/// A fact of the building at each corner of a mesh, in the order of its name.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum MeshAttribute {
    /// 0 to 1: how far in a hollow.
    Cavity,
    /// Metres to the nearest outside edge.
    EdgeDistance,
    /// Metres above the ground.
    HeightAboveGround,
    /// 0 to 1: how much rain reaches it.
    RainExposure,
}

impl MeshAttribute {
    /// Its name in the JSON.
    pub fn name(self) -> &'static str {
        match self {
            MeshAttribute::Cavity => "cavity",
            MeshAttribute::EdgeDistance => "edgeDistance",
            MeshAttribute::HeightAboveGround => "heightAboveGround",
            MeshAttribute::RainExposure => "rainExposure",
        }
    }
}

/// A shape made from a recipe of the library.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Generator {
    /// Its id path.
    pub id: IdPath,
    /// The recipe's name.
    pub recipe: String,
    /// The recipe's version.
    pub recipe_version: u32,
    /// Which of the family's designs: a seed from 0 to 2^53 − 1.
    pub design: u64,
    /// The recipe's settings.
    pub params: Params,
    /// The recipe's slots, each to a material index.
    pub materials: BTreeMap<String, u32>,
    /// The largest face, in metres.
    pub face_size: f32,
}

/// Things placed together many times. Every id inside begins with the assembly's id and `/`.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Assembly {
    /// Its id path, beginning with `@`.
    pub id: IdPath,
    /// What it places.
    pub instances: Vec<Instance>,
    /// Its lamps.
    pub lights: Vec<Light>,
    /// Its rooms, in its own frame.
    pub rooms: Vec<SceneRoom>,
    /// Its portals, in its own frame.
    pub portals: Vec<Portal>,
}

/// What makes one copy of an assembly itself.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct CopyOf {
    /// Local id to this copy's own id.
    pub names: BTreeMap<IdPath, IdPath>,
    /// Local ids this copy does not have, in order.
    pub without: Vec<IdPath>,
    /// Recipe settings for this copy alone, by local id.
    pub params: BTreeMap<IdPath, Params>,
}

/// What an instance places.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum InstanceOf {
    /// A mesh of the scene.
    Mesh {
        /// Its id path.
        mesh: IdPath,
    },
    /// A generator of the scene.
    Generator {
        /// Its id path.
        generator: IdPath,
    },
    /// An assembly of the scene.
    Assembly {
        /// Its id path.
        assembly: IdPath,
    },
    /// A model file the person brought into the project.
    Model {
        /// Its path in the project.
        model: String,
        /// Its SHA-256.
        sha256: String,
    },
}

/// Whether a part comes from the plan or was added for the picture.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Source {
    /// A part of the plan.
    Plan,
    /// A part the set added; never measured.
    Set,
}

/// Lamps switched together.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Circuit {
    /// Its id.
    pub id: String,
    /// Its name.
    pub name: String,
    /// Its room, if it has one.
    pub room: Option<IdPath>,
    /// The light group it is kept in.
    pub group: String,
    /// 0 off to 1 full.
    pub level: f32,
}

/// A scan of a real place.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Splats {
    /// Its id path.
    pub id: IdPath,
    /// The scan file's SHA-256.
    pub sha256: String,
    /// Where it sits.
    pub transform: Mat34,
    /// Closed meshes whose inside is cleared of the scan, in order.
    pub clear: Vec<IdPath>,
}

/// What an instance is seen by.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Visible {
    /// The camera.
    pub camera: bool,
    /// Light and shadow.
    pub light: bool,
    /// Reflections.
    pub reflection: bool,
}

/// One placing.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Instance {
    /// Its id path.
    pub id: IdPath,
    /// What it places.
    pub of: InstanceOf,
    /// Where.
    pub transform: Mat34,
    /// For a placing of an assembly, and only for one.
    pub copy: Option<CopyOf>,
    /// The room it is in.
    pub room: Option<IdPath>,
    /// From the plan or the set.
    pub source: Source,
    /// The circuit that dims what glows on it.
    pub circuit: Option<String>,
    /// What sees it.
    pub visible: Visible,
    /// Material swaps for this copy alone: slot to material index.
    pub swap: BTreeMap<String, u32>,
    /// A shadow catcher for photographs.
    pub catcher: bool,
}

/// One setting of a pattern node.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum PatternParam {
    /// A number, kept at 64 bits.
    Number(f64),
    /// A word.
    Text(String),
    /// A colour.
    Colour(Rgb),
}

/// One node of a material's pattern graph.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct PatternNode {
    /// Its id within the graph.
    pub id: String,
    /// What it makes.
    pub kind: String,
    /// Its settings.
    pub params: BTreeMap<String, PatternParam>,
    /// Its inputs, each a port written `node.port`.
    pub inputs: BTreeMap<String, String>,
}

/// One graph for each material, worked out once at each hit.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct PatternGraph {
    /// The nodes, in order of id.
    pub nodes: Vec<PatternNode>,
    /// Named outputs, each a port written `node.port`.
    pub outputs: BTreeMap<String, String>,
}

/// Where a colour comes from.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum ColourInput {
    /// One colour.
    Rgb {
        /// The colour.
        rgb: Rgb,
    },
    /// A texture, tinted.
    Texture {
        /// The texture's index.
        texture: u32,
        /// The tint.
        tint: Rgb,
    },
    /// A named output of the material's graph, tinted.
    Graph {
        /// The output's name.
        graph: String,
        /// The tint.
        tint: Rgb,
    },
}

/// Where a value comes from.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum ValueInput {
    /// One value.
    Value {
        /// The value.
        value: f32,
    },
    /// A texture, from `low` at 0 to `high` at 1.
    Texture {
        /// The texture's index.
        texture: u32,
        /// At 0.
        low: f32,
        /// At 1.
        high: f32,
    },
    /// A named output of the material's graph, from `low` at 0 to `high` at 1.
    Graph {
        /// The output's name.
        graph: String,
        /// At 0.
        low: f32,
        /// At 1.
        high: f32,
    },
}

/// What a material layer adds.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum LayerKind {
    /// Wear.
    Wear,
    /// Dirt.
    Dirt,
    /// Wet.
    Wet,
}

/// Wear, dirt or wet over a material, where its mask says.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct MaterialLayer {
    /// What it adds.
    pub kind: LayerKind,
    /// How much.
    pub amount: f32,
    /// Where.
    pub mask: ValueInput,
    /// Its colour, or the base's.
    pub base: Option<ColourInput>,
    /// Its roughness, or the base's.
    pub roughness: Option<ValueInput>,
}

/// A film on a surface.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct ThinFilm {
    /// Nanometres.
    pub thickness: f32,
    /// Its index of refraction.
    pub ior: f32,
}

/// How a texture is laid on a face.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum LayoutKind {
    /// Along the world's axes.
    Box,
    /// By the mesh's metres.
    Uv,
    /// From the face's set-out point.
    SetOut,
}

/// How a texture is laid.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Layout {
    /// How.
    pub kind: LayoutKind,
    /// Radians.
    pub turn: f32,
    /// How much each piece differs.
    pub vary: f32,
}

/// Shaded relief.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Relief {
    /// 0 to 1 across the relief.
    pub height: ValueInput,
    /// Metres.
    pub depth: f32,
}

/// A surface that glows.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Glow {
    /// Its colour.
    pub colour: ColourInput,
    /// cd/m² where the colour is white.
    pub cd: f32,
}

/// Where a texture's pixels are.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum TextureData {
    /// In the binary block.
    Pixels {
        /// The stretch: `width × height × channels` numbers.
        pixels: BufferRef,
    },
    /// A PNG, JPEG or WebP handed over beside the scene, by the texture's SHA-256.
    File {
        /// The file's name.
        file: String,
    },
}

/// A material, with the surface's fields named as the OpenPBR specification names them.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Material {
    /// Its id.
    pub id: String,
    /// The finish's own words from the plan.
    pub finish: Option<String>,
    /// Its patterns, or none for plain values.
    pub graph: Option<PatternGraph>,
    /// Mixed with each part's id, so each brick and board differs.
    pub seed: u64,
    /// Metres for one unit of the graph.
    pub scale: f32,
    /// Wear, dirt and wet, in order.
    pub layers: Vec<MaterialLayer>,
    /// Its colour.
    pub base: ColourInput,
    /// Its roughness.
    pub roughness: ValueInput,
    /// 0 to 1.
    pub metal: f32,
    /// 0 even, 1 brushed.
    pub anisotropy: f32,
    /// Radians from u, when the graph gives no direction.
    pub grain: f32,
    /// Index of refraction.
    pub ior: f32,
    /// Clear coat.
    pub coat: f32,
    /// The coat's roughness.
    pub coat_roughness: f32,
    /// How much the coat darkens what is under it.
    pub coat_darkening: f32,
    /// Velvet, felt, dust.
    pub fuzz: f32,
    /// The fuzz's colour.
    pub fuzz_colour: Rgb,
    /// The fuzz's roughness.
    pub fuzz_roughness: f32,
    /// A film on the surface.
    pub thin_film: Option<ThinFilm>,
    /// 0 opaque, 1 clear.
    pub transmission: f32,
    /// A sheet rather than a solid.
    pub thin: bool,
    /// How many sheets of glass a thin pane has, from 1 to 3.
    pub panes: u8,
    /// The whole pane's light transmittance at normal incidence, as its maker states it.
    pub visible_transmittance: Option<f32>,
    /// The whole pane's light reflectance at normal incidence, as its maker states it.
    pub visible_reflectance: Option<f32>,
    /// A coated pane.
    pub coated: bool,
    /// How much light passes through and scatters.
    pub translucent: f32,
    /// What solid glass or water takes from the light over each metre it travels.
    pub absorption: Rgb,
    /// 1 opaque.
    pub opacity: ValueInput,
    /// A texture index.
    pub normal_map: Option<u32>,
    /// Shaded relief.
    pub relief: Option<Relief>,
    /// What glows.
    pub glow: Option<Glow>,
    /// How its textures are laid.
    pub layout: Layout,
}

/// How a texture's numbers are to be read.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ColourSpace {
    /// sRGB.
    Srgb,
    /// Linear.
    Linear,
}

/// A texture.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Texture {
    /// Its name.
    pub name: String,
    /// The SHA-256 of its pixels or its file.
    pub sha256: String,
    /// Where its pixels are.
    pub data: TextureData,
    /// Pixels across.
    pub width: u32,
    /// Pixels up.
    pub height: u32,
    /// 1, 3 or 4.
    pub channels: u8,
    /// How its numbers are read.
    pub space: ColourSpace,
    /// Metres one repeat covers, across and up.
    pub metres: Vec2,
}

/// A lamp.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Light {
    /// Its id path.
    pub id: IdPath,
    /// The circuit that switches it.
    pub circuit: String,
    /// Lumens.
    pub lumens: f32,
    /// Its colour.
    pub colour: Rgb,
    /// Its shape, by `kind`.
    #[serde(flatten)]
    pub shape: LightShape,
}

/// A lamp's shape.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum LightShape {
    /// A glowing ball.
    Sphere {
        /// Its middle.
        at: Vec3,
        /// Metres.
        radius: f32,
    },
    /// A spot.
    Spot {
        /// Its middle.
        at: Vec3,
        /// Where it points: a unit vector.
        toward: Vec3,
        /// Metres.
        radius: f32,
        /// Radians across its beam.
        angle: f32,
        /// How soft its edge is.
        soft: f32,
    },
    /// A glowing rectangle.
    Panel {
        /// Where it sits.
        transform: Mat34,
        /// Metres.
        width: f32,
        /// Metres.
        depth: f32,
        /// How widely it spreads.
        spread: f32,
    },
    /// A lamp with a measured pattern.
    Pattern {
        /// Its middle.
        at: Vec3,
        /// How it is turned.
        transform: Mat34,
        /// Metres.
        radius: f32,
        /// Candela: `vertical × horizontal` `f32` numbers.
        candela: BufferRef,
        /// Vertical angles.
        vertical: u32,
        /// Horizontal angles.
        horizontal: u32,
    },
}

/// What a sky is.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SkyKind {
    /// Worked out from `model`.
    Computed,
    /// A picture.
    Picture,
    /// One colour.
    Plain,
}

/// The shape and colour of a computed sky, never its brightness.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "kebab-case")]
pub enum SkyModel {
    /// The usual clear sky, twilight included.
    MultipleScattering,
    /// A cross-check.
    HosekWilkie,
    /// One of the 15 CIE general skies, by its type.
    Cie {
        /// 1 to 15.
        r#type: u8,
    },
    /// Perez's sky, by clearness and brightness.
    Perez {
        /// Clearness.
        epsilon: f32,
        /// Brightness.
        delta: f32,
    },
}

/// The moon.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Moon {
    /// Toward it: a unit vector.
    pub toward: Vec3,
    /// Lux.
    pub lux: f32,
    /// 0 new, 1 full.
    pub phase: f32,
}

/// The sun and sky.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Sky {
    /// What it is.
    pub kind: SkyKind,
    /// Its shape and colour.
    pub model: SkyModel,
    /// Toward the sun: a unit vector.
    pub sun_toward: Vec3,
    /// Direct normal illuminance, lux.
    pub sun_lux: f32,
    /// The sun's colour.
    pub sun_colour: Rgb,
    /// Radians across.
    pub sun_size: f32,
    /// Diffuse horizontal illuminance, lux, the sun left out.
    pub sky_lux: f32,
    /// Haze.
    pub haze: f32,
    /// A texture index.
    pub picture: Option<u32>,
    /// The ground's reflectance.
    pub ground: Rgb,
    /// Stars.
    pub stars: bool,
    /// 0 clear to 1 covered.
    pub cloud_cover: f32,
    /// The moon, when it is up.
    pub moon: Option<Moon>,
}

/// Where a volume is.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum VolumeShape {
    /// A box from one corner to the other.
    Box {
        /// The two corners.
        r#box: [Vec3; 2],
    },
    /// Inside a closed mesh.
    Mesh {
        /// The mesh's id path.
        mesh: IdPath,
    },
    /// Everywhere, thinning with height.
    Height {
        /// Metres.
        height: f32,
        /// How fast it thins.
        falloff: f32,
    },
}

/// A simulated grid: one value a cell, x fastest.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct VolumeGrid {
    /// Cells across, deep and high.
    pub cells: [f32; 3],
    /// The two corners.
    pub r#box: [Vec3; 2],
    /// Density, 1/m.
    pub density: FileRef,
    /// Kelvin.
    pub temperature: Option<FileRef>,
}

/// Mist, smoke and fog.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Volume {
    /// Its id path.
    pub id: IdPath,
    /// Where it is.
    pub shape: VolumeShape,
    /// 1/m.
    pub density: f32,
    /// Its colour.
    pub albedo: Rgb,
    /// How much light goes on forward.
    pub forward: f32,
    /// A simulated grid, or none for even mist.
    pub grid: Option<VolumeGrid>,
}

/// What a camera is.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CameraKind {
    /// Perspective.
    Perspective,
    /// Parallel.
    Parallel,
    /// All the way round.
    Around,
}

/// How a camera bends its view.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum Projection {
    /// Straight lines straight.
    Perspective,
    /// Uprights and the middle straight in very wide views.
    Pannini {
        /// 0 none to 1.
        d: f32,
    },
}

/// A camera.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Camera {
    /// Its id.
    pub id: String,
    /// What it is.
    pub kind: CameraKind,
    /// Where it is.
    pub position: Vec3,
    /// Where it looks: a unit vector.
    pub direction: Vec3,
    /// Up: a unit vector.
    pub up: Vec3,
    /// Millimetres, the picture's long side spanning 36.
    pub focal_length: f32,
    /// Lens shift, as a share of the picture's height.
    pub shift: Vec2,
    /// How it bends the view.
    pub projection: Projection,
    /// How upright vertical lines are kept: at 1 they stay upright, at 0 they converge as they would.
    pub verticals: f32,
    /// For a parallel camera, how many metres wide the picture is.
    pub span: f32,
    /// Metres.
    pub focus: f32,
    /// f-number; 0 is sharp everywhere.
    pub aperture: f32,
    /// Metres.
    pub near: f32,
    /// Pixels across.
    pub width: u32,
    /// Pixels up.
    pub height: u32,
    /// Exposure value at ISO 100, or none for Grid to choose.
    pub exposure: Option<f32>,
    /// The showing it uses.
    pub showing: Option<String>,
    /// The floor it cuts at.
    pub cut_floor: Option<String>,
}

/// What shows in which picture.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Showing {
    /// Its id.
    pub id: String,
    /// Parts hidden, in order.
    pub hide: Vec<IdPath>,
    /// The only parts shown, in order, or none for all.
    pub only: Option<Vec<IdPath>>,
}
