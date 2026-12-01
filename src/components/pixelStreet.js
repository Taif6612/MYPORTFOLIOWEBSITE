/* The street under the pixel room: what the camera finds when the hero pulls back
   and then drops to ground level. Roads and pavements, lamps and trees, people
   walking, traffic (a bus, CNGs, cars), and two cars parked in front of the building:
   a 2005 Jeep Liberty and a 1999 Honda CR-V (click either for a close-up).

   Built with the same rules as the room (pixelRoom.js): no DOM, everything static is
   merged into a few vertex-coloured meshes, crowds are instanced, and nothing here is
   drawn or updated until the camera has left the room (root.visible). */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { spriteLayer, streetSheet, personCell } from "./pixelSprites.js";

export const STREET_LABELS = { crv: "1999 Honda CR-V", jeep: "2005 Jeep Liberty", bus: "City bus", cng: "CNG", rickshaw: "Rickshaw", bmw: "BMW 320d (F30)" };

const TYRE = "#15161b", HUB = "#b4b8c2", GLASS = "#1f2c3a", DARK = "#26272d", CHROME = "#c9ccd3", LAMP = "#f6efd8", TAIL = "#c8261f";
const WARM = "#ffd98a", HEAD = "#fff3c4", RED = "#ff4a3a"; // glow colours (night only)
const SKINS = ["#9b6b4b", "#7d5238", "#b98863"]; // the drivers of the CNGs and rickshaws
const WALK = "#8d919c", ASPHALT = "#3b3e48", MARK = "#dcd9cc", POST = "#2b2e3d";

// A kit collects coloured boxes, cylinders and any other geometry, then merges them into one vertex-coloured mesh.
const _kc = new THREE.Color();
export const kitFor = (root) => () => {
  const geos = [];
  const add = (g, c, x = 0, y = 0, z = 0) => {
    if (g.index) { const u = g.toNonIndexed(); g.dispose(); g = u; } // extruded profiles come unindexed; everything in a kit must match
    g.translate(x, y, z); _kc.set(c);
    const n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = _kc.r; a[i * 3 + 1] = _kc.g; a[i * 3 + 2] = _kc.b; }
    g.setAttribute("color", new THREE.BufferAttribute(a, 3)); geos.push(g);
  };
  return {
    geo: add,
    box: (w, h, d, c, x, y, z) => add(new THREE.BoxGeometry(w, h, d), c, x, y, z),
    cyl: (r, h, c, x, y, z, axis = "y", seg = 10) => { const g = new THREE.CylinderGeometry(r, r, h, seg); if (axis === "z") g.rotateX(Math.PI / 2); else if (axis === "x") g.rotateZ(Math.PI / 2); add(g, c, x, y, z); },
    // an empty kit (a vehicle with no night lights) still makes a mesh, just with nothing in it
    mesh: (mat, parent = root) => { const m = new THREE.Mesh(geos.length ? mergeGeometries(geos) : new THREE.BufferGeometry(), mat); m.castShadow = m.receiveShadow = false; parent.add(m); return m; },
  };
};

/* G = ground height; front / right = the building's street-facing walls (z and x). light: the lamp over the two cars,
   made by the room up front (a light added later would recompile its shaders). pause yields between sections. */
export async function buildStreet({ scene, grad, G, front, right, light, pause = async () => {} }) {
  const lit = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: grad });
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const hazeMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.2, depthWrite: false });
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const _c = new THREE.Color();

  const kit = kitFor(root);
  const nightOnly = []; // glow meshes, switched with the street lights

  /* ---------- layout (x along the building front, z toward the camera) ---------- */
  const BAY0 = front + 3.05, BAY1 = BAY0 + 7.6, LANE_A = BAY1 + 2.5, LANE_B = BAY1 + 7.5, NB0 = BAY1 + 10, NB1 = NB0 + 7.6; // pavement | bays | two lanes | bays | pavement
  const XL = -128, XR = 46, SX0 = right + 3.05, SX1 = SX0 + 9, SZ0 = -43.4; // main road extent (both ends off-screen, so traffic never vanishes in view); the side road runs on to the water
  const BAYS = [-25.15, -21.25, -17.35, -13.45, -9.55, -5.65, -1.75]; // bay centres, 3.9 apart
  const S = kit(), SG = kit(), P = kit(); // static lit, static glow, light pools on the ground
  const pool = (rad, x, y, z, seg = 14) => { P.cyl(rad * 1.22, 0.02, "#c89a60", x, y - 0.01, z, "y", seg + 4); P.cyl(rad, 0.02, "#ffcf87", x, y, z, "y", seg); P.cyl(rad * 0.5, 0.02, "#ffe2b0", x, y + 0.01, z, "y", 10); }; // stepped falloff: the haze stacks toward the lamp

  // roads and pavements
  S.box(XR - XL, 0.1, NB1 - BAY0, ASPHALT, (XL + XR) / 2, G + 0.05, (BAY0 + NB1) / 2);
  S.box(SX1 - SX0, 0.1, BAY0 - SZ0, ASPHALT, (SX0 + SX1) / 2, G + 0.05, (BAY0 + SZ0) / 2);
  S.box(SX0 - XL, 0.3, 3.05, WALK, (XL + SX0) / 2, G + 0.15, front + 1.525);
  S.box(XR - SX1, 0.3, 3.05, WALK, (XR + SX1) / 2, G + 0.15, front + 1.525);
  S.box(3.05, 0.3, front - SZ0, WALK, right + 1.525, G + 0.15, (front + SZ0) / 2);
  S.box(3, 0.3, front - SZ0, WALK, SX1 + 1.5, G + 0.15, (front + SZ0) / 2);
  S.box(XR - XL, 0.3, 3, WALK, (XL + XR) / 2, G + 0.15, NB1 + 1.5);
  // markings: lane dashes, bay lines, a zebra crossing at the corner, the side road's centre line
  for (let x = XL + 3; x < XR; x += 4) S.box(1.8, 0.02, 0.2, MARK, x, G + 0.11, BAY1 + 5);
  for (let i = 0; i <= BAYS.length; i++) for (const z of [BAY0 + 3.8, NB0 + 3.8]) S.box(0.16, 0.02, 7.2, MARK, BAYS[0] - 1.95 + i * 3.9, G + 0.11, z);
  for (let z = BAY0 + 0.9; z < NB1 - 0.4; z += 1.4) S.box(4, 0.02, 0.6, MARK, SX0 + 2.6, G + 0.11, z);
  for (let z = SZ0 + 2; z < BAY0 - 2; z += 4) S.box(0.2, 0.02, 1.8, MARK, (SX0 + SX1) / 2, G + 0.11, z);
  S.box(SX1 - SX0 - 0.6, 0.02, 0.3, MARK, (SX0 + SX1) / 2, G + 0.11, BAY0 - 0.6);

  // kerbs (a darker stone edge where the pavement meets the road), drains along them, a few manholes, slab joints, worn patches
  const KERB = "#6e727e", GRATE = "#25272e";
  S.box(SX0 - XL, 0.32, 0.25, KERB, (XL + SX0) / 2, G + 0.16, BAY0 - 0.125); S.box(XR - SX1, 0.32, 0.25, KERB, (XR + SX1) / 2, G + 0.16, BAY0 - 0.125);
  S.box(XR - XL, 0.32, 0.25, KERB, (XL + XR) / 2, G + 0.16, NB1 + 0.125);
  S.box(0.25, 0.32, BAY0 - SZ0, KERB, SX0 - 0.125, G + 0.16, (BAY0 + SZ0) / 2); S.box(0.25, 0.32, BAY0 - SZ0, KERB, SX1 + 0.125, G + 0.16, (BAY0 + SZ0) / 2);
  for (const x of [-104, -78, -52, -28.5, -3.7, 20]) { S.box(0.9, 0.02, 0.4, GRATE, x, G + 0.11, BAY0 + 0.3); S.box(0.9, 0.02, 0.4, GRATE, x + 9, G + 0.11, NB1 - 0.3); }
  for (const [x, z] of [[-90, LANE_A], [-44, LANE_B], [-8, LANE_A + 0.6], [30, LANE_B]]) S.cyl(0.6, 0.02, "#2e3039", x, G + 0.105, z, "y", 8);
  for (let x = XL + 2; x < XR; x += 3) { S.box(0.06, 0.02, 2.8, "#7f838d", x, G + 0.31, front + 1.5); S.box(0.06, 0.02, 2.8, "#7f838d", x, G + 0.31, NB1 + 1.5); }
  for (const [x, z, w, d] of [[-70, LANE_A + 0.5, 5, 1.2], [8, LANE_A - 0.3, 6, 1.0], [-110, LANE_B + 0.3, 4, 1.1]]) S.box(w, 0.005, d, "#393c46", x, G + 0.1025, z);

  // street lamps (the head glows and throws a pool at night)
  const lamp = (x, z, dz) => {
    S.box(0.2, 6.6, 0.2, POST, x, G + 3.6, z); S.box(0.16, 0.16, 1.9, POST, x, G + 6.85, z + 0.85 * dz); S.box(0.5, 0.18, 0.8, "#3a3d4c", x, G + 6.82, z + 1.7 * dz);
    SG.box(0.4, 0.1, 0.62, WARM, x, G + 6.7, z + 1.7 * dz); pool(4.4, x, G + 0.34, z + 2.1 * dz);
  };
  for (const x of [-114, -98, -82, -66, -50, -36.6, -23.2, -11.5, 0.2]) lamp(x, BAY0 - 0.45, 1);
  for (const x of [-120, -104, -88, -73, -58, -34, BAYS[2] - 2.6, BAYS[6] + 4.2, 26]) lamp(x, NB1 + 0.45, -1); // from this camera a post hides what is up and to its left, so these two stand clear of the Jeep and the CR-V
  for (const z of [-30, -14]) { S.box(0.2, 6.6, 0.2, POST, SX0 - 0.45, G + 3.6, z); S.box(1.9, 0.16, 0.16, POST, SX0 + 0.4, G + 6.85, z); SG.box(0.62, 0.1, 0.4, WARM, SX0 + 1.25, G + 6.7, z); pool(4.2, SX0 + 1.7, G + 0.14, z); }

  // trees
  const tree = (x, z, k = 1) => { S.box(0.36, 2.6 * k, 0.36, "#5a3d2a", x, G + 0.3 + 1.3 * k, z); S.box(2.6, 2.2, 2.6, "#2f6b3a", x, G + 0.3 + 2.6 * k + 1.0, z); S.box(1.7, 1.1, 1.7, "#3f8448", x + 0.25, G + 0.3 + 2.6 * k + 2.5, z - 0.2); };
  for (const x of [-29.6, -17.3, -5.7]) tree(x, front + 0.9);
  for (const z of [-33, -22, -6]) tree(right + 1.5, z, 0.9);
  for (const x of [-62, -46, 12, 34]) tree(x, NB1 + 2.1, 1.1);
  // a small park beside the building
  S.box(34, 0.24, 9, "#3c6b3b", -47, G + 0.12, 0);
  for (const [x, z] of [[-34, -2], [-40, 2.2], [-47, -1.6], [-54, 1.8], [-60, -2.4]]) tree(x, z, 1.2);
  S.box(2.6, 0.14, 0.7, "#6f4630", -43.5, G + 0.75, 3.0); S.box(0.14, 0.5, 0.6, POST, -44.5, G + 0.5, 3.0); S.box(0.14, 0.5, 0.6, POST, -42.5, G + 0.5, 3.0); // bench

  // a strip of park across the road (low things only: this is the edge nearest the camera)
  S.box(XR - XL, 0.24, 9, "#3c6b3b", (XL + XR) / 2, G + 0.12, NB1 + 7.5); S.box(XR - XL, 0.9, 0.5, "#2f5a33", (XL + XR) / 2, G + 0.6, NB1 + 3.3);
  for (let x = XL + 5; x < XR; x += 13) { // a flower bed in a timber edge, and a shrub in a terracotta pot
    const z1 = NB1 + 6 + (x % 3) * 0.5, z2 = NB1 + 8.5 - (x % 2), fc = ["#d9a441", "#e07a8a", "#f1e9d2"][Math.abs(x) % 3];
    S.box(2.2, 0.3, 1.1, "#7a5a3c", x, G + 0.3, z1); S.box(2.0, 0.32, 0.9, "#4a3526", x, G + 0.31, z1); S.box(1.8, 0.2, 0.7, "#3f8448", x, G + 0.5, z1);
    for (const dx of [-0.6, 0, 0.6]) S.box(0.3, 0.2, 0.3, fc, x + dx, G + 0.65, z1 + (dx ? 0.12 : -0.12));
    S.cyl(0.38, 0.5, "#b5603f", x + 4.5, G + 0.45, z2, "y", 8); S.box(0.9, 0.6, 0.9, "#2f6b3a", x + 4.5, G + 0.95, z2); S.box(0.24, 0.2, 0.24, "#c0644f", x + 4.7, G + 1.3, z2 - 0.1); }

  // ...and it's a proper park: a path, trees, benches, a pond and a playground (nothing tall near the two cars)
  S.box(XR - XL, 0.02, 0.8, "#c9b48a", (XL + XR) / 2, G + 0.25, NB1 + 6.4);
  for (const x of [-123, -115, -107, -99, -91, -83, -76, -69, -63, -56, -48.5, -41, -33, 9, 17, 26, 35, 43]) tree(x, NB1 + 9.6, 0.75);
  for (const x of [-110, -86, -71, -59, -44, -30, 13, 30]) { S.box(1.5, 0.16, 0.5, "#7a5a3c", x, G + 0.66, NB1 + 5.4); for (const s2 of [-1, 1]) S.box(0.14, 0.42, 0.5, POST, x + s2 * 0.62, G + 0.45, NB1 + 5.4); }
  S.box(5.2, 0.06, 2.6, "#5aa0d0", -51.5, G + 0.27, NB1 + 8.2);
  { const X = -37, Z = NB1 + 8.2; for (const dx of [-1.1, 1.1]) S.box(0.12, 1.9, 0.12, "#c8463c", X + dx, G + 1.2, Z); S.box(2.4, 0.12, 0.12, "#c8463c", X, G + 2.15, Z); for (const dx of [-0.45, 0.45]) S.box(0.36, 0.06, 0.24, "#2f6fb0", X + dx, G + 0.85, Z); // swings
    S.box(0.12, 1.5, 0.12, "#e0c040", X + 2.4, G + 1.0, Z - 0.4); S.box(0.12, 1.5, 0.12, "#e0c040", X + 2.4, G + 1.0, Z + 0.4); S.geo(new THREE.BoxGeometry(2.2, 0.08, 0.7).rotateZ(-0.6), "#3f9a5a", X + 3.3, G + 1.1, Z); } // slide

  // a tea stall on the pavement, and a bus-stop sign
  S.box(2.6, 2.2, 1.5, "#7a4f33", -31, G + 1.4, front + 0.9); S.box(3.0, 0.14, 2.3, "#e2a13a", -31, G + 2.8, front + 1.3); S.box(2.6, 0.12, 0.5, "#caa47b", -31, G + 1.5, front + 1.75);
  S.box(0.4, 0.5, 0.4, "#3e6e8e", -32.6, G + 0.55, front + 2.5); S.box(0.4, 0.5, 0.4, "#c0644f", -29.5, G + 0.55, front + 2.6);
  SG.box(0.22, 0.22, 0.22, WARM, -31, G + 2.55, front + 1.6); P.cyl(2.6, 0.02, "#ffcf87", -31, G + 0.34, front + 2.1, "y", 12);
  S.box(0.12, 3.6, 0.12, POST, -38.4, G + 2.1, BAY0 - 0.5); S.box(0.1, 0.9, 0.9, "#2b6cb0", -38.4, G + 3.6, BAY0 - 0.5);
  // where the side road meets the water: a wooden jetty and a sampan tied up at its end
  { const X = (SX0 + SX1) / 2; S.box(2.2, 0.14, 5.4, "#8a6a48", X, G + 0.32, SZ0 - 2.4); for (const dx of [-1, 1]) for (const dz of [-0.6, -2.4, -4.4]) S.box(0.16, 0.6, 0.16, "#5a4430", X + dx, G + 0.1, SZ0 + dz);
    S.box(3.0, 0.4, 1.0, "#6a4a2e", X + 2.4, G + 0.15, SZ0 - 4.6); S.box(1.2, 0.45, 0.85, "#c9a56a", X + 2.2, G + 0.55, SZ0 - 4.6); }

  await pause(); // short tasks: the room keeps animating while this builds
  /* ---------- vehicles: each is drawn facing +x, wheels on y = 0 ---------- */
  const wheels = (b, xs, zh, r, w = 0.44) => { for (const x of xs) for (const s of [-1, 1]) { b.cyl(r, w, TYRE, x, r, s * zh, "z", 10); b.cyl(r * 0.5, w + 0.06, HUB, x, r, s * zh, "z", 8); } };

  /* The two cars the owner drives, modelled in metres from photos and scaled up 1.5x by park():
     side profiles extruded across the width (so hood, windscreen and arches have their real lines),
     then lamps, grille, cladding and trim laid on as thin boxes. */
  const M = 1.5; // metres → street units
  const profile = (pts, w) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: w, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -w / 2);
  // lower body outline: `top` runs front-bottom → over the top → rear-bottom; the sill (height yb) gets an arch of radius R over each axle
  const shell = (top, yb, axles, R) => {
    const pts = [...top];
    for (const ax of [...axles].sort((a, b) => a - b)) for (let i = 0; i <= 8; i++) { const a = Math.PI - (i / 8) * Math.PI; pts.push([ax + R * Math.cos(a), yb + R * Math.sin(a)]); }
    return pts;
  };
  const rbox = (b, len, h, d, ang, c, x, y, z) => b.geo(new THREE.BoxGeometry(len, h, d).rotateZ(ang), c, x, y, z);
  // tyre + rim + the dark gaps between spokes (or steel-wheel vents) + hub, both sides
  const rim = (b, x, r, z, w, rr, n, rimC, gapC, gap = [0.065, 0.11]) => {
    for (const s of [-1, 1]) {
      b.cyl(r, w, TYRE, x, r, s * z, "z", 14); b.cyl(rr, w + 0.014, rimC, x, r, s * z, "z", 12);
      for (let i = 0; i < n; i++) b.geo(new THREE.BoxGeometry(gap[0], gap[1], 0.012).translate(0, rr * 0.56, 0).rotateZ(((i + 0.5) / n) * Math.PI * 2), gapC, x, r, s * (z + w / 2 + 0.01));
      b.cyl(0.05, w + 0.03, "#8d939b", x, r, s * z, "z", 8);
    }
  };

  // a Dhaka plate: two lines of dark script on white (city and class above, the number below); x is the plate's face
  const plateText = (b, x, y, w) => { for (const [dy, n] of [[0.022, 4], [-0.022, 6]]) for (let i = 0; i < n; i++) b.box(0.006, 0.016, w / 12, "#2d3546", x, y + dy, (i - (n - 1) / 2) * (w / 7.5)); };
  // glass reads as glass: light bands across the windscreen (len along its slope, at slope angle ang) and a streak per side window
  const glint = (b, x, y, ang, z0, w, len) => rbox(b, len, 0.008, w, ang, "#4a6480", x, y, z0);
  const streak = (b, xs, y, zs) => { for (const x of xs) for (const s of [-1, 1]) rbox(b, 0.3, 0.035, 0.01, 0.95, "#3d556e", x, y, s * zs); };
  // 2005 Jeep Liberty (KJ), Stone White, Sport trim: upright and square, round headlamps either side of the
  // seven-slot grille, grey bumpers and squared-off grey fender flares, black roof rails, spare wheel on the tailgate.
  const jeep = (b, g) => {
    const W = "#eceee9", GR = "#6b6e72", BLK = "#17181b", AX = [1.415, -1.235], R = 0.43, YB = 0.42;
    b.geo(profile(shell([[2.215, YB], [2.215, 1.0], [2.19, 1.065], [2.1, 1.1], [0.88, 1.15], [-2.17, 1.18], [-2.215, 1.15], [-2.215, YB]], YB, AX, R), 1.78), W);
    b.geo(profile([[0.9, 1.14], [0.26, 1.72], [-2.1, 1.74], [-2.18, 1.7], [-2.2, 1.17]], 1.58), GLASS);
    b.box(2.43, 0.065, 1.62, W, -0.915, 1.742, 0); // roof
    for (const ax of AX) b.box(2 * R - 0.04, R, 1.6, "#0d0e10", ax, YB + R / 2, 0); // wheel wells
    for (const s of [-1, 1]) {
      const zs = s * 0.8;
      rbox(b, 0.86, 0.085, 0.03, Math.atan2(0.58, -0.64), W, 0.58, 1.43, zs); // A pillar
      b.box(0.11, 0.56, 0.03, BLK, -0.1, 1.44, zs); b.box(0.08, 0.56, 0.03, BLK, -1.1, 1.45, zs); b.box(0.34, 0.56, 0.03, W, -2.0, 1.45, zs); // B, C, D pillars
      b.box(3.08, 0.035, 0.03, BLK, -0.65, 1.165, zs); // black sill under the glass
      // squared-off grey flares, front and rear
      for (const ax of AX) {
        const f = new THREE.Shape([[-0.6, -0.04], [-0.52, 0.4], [-0.32, 0.53], [0.32, 0.53], [0.52, 0.4], [0.6, -0.04], [R, -0.04], ...Array.from({ length: 9 }, (_, i) => [R * Math.cos((i / 8) * Math.PI), R * Math.sin((i / 8) * Math.PI)]), [-R, -0.04]].map(([x, y]) => new THREE.Vector2(x, y)));
        b.geo(new THREE.ExtrudeGeometry(f, { depth: 0.07, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, s > 0 ? 0 : -0.07), GR, ax, YB, s * 0.89);
      }
      b.box(1.47, 0.22, 0.04, GR, 0.09, 0.53, s * 0.9); b.box(0.29, 0.22, 0.04, GR, -1.96, 0.53, s * 0.9); // rocker cladding
      b.box(0.14, 0.13, 0.17, BLK, 0.8, 1.24, s * 0.98); b.box(0.04, 0.1, 0.06, BLK, 0.8, 1.2, s * 0.9); // mirrors
      b.box(0.11, 0.03, 0.02, BLK, 0.1, 1.04, s * 0.895); b.box(0.11, 0.03, 0.02, BLK, -0.98, 1.04, s * 0.895); // door handles
      b.box(2.1, 0.04, 0.05, "#2b2d31", -0.95, 1.83, s * 0.7); for (const x of [0.05, -1.95]) b.box(0.07, 0.06, 0.05, "#2b2d31", x, 1.795, s * 0.7); // roof rails
      // round headlamps (dark bezel, clear lens), amber turn lamps in the bumper, tall tail lamps wrapping the corners
      b.cyl(0.118, 0.03, "#2a2c30", 2.222, 0.86, s * 0.55, "x", 12); b.cyl(0.095, 0.03, "#e7ecf1", 2.234, 0.86, s * 0.55, "x", 12);
      g.cyl(0.095, 0.03, HEAD, 2.24, 0.86, s * 0.55, "x", 12);
      b.box(0.02, 0.07, 0.2, "#f0a02a", 2.322, 0.645, s * 0.66);
      b.box(0.02, 0.36, 0.14, TAIL, -2.218, 1.0, s * 0.8); b.box(0.1, 0.36, 0.02, TAIL, -2.17, 1.0, s * 0.892); b.box(0.022, 0.08, 0.12, "#ece6da", -2.219, 0.86, s * 0.8);
      g.box(0.02, 0.36, 0.14, RED, -2.226, 1.0, s * 0.8);
    }
    for (let i = -3; i <= 3; i++) b.box(0.02, 0.22, 0.072, "#121316", 2.222, 0.85, i * 0.105); // the seven slots
    b.box(0.24, 0.3, 1.86, GR, 2.2, 0.55, 0); b.box(0.02, 0.09, 0.8, "#1a1b1e", 2.322, 0.49, 0); // front bumper, lower opening
    b.box(0.2, 0.28, 1.84, GR, -2.2, 0.55, 0); // rear bumper
    b.cyl(0.365, 0.22, TYRE, -2.36, 0.98, 0.15, "x", 14); b.cyl(0.21, 0.24, "#c3c7cc", -2.36, 0.98, 0.15, "x", 12); b.cyl(0.06, 0.26, "#3a3d42", -2.36, 0.98, 0.15, "x", 8); // spare
    rim(b, AX[0], 0.365, 0.78, 0.235, 0.22, 6, "#c3c7cc", "#3a3d42", [0.05, 0.07]); rim(b, AX[1], 0.365, 0.78, 0.235, 0.22, 6, "#c3c7cc", "#3a3d42", [0.05, 0.07]);
    // the finer KJ details: grille surround and badge, fog lamps and tow hooks, plates (the rear one lit), wipers front and
    // back, door shuts, side markers, the fuel door, the mast antenna on the front wing, crossbars on the rails, mud flaps,
    // the exhaust, the third brake lamp, the tailgate handle
    for (const y of [0.985, 0.715]) b.box(0.03, 0.03, 0.8, "#c9ccc8", 2.226, y, 0); for (const s of [-1, 1]) b.box(0.03, 0.3, 0.03, "#c9ccc8", 2.226, 0.85, s * 0.385);
    b.box(0.02, 0.035, 0.12, CHROME, 2.244, 0.985, 0);
    for (const s of [-1, 1]) {
      b.cyl(0.055, 0.02, "#2a2c30", 2.326, 0.5, s * 0.6, "x", 10); b.cyl(0.042, 0.022, "#e9eef3", 2.332, 0.5, s * 0.6, "x", 10); g.cyl(0.042, 0.022, HEAD, 2.338, 0.5, s * 0.6, "x", 10);
      b.box(0.08, 0.05, 0.06, BLK, 2.33, 0.4, s * 0.45);
      b.box(0.02, 0.02, 0.55, BLK, 0.87, 1.175, s * 0.3);
      for (const x of [0.62, -0.38, -1.3]) b.box(0.012, 0.62, 0.02, "#c4c7c3", x, 0.84, s * 0.893);
      b.box(0.08, 0.04, 0.02, "#f0a02a", 2.06, 0.62, s * 0.935); b.box(0.08, 0.04, 0.02, TAIL, -2.12, 0.62, s * 0.925);
      for (const ax of AX) b.box(0.02, 0.22, 0.16, BLK, ax - 0.6, 0.27, s * 0.8);
    }
    b.box(0.14, 0.12, 0.012, "#dcdfdb", -1.62, 0.95, 0.893); // fuel door
    b.geo(new THREE.BoxGeometry(0.014, 0.75, 0.014).rotateZ(0.12), BLK, 1.55, 1.47, 0.86); // mast antenna
    for (const x of [-0.4, -1.5]) b.box(0.05, 0.035, 1.42, "#2b2d31", x, 1.865, 0); // crossbars
    b.box(0.015, 0.11, 0.32, "#f2efe6", 2.327, 0.6, 0); plateText(b, 2.335, 0.6, 0.3); // front plate
    for (const s of [-1, 1]) { b.cyl(0.142, 0.02, "#d9dcd8", 2.212, 0.86, s * 0.55, "x", 14); b.cyl(0.045, 0.012, "#ffffff", 2.252, 0.86, s * 0.55, "x", 10); } // chrome bezels, reflectors
    rbox(b, 1.15, 0.026, 0.62, Math.atan2(0.05, -1.2), W, 1.49, 1.138, 0); // the hood's raised centre
    glint(b, 0.616, 1.405, Math.atan2(0.58, -0.64), 0.25, 0.5, 0.06); glint(b, 0.507, 1.504, Math.atan2(0.58, -0.64), 0.35, 0.3, 0.04);
    streak(b, [0.1, -0.6, -1.55], 1.45, 0.795);
    b.box(0.015, 0.15, 0.3, "#f2efe6", -2.225, 0.78, -0.48); b.box(0.017, 0.03, 0.22, "#2d3546", -2.226, 0.78, -0.48); g.box(0.02, 0.02, 0.1, "#fff3c4", -2.228, 0.87, -0.48); // rear plate, its lamp
    b.box(0.02, 0.04, 0.16, CHROME, -2.222, 1.1, -0.48); // tailgate handle
    b.geo(new THREE.BoxGeometry(0.02, 0.42, 0.02).rotateX(0.6), BLK, -2.214, 1.36, -0.05); // rear wiper
    b.box(0.03, 0.04, 0.34, TAIL, -2.205, 1.715, 0); g.box(0.03, 0.04, 0.34, RED, -2.212, 1.715, 0); // third brake lamp
    b.cyl(0.035, 0.18, "#4a4d52", -2.28, 0.3, -0.55, "x", 8); // exhaust
    b.box(4.4, 0.004, 1.95, "#1b1c21", 0, 0.016, 0); // contact shadow
  };

  // 1999 Honda CR-V (RD1, first generation), red: rectangular headlamps with amber corners, black grille with
  // the chrome H, charcoal bumpers, lower cladding and door strip, black B/C pillars, black roof rails, five-spoke alloys.
  const crv = (b, g) => {
    const RD = "#9a1119", CH = "#4a4d52", BLK = "#16171a", AX = [1.385, -1.235], R = 0.4, YB = 0.36;
    b.geo(profile(shell([[2.235, YB], [2.235, 0.86], [2.17, 0.93], [1.0, 1.04], [0.92, 1.06], [-2.17, 1.1], [-2.235, 1.06], [-2.235, YB]], YB, AX, R), 1.7), RD);
    b.geo(profile([[0.95, 1.05], [0.18, 1.6], [-2.08, 1.62], [-2.2, 1.55], [-2.22, 1.08]], 1.56), GLASS);
    b.box(2.32, 0.065, 1.6, RD, -0.94, 1.632, 0); // roof
    for (const ax of AX) b.box(2 * R - 0.04, R, 1.52, "#0d0e10", ax, YB + R / 2, 0);
    for (const s of [-1, 1]) {
      const zs = s * 0.79;
      rbox(b, 0.94, 0.075, 0.03, Math.atan2(0.55, -0.77), RD, 0.565, 1.33, zs);
      b.box(0.1, 0.52, 0.03, BLK, -0.05, 1.34, zs); b.box(0.08, 0.52, 0.03, BLK, -1.05, 1.35, zs); b.box(0.32, 0.5, 0.03, RD, -2.02, 1.34, zs);
      b.box(3.1, 0.03, 0.03, BLK, -0.6, 1.07, zs);
      for (const ax of AX) b.geo(new THREE.TorusGeometry(R + 0.02, 0.035, 4, 12, Math.PI), "#2a2b2f", ax, YB, s * 0.85); // arch trim
      b.box(1.82, 0.16, 0.04, CH, 0.075, 0.44, s * 0.85); b.box(0.44, 0.16, 0.04, CH, -1.86, 0.44, s * 0.85); b.box(0.27, 0.16, 0.04, CH, 1.92, 0.44, s * 0.85); // lower cladding
      b.box(1.75, 0.06, 0.03, CH, 0.075, 0.64, s * 0.86); // door strip
      b.box(0.12, 0.1, 0.15, BLK, 0.85, 1.13, s * 0.92); b.box(0.1, 0.03, 0.02, BLK, 0.12, 0.98, s * 0.855); b.box(0.1, 0.03, 0.02, BLK, -0.95, 0.98, s * 0.855);
      b.box(2.0, 0.035, 0.05, BLK, -1.0, 1.7, s * 0.7); for (const x of [-0.1, -1.0, -1.95]) b.box(0.06, 0.05, 0.05, BLK, x, 1.675, s * 0.7);
      // lamps: clear rectangular headlamps with amber corners that wrap round the side; tail lamps up the rear corners
      b.box(0.02, 0.15, 0.36, "#dfe6ee", 2.24, 0.8, s * 0.6); b.box(0.02, 0.13, 0.08, "#e98a2a", 2.236, 0.79, s * 0.82); b.box(0.14, 0.12, 0.02, "#e98a2a", 2.17, 0.79, s * 0.852);
      g.box(0.02, 0.15, 0.36, HEAD, 2.25, 0.8, s * 0.6);
      b.box(0.02, 0.42, 0.18, TAIL, -2.237, 0.88, s * 0.74); b.box(0.022, 0.08, 0.16, "#e8e4dc", -2.238, 0.73, s * 0.74); b.box(0.1, 0.4, 0.02, TAIL, -2.19, 0.88, s * 0.852);
      g.box(0.02, 0.42, 0.18, RED, -2.245, 0.88, s * 0.74);
    }
    b.box(0.02, 0.12, 0.72, BLK, 2.245, 0.8, 0); for (const z of [-0.04, 0.04]) b.box(0.02, 0.1, 0.022, CHROME, 2.258, 0.8, z); b.box(0.02, 0.022, 0.06, CHROME, 2.258, 0.8, 0); // grille and the H
    b.box(0.22, 0.4, 1.76, CH, 2.17, 0.52, 0); b.box(0.02, 0.1, 0.9, BLK, 2.282, 0.45, 0); // front bumper, intake
    b.box(0.2, 0.36, 1.76, CH, -2.18, 0.52, 0); b.box(0.02, 0.11, 0.3, "#e8e2cf", -2.29, 0.6, 0); // rear bumper, plate
    rim(b, AX[0], 0.335, 0.75, 0.205, 0.215, 5, "#c7cbd2", "#2a2c31"); rim(b, AX[1], 0.335, 0.75, 0.205, 0.215, 5, "#c7cbd2", "#2a2c31");
    // the finer RD1 details: the spare on the tailgate under its charcoal cover (the first generation's mark), grille slats,
    // plates (the rear one lit), wipers front and back, door shuts, side markers, the antenna on the A-pillar, crossbars,
    // mud flaps, the exhaust, the third brake lamp, the handle of the side-hinged tailgate
    b.cyl(0.31, 0.24, "#2a2b2f", -2.36, 1.0, 0.05, "x", 16); b.cyl(0.24, 0.245, "#33353a", -2.36, 1.0, 0.05, "x", 14); b.box(0.02, 0.07, 0.11, CHROME, -2.484, 1.0, 0.05);
    for (const y of [0.765, 0.835]) b.box(0.022, 0.014, 0.66, "#2a2c30", 2.247, y, 0);
    for (const s of [-1, 1]) {
      b.box(0.02, 0.02, 0.5, BLK, 0.97, 1.08, s * 0.28);
      for (const x of [0.62, -0.4, -1.32]) b.box(0.012, 0.5, 0.02, "#6e0b11", x, 0.82, s * 0.852);
      b.box(0.08, 0.04, 0.02, "#e98a2a", 2.05, 0.6, s * 0.884); b.box(0.08, 0.04, 0.02, TAIL, -2.1, 0.6, s * 0.884);
      for (const ax of AX) b.box(0.02, 0.18, 0.14, BLK, ax - 0.52, 0.25, s * 0.78);
    }
    b.geo(new THREE.BoxGeometry(0.014, 0.7, 0.014).rotateZ(0.5), BLK, 0.74, 1.42, 0.8); // antenna
    for (const x of [-0.5, -1.6]) b.box(0.05, 0.035, 1.42, BLK, x, 1.728, 0); // crossbars
    b.box(0.015, 0.1, 0.3, "#f2efe6", 2.288, 0.58, 0); plateText(b, 2.296, 0.58, 0.28); // front plate
    for (const s of [-1, 1]) { b.cyl(0.055, 0.012, "#ffffff", 2.252, 0.8, s * 0.56, "x", 10); b.cyl(0.035, 0.012, "#f4f6f8", 2.252, 0.8, s * 0.7, "x", 8); } // reflectors
    rbox(b, 1.05, 0.02, 0.7, Math.atan2(0.11, -1.17), RD, 1.585, 0.995, 0); // the hood's centre
    glint(b, 0.607, 1.302, Math.atan2(0.55, -0.77), 0.25, 0.5, 0.06); glint(b, 0.476, 1.396, Math.atan2(0.55, -0.77), 0.35, 0.3, 0.04);
    streak(b, [0.15, -0.55, -1.55], 1.33, 0.785);
    b.box(0.017, 0.025, 0.2, "#2d3546", -2.296, 0.6, 0); g.box(0.02, 0.02, 0.1, "#fff3c4", -2.298, 0.68, 0); // rear plate's number, its lamp
    b.box(0.02, 0.04, 0.14, CHROME, -2.24, 0.82, -0.62); // tailgate handle
    b.geo(new THREE.BoxGeometry(0.02, 0.36, 0.02).rotateX(0.7), BLK, -2.224, 1.38, 0.35); // rear wiper
    b.box(0.04, 0.035, 0.3, TAIL, -2.2, 1.6, 0); g.box(0.04, 0.035, 0.3, RED, -2.21, 1.6, 0); // third brake lamp
    b.cyl(0.035, 0.18, "#4a4d52", -2.3, 0.28, 0.55, "x", 8); // exhaust
    b.box(4.3, 0.004, 1.9, "#1b1c21", 0, 0.016, 0);
  };
  // BMW 320d (F30), Estoril Blue, M Sport: twin kidneys, angel-eye headlamps, deep side intakes, L-shaped tail lamps
  const bmw = (b, g) => {
    const C = "#2552a8", BLK = "#15161a", AX = [1.41, -1.4], R = 0.38, YB = 0.33;
    b.geo(profile(shell([[2.31, YB], [2.33, 0.62], [2.25, 0.74], [1.0, 0.9], [0.92, 0.93], [-1.6, 0.98], [-1.8, 1.0], [-2.22, 0.97], [-2.3, 0.72], [-2.3, YB]], YB, AX, R), 1.78), C);
    b.geo(profile([[0.95, 0.92], [0.12, 1.39], [-0.85, 1.42], [-1.3, 1.34], [-1.82, 0.99]], 1.5), GLASS);
    b.box(0.98, 0.05, 1.52, C, -0.37, 1.41, 0);
    for (const ax of AX) b.box(2 * R - 0.04, R, 1.6, "#0d0e10", ax, YB + R / 2, 0);
    for (const s of [-1, 1]) {
      const zs = s * 0.76;
      rbox(b, 0.95, 0.07, 0.03, Math.atan2(0.47, -0.83), C, 0.535, 1.155, zs); b.box(0.09, 0.42, 0.03, BLK, -0.25, 1.17, zs); rbox(b, 0.5, 0.36, 0.03, -0.35, C, -1.3, 1.15, zs); // A, B, the kinked C
      b.box(2.4, 0.03, 0.03, BLK, -0.42, 0.95, zs);
      b.box(0.12, 0.09, 0.14, C, 0.85, 1.0, s * 0.93); b.box(0.12, 0.03, 0.02, C, 0.15, 0.86, s * 0.9); b.box(0.12, 0.03, 0.02, C, -0.95, 0.86, s * 0.9);
      b.box(0.022, 0.12, 0.2, "#c9ccd3", 2.334, 0.6, s * 0.11); b.box(0.024, 0.09, 0.15, BLK, 2.336, 0.6, s * 0.11); // kidney
      b.box(0.02, 0.1, 0.36, "#dfe6ee", 2.3, 0.67, s * 0.58); for (const dz of [0.5, 0.67]) { b.cyl(0.05, 0.02, "#f4f4f4", 2.312, 0.67, s * dz, "x", 10); g.cyl(0.05, 0.022, HEAD, 2.316, 0.67, s * dz, "x", 10); } // angel eyes
      b.box(0.02, 0.13, 0.3, BLK, 2.335, 0.42, s * 0.6); // M Sport side intakes
      b.box(0.02, 0.12, 0.34, TAIL, -2.31, 0.84, s * 0.62); b.box(0.13, 0.12, 0.02, TAIL, -2.25, 0.84, s * 0.89); g.box(0.02, 0.12, 0.34, RED, -2.318, 0.84, s * 0.62);
      for (const ax of AX) b.geo(new THREE.TorusGeometry(R + 0.02, 0.03, 4, 12, Math.PI), C, ax, YB, s * 0.89);
    }
    b.box(0.02, 0.08, 0.7, BLK, 2.336, 0.4, 0); b.box(0.08, 0.03, 1.2, C, -2.2, 1.0, 0);
    for (const dz of [-0.6, -0.48]) b.cyl(0.04, 0.1, "#c9ccd3", -2.33, 0.36, dz, "x", 8);
    rim(b, AX[0], 0.33, 0.77, 0.225, 0.22, 5, "#9aa0a8", "#2a2c31"); rim(b, AX[1], 0.33, 0.77, 0.225, 0.22, 5, "#9aa0a8", "#2a2c31");
    b.box(4.4, 0.004, 1.9, "#1b1c21", 0, 0.016, 0);
  };
  // rickshaw: the bicycle up front, the passenger bench under its hood, the painted back panel
  const rickshaw = (hood) => (b) => {
    b.cyl(0.42, 0.12, TYRE, 1.7, 0.42, 0, "z", 10); for (const s of [-1, 1]) b.cyl(0.48, 0.12, TYRE, -0.9, 0.48, s * 0.75, "z", 10);
    b.box(2.2, 0.1, 0.12, "#8d949c", 0.5, 0.75, 0); b.box(0.12, 0.9, 0.1, "#8d949c", 1.6, 1.0, 0); b.box(0.1, 0.06, 0.9, "#8d949c", 1.6, 1.5, 0);
    b.box(0.6, 0.12, 0.4, "#2a2b30", 0.9, 1.2, 0); b.box(0.45, 0.8, 0.5, "#e9e2d3", 0.95, 1.65, 0); b.box(0.4, 0.4, 0.4, SKINS[1], 0.95, 2.25, 0); b.box(0.42, 0.12, 0.42, "#1d1715", 0.95, 2.5, 0);
    b.box(1.2, 0.18, 1.5, "#c8463c", -0.9, 1.15, 0); b.box(0.5, 0.6, 1.5, "#3a6ea5", -1.3, 1.5, 0);
    b.box(1.25, 0.12, 1.66, hood, -0.95, 2.45, 0); b.box(0.12, 1.2, 1.66, hood, -1.55, 1.95, 0); b.box(0.06, 0.9, 1.5, "#e0c040", -1.62, 1.1, 0);
    for (const s of [-1, 1]) b.box(1.25, 0.08, 0.06, "#e0c040", -0.95, 2.38, s * 0.83);
  };
  const sedan = (c) => (b, g) => {
    b.box(6.8, 0.9, 2.8, c, 0, 0.85, 0); b.box(3.3, 0.8, 2.6, c, -0.3, 1.7, 0); b.box(2.9, 0.55, 2.64, GLASS, -0.3, 1.74, 0);
    b.box(0.1, 0.55, 2.2, GLASS, 1.37, 1.72, 0); b.box(0.1, 0.55, 2.2, GLASS, -1.97, 1.72, 0);
    for (const s of [-1, 1]) { b.box(0.1, 0.22, 0.6, LAMP, 3.4, 1.0, s * 0.95); b.box(0.1, 0.22, 0.6, TAIL, -3.4, 1.0, s * 0.95); g.box(0.12, 0.22, 0.6, HEAD, 3.42, 1.0, s * 0.95); g.box(0.12, 0.22, 0.6, RED, -3.42, 1.0, s * 0.95); }
    for (const s of [-1, 1]) b.box(0.3, 0.3, 2.86, DARK, s * 3.4, 0.62, 0); // bumpers
    b.box(0.06, 0.18, 1.0, DARK, 3.43, 1.0, 0); b.box(0.04, 0.16, 0.6, "#e8e6dc", -3.56, 0.62, 0); // grille, plate
    b.box(0.05, 0.75, 2.82, DARK, 0.35, 0.88, 0); b.box(6.2, 0.1, 2.83, DARK, 0, 0.46, 0); // door seam, sill
    wheels(b, [2.1, -2.1], 1.36, 0.5);
  };
  const van = (c) => (b, g) => {
    b.box(7.4, 2.5, 2.9, c, 0, 1.75, 0); b.box(5.6, 0.8, 2.94, GLASS, -0.3, 2.35, 0); b.box(0.1, 0.9, 2.5, GLASS, 3.71, 2.3, 0);
    for (const s of [-1, 1]) { b.box(0.1, 0.26, 0.5, LAMP, 3.71, 1.1, s * 1.05); b.box(0.1, 0.5, 0.3, TAIL, -3.71, 1.5, s * 1.25); g.box(0.12, 0.26, 0.5, HEAD, 3.73, 1.1, s * 1.05); g.box(0.12, 0.5, 0.3, RED, -3.73, 1.5, s * 1.25); }
    for (const s of [-1, 1]) b.box(0.3, 0.35, 2.96, DARK, s * 3.7, 0.72, 0); // bumpers
    b.box(0.06, 0.3, 1.3, DARK, 3.73, 1.1, 0); b.box(0.04, 0.16, 0.6, "#e8e6dc", -3.86, 0.72, 0); // grille, plate
    b.box(0.05, 1.3, 2.96, DARK, 1.3, 1.25, 0); b.box(0.05, 1.3, 2.96, DARK, -0.9, 1.25, 0); // sliding-door seams
    wheels(b, [2.4, -2.3], 1.4, 0.52);
  };
  const bus = (b, g, c = "#c2362c") => {
    b.box(14.5, 4.2, 4, c, 0, 2.8, 0); b.box(14.54, 0.55, 4.04, "#f1e9d2", 0, 2.1, 0);
    b.box(12.6, 1.35, 4.06, GLASS, -0.4, 3.6, 0); for (let x = -6; x <= 5; x += 2.2) b.box(0.22, 1.35, 4.08, c, x, 3.6, 0);
    b.box(0.1, 2.0, 3.5, GLASS, 7.26, 3.3, 0); b.box(0.12, 0.5, 2.4, "#1d1f24", 7.27, 4.55, 0); b.box(0.13, 0.16, 1.7, "#e8a33a", 7.28, 4.55, 0); // destination board
    b.box(0.06, 0.5, 1.7, DARK, 7.27, 1.45, 0); b.box(1.2, 2.3, 4.08, GLASS, 5.6, 1.95, 0); b.box(0.08, 2.3, 4.1, DARK, 5.6, 1.95, 0); // grille, door
    b.box(0.3, 0.4, 4.04, DARK, 7.2, 0.9, 0); b.box(0.3, 0.4, 4.04, DARK, -7.2, 0.9, 0);
    for (const s of [-1, 1]) { b.box(0.1, 0.3, 0.6, LAMP, 7.27, 1.4, s * 1.4); b.box(0.1, 0.4, 0.4, TAIL, -7.27, 1.6, s * 1.6); g.box(0.12, 0.3, 0.6, HEAD, 7.29, 1.4, s * 1.4); g.box(0.12, 0.4, 0.4, RED, -7.29, 1.6, s * 1.6); }
    g.box(12.6, 1.35, 4.07, WARM, -0.4, 3.6, 0); g.box(0.14, 0.5, 2.4, "#ffb347", 7.29, 4.55, 0);
    wheels(b, [4.6, -4.2], 1.95, 0.8, 0.5);
  };
  // CNG: the green three-wheeled auto-rickshaw, dark canopy, caged passenger doors, one headlamp
  const cng = (b, g) => {
    const c = "#1f8f4e", top = "#1b2420";
    b.box(2.7, 1.0, 2.1, c, -0.65, 0.95, 0); b.box(1.4, 0.75, 1.5, c, 1.35, 0.9, 0); b.box(0.9, 0.2, 0.5, c, 1.9, 0.9, 0);
    b.box(1.9, 1.1, 1.9, "#101214", -0.75, 1.95, 0); b.box(0.6, 0.7, 0.6, "#3d5a80", 0.25, 1.5, 0); b.box(0.5, 0.5, 0.5, SKINS[0], 0.25, 2.05, 0);
    b.box(0.1, 1.05, 1.8, GLASS, 0.72, 2.0, 0); b.box(0.12, 1.3, 2.06, top, -1.94, 2.05, 0); b.box(3.0, 0.16, 2.2, top, -0.55, 2.78, 0);
    for (const s of [-1, 1]) { b.box(0.1, 1.25, 0.1, top, 0.72, 2.1, s * 0.95); b.box(2.0, 0.08, 0.06, "#8d949c", -0.75, 1.9, s * 1.04); b.box(2.0, 0.08, 0.06, "#8d949c", -0.75, 1.6, s * 1.04);
      b.box(0.1, 0.22, 0.3, TAIL, -2.0, 1.0, s * 0.8); g.box(0.12, 0.22, 0.3, RED, -2.02, 1.0, s * 0.8); b.cyl(0.42, 0.3, TYRE, -1.35, 0.42, s * 1.0, "z", 10); }
    b.box(0.18, 0.12, 0.9, "#8d949c", 2.08, 0.62, 0); b.box(0.1, 0.24, 0.34, LAMP, 2.06, 1.1, 0); g.box(0.12, 0.24, 0.34, HEAD, 2.08, 1.1, 0); b.cyl(0.42, 0.3, TYRE, 1.9, 0.42, 0, "z", 10);
  };

  const vehicle = (build) => {
    const b = kit(), g = kit(), grp = new THREE.Group(); build(b, g); root.add(grp);
    b.mesh(lit, grp); grp.userData.glow = g.mesh(glowMat, grp); nightOnly.push(grp.userData.glow); return grp;
  };
  const park = (build, x, z, heading, k = 1) => { const v = vehicle(build); v.position.set(x, G + 0.1, z); v.rotation.y = heading; v.scale.setScalar(k); return v; };
  const parked = (v) => { nightOnly.splice(nightOnly.indexOf(v.userData.glow), 1); v.userData.glow.visible = false; return v; }; // engine off: lamps only for the lock chirp
  const IN = Math.PI / 2, OUT = -Math.PI / 2; // nose toward the building / toward the road
  await pause();
  // The two stars park on the camera side of the road, at the bottom of the view, so traffic passes behind them,
  // both nose-out: grille and headlamps to the camera, the way they look in the owner's photos.
  const jeepCar = parked(park(jeep, BAYS[2], NB0 + 3.9, OUT, M)), crvCar = parked(park(crv, BAYS[4], NB0 + 3.9, OUT, M)); // an empty bay between them
  park(sedan("#3a6ea5"), BAYS[1], BAY0 + 3.8, IN); park(van("#eceff1"), BAYS[4], BAY0 + 3.9, IN); const bmwCar = parked(park(bmw, BAYS[6], BAY0 + 3.9, OUT, M)); // an easter egg on the building side
  const cngs = [park(cng, SX0 + 1.4, -3, OUT), park(cng, SX0 + 1.4, -8.2, OUT)]; park(sedan("#8a8f99"), SX0 + 1.6, -19, OUT); // a CNG stand on the side road
  const starLamp = light; starLamp.position.set(BAYS[3], G + 6.4, NB0 + 5.2); // real light on the two stars
  pool(5.2, BAYS[3], G + 0.14, NB0 + 4.2, 16); // and its pool on the tarmac

  S.mesh(lit); nightOnly.push(SG.mesh(glowMat), P.mesh(hazeMat)); // all the static street: three draw calls

  // traffic keeps left: the lane nearer the building runs +x, the outer lane -x
  const beamGeo = new THREE.PlaneGeometry(6.5, 2.6).rotateX(-Math.PI / 2); { const a = new Float32Array(12); _c.set("#ffe9a8"); for (let i = 0; i < 4; i++) a.set([_c.r, _c.g, _c.b], i * 3); beamGeo.setAttribute("color", new THREE.BufferAttribute(a, 3)); }
  const movers = [], SPAN = XR - XL - 4;
  const drive = (build, len, lane, dir, x0, speed) => {
    const v = vehicle(build), beam = new THREE.Mesh(beamGeo, hazeMat); beam.position.set(len / 2 + 3.4, 0.06, 0); v.add(beam); nightOnly.push(beam);
    v.position.set(x0, G + 0.1, lane); v.rotation.y = dir > 0 ? 0 : Math.PI; movers.push({ v, dir, x0, speed }); return v;
  };
  drive(sedan("#c0644f"), 6.8, LANE_A, 1, -112, 6.5); drive(van("#d9d2c4"), 7.4, LANE_A, 1, -84, 6.5); drive(sedan("#5b8a5a"), 6.8, LANE_B, -1, -74, 5.5); cngs.push(drive(cng, 4.2, LANE_B, -1, -102, 5.5)); // the stretch west, off-screen half the time
  drive(sedan("#3f7fb8"), 6.8, LANE_A, 1, -52, 6.5); cngs.push(drive(cng, 4.2, LANE_A, 1, -34, 6.5)); drive(van("#eceff1"), 7.4, LANE_A, 1, -12, 6.5); cngs.push(drive(cng, 4.2, LANE_A, 1, 16, 6.5));
  const busV = drive(bus, 14.5, LANE_B, -1, 30, 5.5); drive(sedan("#e0b12e"), 6.8, LANE_B, -1, 4, 5.5); cngs.push(drive(cng, 4.2, LANE_B, -1, -22, 5.5)); drive(sedan("#7b8089"), 6.8, LANE_B, -1, -46, 5.5);

  // two rickshaws up and down the side road, keeping left, turning round at the jetty and at the main road (a loop: they never jump)
  const RA = SX1 - 2.2, RB = SX0 + 4.2, RC = (RA + RB) / 2, RR = (RA - RB) / 2, ZA = SZ0 + 2.2, ZB = BAY0 - 1.6, LS = ZB - ZA, LOOP = 2 * LS + 2 * Math.PI * RR;
  const sideMovers = [[rickshaw("#2f8f5a"), 0.15], [rickshaw("#c8463c"), 0.62]].map(([build, s0]) => ({ v: vehicle(build), s0 }));
  const ride = (m, t) => { // up lane RA (+z), round at the main road, down lane RB (-z), round at the jetty
    let s = (((m.s0 * LOOP + t * 2.2) % LOOP) + LOOP) % LOOP, x, z, hx, hz;
    if (s < LS) { x = RA; z = ZA + s; hx = 0; hz = 1; }
    else if ((s -= LS) < Math.PI * RR) { const f = s / RR; x = RC + RR * Math.cos(f); z = ZB + RR * Math.sin(f); hx = -Math.sin(f); hz = Math.cos(f); }
    else if ((s -= Math.PI * RR) < LS) { x = RB; z = ZB - s; hx = 0; hz = -1; }
    else { const f = (s - LS) / RR; x = RC - RR * Math.cos(f); z = ZA - RR * Math.sin(f); hx = Math.sin(f); hz = -Math.cos(f); }
    m.v.position.set(x, G + 0.1, z); m.v.rotation.y = Math.atan2(-hz, hx);
  };
  const rickshaws = sideMovers.map((m) => m.v);

  await pause();
  /* ---------- people: pixel sprites walked up and down the pavements (pixelSprites.js) ---------- */
  const walkers = [];
  const walker = (axis, fixed, from, to, speed, phase, who) => walkers.push({ axis, fixed, from, to, speed, phase, who: who ?? walkers.length });
  for (let i = 0; i < 8; i++) walker("x", front + 0.8 + (i % 3) * 0.75, -42, SX0 - 0.6, 1.5 + (i % 4) * 0.35, i * 11.3);
  for (let i = 0; i < 3; i++) walker("z", right + 0.9 + i * 0.6, SZ0 + 4, front + 2, 1.6 + i * 0.3, i * 7.1);
  for (let i = 0; i < 5; i++) walker("x", NB1 + 0.8 + (i % 2) * 1.1, -52, 34, 1.4 + (i % 3) * 0.4, i * 17.7);
  walker("x", front + 2.5, -32.6, -32.6, 0, 0, 3); walker("x", front + 2.6, -29.5, -29.5, 0, 0, 4); // two regulars on the tea stall's stools
  const N = walkers.length;
  // the figure drawn 38 texels tall: about a person's height beside the cars, one texel per art pixel at street level
  const people = spriteLayer({ sheet: streetSheet(), count: N, grad, unit: 0.044, parent: root });

  let wasNight = null, flashT = 0, flashCar = null;
  function update(t, env, dt = 0, focus = null, view = null) {
    const night = env.lamp > 0.4;
    if (night !== wasNight) { wasNight = night; nightOnly.forEach((o) => (o.visible = night)); starLamp.intensity = night ? 70 : 0; }
    if (flashCar) { // the lock chirp: lamps blink twice
      flashT -= dt; const glow = flashCar.userData.glow;
      glow.visible = flashT > 0 && Math.floor(flashT * 6) % 2 === 1;
      if (flashT <= 0) flashCar = null;
    }
    for (const m of movers) m.v.position.x = XL + 2 + ((((m.x0 - XL - 2 + m.dir * m.speed * t) % SPAN) + SPAN) % SPAN);
    for (const m of sideMovers) ride(m, t);
    for (let i = 0; i < N; i++) {
      const w = walkers[i], L = w.to - w.from;
      if (L <= 0) { people.set(i, w.fixed === front + 2.5 ? w.from + 0.05 : w.from, G + 0.3, w.fixed, personCell(w.who, "S"), i % 2 === 1, 0.32); continue; } // nudged toward the camera, so the stool is under them
      const u = (t * w.speed + w.phase) % (2 * L), out = u < L, p = w.from + (out ? u : 2 * L - u);
      const x = w.axis === "x" ? p : w.fixed, z = w.axis === "x" ? w.fixed : p;
      if (focus && w.fixed > NB0 && Math.abs(x - cars[focus].position.x) < 9) { people.hide(i); continue; }
      // +x walks toward the bottom right of the screen and +z toward the bottom left: front views; the other ways, backs.
      // The front view faces down-left and the back view up-right, so along x (down-right, or up-left) both are mirrored.
      const view = out ? "F" : "B", flip = w.axis === "x";
      people.set(i, x, G + 0.3, z, personCell(w.who, view, Math.floor(u / 0.34) % 4, env.rain), flip);
    }
    if (view) people.update(view.cam, view.lw, view.lh);
  }

  const cars = { jeep: jeepCar, crv: crvCar };
  return {
    root, update, light: starLamp, cars,
    flash(name) { if (flashCar) flashCar.userData.glow.visible = false; flashCar = cars[name]; flashT = 0.66; },
    picks: [["jeep", [jeepCar]], ["crv", [crvCar]], ["bus", [busV]], ["cng", cngs], ["rickshaw", rickshaws], ["bmw", [bmwCar]]],
    /* where the camera ends up: the two stars in the lower part of the frame, traffic and the shop fronts behind them.
       (Aimed 6 back and 5 left of the cars: from this camera angle that keeps them centred left to right.) */
    focus: new THREE.Vector3(BAYS[3] - 2.4, G + 2, NB0 + 3.9 - 3),
  };
}
