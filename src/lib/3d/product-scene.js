/**
 * LITTLE / BIG — 3D product scene.
 *
 * Runs in a browser (headless during the build, live on the product page).
 * Everything is modelled procedurally: there are no artist-authored meshes, so
 * a new colourway or a new product costs a few numbers rather than a 3D asset.
 *
 * The quality comes from four things, in order of how much they matter:
 *   1. Image-based lighting from a procedural room, so metal and leather have
 *      something real to reflect. Flat directional lights are what made the
 *      earlier vector art look like clip art.
 *   2. Lofted cross-sections instead of boxes — a bag is a bulged, tapered
 *      form, and a rounded box never reads as one.
 *   3. Real materials: sheen for fabric, clearcoat for leather, metalness for
 *      hardware and steel.
 *   4. A grounded contact shadow.
 */

import * as THREE from "three";
import { toCreasedNormals } from "three/addons/utils/BufferGeometryUtils.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

/* ================================================================== */
/* geometry helpers                                                    */
/* ================================================================== */

/** Points around a rounded rectangle, evenly distributed, in the XZ plane. */
function roundedRectPoints(w, d, r, segments = 64) {
  const hw = Math.max(0.0001, w / 2 - r);
  const hd = Math.max(0.0001, d / 2 - r);
  const pts = [];
  // Walk the perimeter as four corner arcs joined by four straight runs.
  const corners = [
    { cx: hw, cz: hd, a0: 0 },
    { cx: -hw, cz: hd, a0: Math.PI / 2 },
    { cx: -hw, cz: -hd, a0: Math.PI },
    { cx: hw, cz: -hd, a0: (3 * Math.PI) / 2 },
  ];
  const per = Math.max(2, Math.floor(segments / 4));
  for (const c of corners) {
    for (let i = 0; i < per; i++) {
      const a = c.a0 + (i / per) * (Math.PI / 2);
      pts.push(new THREE.Vector2(c.cx + Math.cos(a) * r, c.cz + Math.sin(a) * r));
    }
  }
  return pts;
}

/**
 * Lofts a stack of cross-sections into a closed solid.
 *
 * Each section is { y, w, d, r, scale }. This is the workhorse: a backpack, a
 * handbag and a wallet are all the same operation with different profiles.
 */
function loft(sections, segments = 64) {
  const rings = sections.map((s) => {
    const pts = roundedRectPoints(s.w, s.d, Math.min(s.r, s.w / 2, s.d / 2), segments);
    // cx/cz shift a ring sideways. Walking cz up the stack bows the front face
    // while the back stays flat, which is the only way to get a body-hugging
    // crescent — a sling — out of a stack of rounded rectangles.
    return pts.map((p) => new THREE.Vector3(p.x + (s.cx ?? 0), s.y, p.y + (s.cz ?? 0)));
  });

  const positions = [];
  const uvs = [];
  const indices = [];
  const ringLen = rings[0].length;

  /**
   * UVs, measured in WORLD UNITS rather than 0..1.
   *
   * Without a uv attribute the fabric normal map was inert on every lofted
   * shell in the catalogue — a missing attribute reads as (0,0,0,1), the
   * tangent frame degenerates and a single texel is sampled across the whole
   * surface. Every bag was a smooth painted lump; only the tube straps and box
   * buckles had any texture at all. That is the real reason the range looked
   * like tinted plastic.
   *
   * World units matter as much as their existence: normalised 0..1 UVs would
   * stretch the same weave across a 3.4-unit travel pack and a 1.2-unit
   * pocket, so the thread would visibly change size between parts of one
   * photograph. Measuring along the actual ring perimeter keeps thread density
   * constant everywhere, which is what makes it read as cloth.
   *
   * The seam column is duplicated (cols = ringLen + 1) so U can run to its full
   * length instead of wrapping back to zero across the last quad.
   */
  const cols = ringLen + 1;

  // Measure U around the widest ring, so the busiest part of the shell sets
  // the scale and narrower rings simply get slightly denser weave.
  let widest = rings[0];
  let widestSpan = -1;
  for (const r of rings) {
    const span = r[0].distanceTo(r[ringLen >> 1]);
    if (span > widestSpan) {
      widestSpan = span;
      widest = r;
    }
  }
  const u = [0];
  for (let i = 1; i <= ringLen; i++) {
    u.push(u[i - 1] + widest[i % ringLen].distanceTo(widest[i - 1]));
  }
  const v = [0];
  for (let i = 1; i < rings.length; i++) {
    v.push(v[i - 1] + rings[i][0].distanceTo(rings[i - 1][0]));
  }

  rings.forEach((ring, sIdx) => {
    for (let i = 0; i < cols; i++) {
      const pt = ring[i % ringLen];
      positions.push(pt.x, pt.y, pt.z);
      uvs.push(u[i], v[sIdx]);
    }
  });

  for (let sIdx = 0; sIdx < rings.length - 1; sIdx++) {
    for (let i = 0; i < ringLen; i++) {
      const a = sIdx * cols + i;
      const b = a + 1;
      const c = a + cols;
      const dI = c + 1;
      indices.push(a, c, b, b, c, dI);
    }
  }

  // Caps get their OWN copies of the rim vertices. Sharing them with the side
  // wall makes computeVertexNormals average a flat cap into the curved wall,
  // which shows up as triangular facets fanning out across any visible top
  // face — a wallet or a sleeve seen from above. Cap UVs are planar (x, z),
  // still in world units, so the weave runs continuously over the edge.
  const first = rings[0];
  const last = rings[rings.length - 1];

  const bottomStart = positions.length / 3;
  first.forEach((pt) => {
    positions.push(pt.x, pt.y, pt.z);
    uvs.push(pt.x, pt.z);
  });
  const bottomCentre = positions.length / 3;
  positions.push(0, first[0].y, 0);
  uvs.push(0, 0);
  for (let i = 0; i < ringLen; i++) {
    indices.push(bottomCentre, bottomStart + i, bottomStart + ((i + 1) % ringLen));
  }

  const topStart = positions.length / 3;
  last.forEach((pt) => {
    positions.push(pt.x, pt.y, pt.z);
    uvs.push(pt.x, pt.z);
  });
  const topCentre = positions.length / 3;
  positions.push(0, last[0].y, 0);
  uvs.push(0, 0);
  // Ring points run clockwise when seen from above, so a fan in ring order
  // faces DOWN. Reversed, the top cap faces up — without this a wallet renders
  // as an open tray with a dark interior.
  for (let i = 0; i < ringLen; i++) {
    indices.push(topCentre, topStart + ((i + 1) % ringLen), topStart + i);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * A bag profile: narrow at the base, widest around two-thirds up, softly domed.
 * `bulge` is how packed it looks.
 */
/**
 * A lofted shell, shaded either soft or moulded.
 *
 * computeVertexNormals() averages across every edge, which is right for a
 * canvas sack and wrong for an injection-moulded lunch box — run through it
 * unmodified, a briefcase and a preschool pack shade like the same inflated
 * pillow. structure 0 leaves it soft; 1 creases every panel edge so the object
 * reads as something with sides.
 */
function shellMesh(sections, mat, { structure = 0, segments = 64 } = {}) {
  let geo = loft(sections, segments);
  if (structure > 0) {
    geo = toCreasedNormals(geo, THREE.MathUtils.degToRad(THREE.MathUtils.lerp(60, 24, structure)));
  }
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}

function bagSections({ h, w, d, r, bulge = 0.1, taper = 0.86, domeAt = 0.82 }) {
  const out = [];
  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = -h / 2 + t * h;

    // Base is slightly narrower, middle bulges, top domes over.
    let k = 1;
    if (t < 0.12) k = taper + (1 - taper) * (t / 0.12);
    else if (t > domeAt) {
      const u = (t - domeAt) / (1 - domeAt);
      k = Math.cos(u * Math.PI * 0.5); // smooth dome to a point
    }
    const swell = 1 + bulge * Math.sin(Math.PI * Math.min(1, t / domeAt));
    const kk = Math.max(0.02, k * swell);

    out.push({ y, w: w * kk, d: d * kk, r: r * Math.min(1, kk + 0.3) });
  }
  return out;
}

/** A tube following a curve — straps, handles, zip pulls. */
function tube(points, radius, tubular = 96, radial = 12) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, tubular, radius, radial, false);
}

/* ================================================================== */
/* materials                                                           */
/* ================================================================== */

/** Fine woven-fabric normal map, generated once on a canvas. */
function fabricNormalMap(size = 512) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      // A simple over-under weave plus noise, encoded as a normal.
      const weave = Math.sin(x * 0.9) * Math.cos(y * 0.9) * 0.5;
      const n = (Math.random() - 0.5) * 0.35;
      const dx = weave + n;
      const dy = -weave + (Math.random() - 0.5) * 0.35;
      img.data[i] = 128 + dx * 34;
      img.data[i + 1] = 128 + dy * 34;
      img.data[i + 2] = 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  // Repeat is set per material now that UVs carry world units.
  tex.repeat.set(1, 1);
  return tex;
}

let _fabricNormal = null;
const baseFabricNormal = () => (_fabricNormal ??= fabricNormalMap());

/**
 * A weave at a given thread density, in threads per world unit.
 *
 * UVs now carry world units (see loft), so repeat is a physical quantity: 14
 * means fourteen threads per scene unit wherever it appears, on a pocket or on
 * a 40-litre pack. Cloning is cheap — the underlying canvas is shared.
 */
const weave = (perUnit) => {
  const t = baseFabricNormal().clone();
  t.needsUpdate = true;
  t.repeat.set(perUnit, perUnit);
  return t;
};

export function material(kind, colorHex) {
  const color = new THREE.Color(colorHex);
  switch (kind) {
    case "fabric":
      return new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.88,
        metalness: 0,
        // Sheen tinted with the body colour, not white. A white sheen over a
        // bright studio environment desaturates everything to pale grey — that
        // is what made the first pass look washed out.
        sheen: 0.3,
        sheenRoughness: 0.75,
        sheenColor: color.clone().lerp(new THREE.Color("#ffffff"), 0.18),
        normalMap: weave(14),
        normalScale: new THREE.Vector2(0.35, 0.35),
        clearcoat: 0.04,
      });
    case "leather":
      return new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.52,
        metalness: 0,
        clearcoat: 0.35,
        clearcoatRoughness: 0.55,
        sheen: 0.25,
        normalMap: weave(18),
        normalScale: new THREE.Vector2(0.18, 0.18),
      });
    case "steel":
      return new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.24,
        metalness: 0.92,
        clearcoat: 0.3,
      });
    case "plastic":
      return new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.34,
        metalness: 0,
        clearcoat: 0.7,
        clearcoatRoughness: 0.25,
      });
    case "hardware":
      return new THREE.MeshPhysicalMaterial({
        color: new THREE.Color("#aeb6bf"),
        roughness: 0.3,
        metalness: 1,
      });
    case "canvas":
      // Coarser and flatter than "fabric": cotton canvas has almost no sheen
      // and a visibly bigger weave. Without this case it fell through to the
      // default MeshStandardMaterial and rendered as dead plastic.
      return new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.96,
        metalness: 0,
        sheen: 0.12,
        sheenRoughness: 0.9,
        sheenColor: color.clone().lerp(new THREE.Color("#ffffff"), 0.1),
        normalMap: weave(5),
        normalScale: new THREE.Vector2(0.6, 0.6),
      });
    case "coatedCanvas":
      // Wipe-clean laminate over cloth — a changing bag, a rain-ready tote.
      // Reads as cloth up close and as a sealed surface at a glance.
      return new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.6,
        metalness: 0,
        clearcoat: 0.25,
        clearcoatRoughness: 0.4,
        normalMap: weave(6),
        normalScale: new THREE.Vector2(0.4, 0.4),
      });
    case "webbing":
      return new THREE.MeshPhysicalMaterial({
        color: color.clone().multiplyScalar(0.65),
        roughness: 0.95,
        metalness: 0,
        sheen: 0.4,
      });
    default:
      return new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
  }
}

/* ================================================================== */
/* products                                                            */
/* ================================================================== */

/** Adds a zip: a recessed dark channel with a metal coil along a curve. */
function addZip(group, points, colorHex, radius = 0.018) {
  const channel = new THREE.Mesh(
    tube(points, radius * 1.9),
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(colorHex).multiplyScalar(0.35),
      roughness: 0.9,
    })
  );
  const coil = new THREE.Mesh(tube(points, radius), material("hardware"));
  channel.castShadow = coil.castShadow = true;
  group.add(channel, coil);
}

/* ================================================================== */
/* backpacks                                                           */
/* ================================================================== */

/**
 * SIX PACKS, NOT ONE PACK SIX TIMES.
 *
 * The first version of this file had a single backpack() with fixed dimensions
 * and one lever — `opts.small`, which multiplied the whole group by 0.84. Laid
 * out on a contact sheet, a preschool daypack and a 40-litre travel pack were
 * the same object in different colours. That is the thing a shopper notices
 * first and trusts least.
 *
 * A preschool bag is not a small adult bag. It is proportionally WIDER than it
 * is tall, almost square, radiused to within an inch of a pillow, closed by one
 * flap, and carried on short fat straps. A travel pack is the opposite object:
 * a squared-off box with a flat face, a perimeter zip, webbing everywhere and a
 * hip belt. Between them the range walks from round to rectangular, from one
 * pocket to many, from no hardware to a lot.
 *
 * So each archetype below picks its own proportions AND its own parts. The
 * shared pieces are factored into helpers; nothing is switched on by a boolean
 * that means "smaller".
 */

/** Padded shoulder straps. `flat` gives the thin webbing an adult pack uses. */
function packHarness(g, { body, H, radius = 0.125, spread = 0.6, flat = false }) {
  const strapMat = material("webbing", body);
  for (const side of [-1, 1]) {
    const strap = new THREE.Mesh(
      tube(
        [
          [side * 0.3, H / 2 - 0.31, -0.34],
          [side * spread, H * 0.17, -0.72],
          [side * (spread + 0.06), -H * 0.12, -0.66],
          [side * (spread - 0.1), -H / 2 + 0.39, -0.4],
        ],
        radius,
        64,
        flat ? 6 : 12
      ),
      strapMat
    );
    if (flat) strap.scale.z = 0.45;
    strap.castShadow = true;
    g.add(strap);
  }
}

/** kind: "loop" (small, toddler) | "grab" (school) | "haul" (structured, wide) */
function packHandle(g, { body, H, kind }) {
  const mat = kind === "haul" ? material("webbing", body) : material("webbing", body);
  const top = H / 2;
  const spec = {
    loop: { half: 0.16, rise: 0.3, r: 0.062 },
    grab: { half: 0.2, rise: 0.34, r: 0.07 },
    haul: { half: 0.3, rise: 0.26, r: 0.085 },
  }[kind];
  const h = new THREE.Mesh(
    tube(
      [
        [-spec.half - 0.13, top - 0.1, -0.1],
        [-spec.half, top + spec.rise, -0.02],
        [spec.half, top + spec.rise, -0.02],
        [spec.half + 0.13, top - 0.1, -0.1],
      ],
      spec.r
    ),
    mat
  );
  if (kind === "haul") h.scale.z = 0.6;
  h.castShadow = true;
  g.add(h);
}

/** Open-topped side pockets that break the silhouette. */
function packBottlePockets(g, { body, W, H, mesh = false }) {
  for (const side of [-1, 1]) {
    const p = new THREE.Mesh(
      loft([
        { y: -H * 0.33, w: 0.34, d: 0.6, r: 0.14 },
        { y: -H * 0.19, w: 0.42, d: 0.7, r: 0.18 },
        { y: -H * 0.03, w: 0.36, d: 0.62, r: 0.15 },
      ]),
      mesh
        ? new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(body).multiplyScalar(0.7),
            roughness: 0.97,
          })
        : material("fabric", body)
    );
    p.position.set(side * (W / 2 - 0.02), 0, 0.02);
    p.castShadow = p.receiveShadow = true;
    g.add(p);
  }
}

/** A row of webbing loops — the thing that says "this pack carries kit". */
function packDaisyChain(g, { body, H }) {
  const mat = material("webbing", body);
  for (let i = 0; i < 4; i++) {
    const y = -H * 0.2 + i * 0.3;
    for (const side of [-1, 1]) {
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.022, 8, 16), mat);
      loop.position.set(side * 0.44, y, 0.5);
      loop.rotation.x = Math.PI / 2;
      loop.castShadow = true;
      g.add(loop);
    }
  }
}

/** Side compression straps with buckles — travel packs only. */
function packCompression(g, { body, W, H, rows = [0.3] }) {
  const mat = material("webbing", body);
  for (const side of [-1, 1]) {
    for (const y of rows) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.085, 0.62), mat);
      s.position.set(side * (W / 2 - 0.05), H * y, 0.08);
      s.castShadow = true;
      g.add(s);
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.15, 0.07), material("hardware"));
      b.position.set(side * (W / 2 - 0.01), H * y, 0.4);
      b.castShadow = true;
      g.add(b);
    }
  }
}

/* ---- the six ---- */

/**
 * Preschool: nearly square, hugely radiused, one flap, ears. The flap is the
 * whole silhouette — it wraps the top third and hangs over the front, which is
 * what stops this reading as a shrunken rucksack.
 */
function packPreschool(g, { body, accent }) {
  const W = 1.95, D = 1.06, H = 2.05;

  const shell = new THREE.Mesh(
    loft(bagSections({ h: H, w: W, d: D, r: 0.5, bulge: 0.18, taper: 0.9, domeAt: 0.84 })),
    material("fabric", body)
  );
  shell.castShadow = shell.receiveShadow = true;
  g.add(shell);

  // Flap over the top and down the front.
  const flap = new THREE.Mesh(
    loft([
      { y: 0.1, w: W * 0.99, d: D * 1.02, r: 0.5 },
      { y: 0.5, w: W * 1.0, d: D * 1.02, r: 0.5 },
      { y: 0.78, w: W * 0.9, d: D * 0.9, r: 0.44 },
      { y: 0.92, w: W * 0.66, d: D * 0.66, r: 0.32 },
    ]),
    material("fabric", accent ?? body)
  );
  flap.castShadow = true;
  g.add(flap);

  // Buckle where the flap fastens.
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.19, 0.09), material("hardware"));
  buckle.position.set(0, 0.16, D / 2 + 0.09);
  buckle.castShadow = true;
  g.add(buckle);

  // One round patch pocket, low and central.
  const pocket = new THREE.Mesh(
    loft([
      { y: -0.72, w: 1.0, d: 0.34, r: 0.42 },
      { y: -0.5, w: 1.12, d: 0.4, r: 0.48 },
      { y: -0.2, w: 1.0, d: 0.34, r: 0.42 },
    ]),
    material("fabric", accent ?? body)
  );
  pocket.position.set(0, 0, D / 2 - 0.12);
  pocket.castShadow = true;
  g.add(pocket);

  // Ears. No face, no character licence — just two soft bumps that read young.
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 24, 20),
      material("fabric", accent ?? body)
    );
    ear.position.set(side * 0.66, H / 2 + 0.02, -0.08);
    ear.scale.set(0.86, 1.15, 0.58);
    ear.castShadow = true;
    g.add(ear);
  }

  packHarness(g, { body, H, radius: 0.175, spread: 0.5 });
  packHandle(g, { body, H, kind: "loop" });

  g.scale.setScalar(0.63);
}

/** Primary school: boxy-but-round, arched zip, big front pocket, bottle pockets. */
function packPrimary(g, { body, accent }) {
  const W = 1.8, D = 1.1, H = 2.45;

  const shell = new THREE.Mesh(
    loft(bagSections({ h: H, w: W, d: D, r: 0.38, bulge: 0.15, taper: 0.88, domeAt: 0.8 })),
    material("fabric", body)
  );
  shell.castShadow = shell.receiveShadow = true;
  g.add(shell);

  const pocket = new THREE.Mesh(
    loft(bagSections({ h: 1.15, w: 1.4, d: 0.5, r: 0.26, bulge: 0.22, domeAt: 0.88 })),
    material("fabric", accent ?? body)
  );
  pocket.position.set(0, -0.52, 0.42);
  pocket.castShadow = pocket.receiveShadow = true;
  g.add(pocket);

  addZip(g, [[-0.62, -0.28, 0.62], [0, -0.2, 0.72], [0.62, -0.28, 0.62]], body, 0.026);

  // Reflective strip — a real school-bag feature, and it catches the key light.
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(1.0, 0.09, 0.02),
    new THREE.MeshPhysicalMaterial({ color: new THREE.Color("#e8e4d8"), roughness: 0.35, metalness: 0.15 })
  );
  strip.position.set(0, -0.86, 0.66);
  g.add(strip);

  packBottlePockets(g, { body, W, H, mesh: true });
  addZip(g, [[-0.84, 0.66, 0.2], [-0.48, 1.06, 0.44], [0, 1.16, 0.52], [0.48, 1.06, 0.44], [0.84, 0.66, 0.2]], body, 0.032);
  packHarness(g, { body, H, radius: 0.135, spread: 0.6 });
  packHandle(g, { body, H, kind: "grab" });

  g.scale.setScalar(0.82);
}

/** Teen: taller, flatter face, one big panel pocket, a webbing band across it. */
function packTeen(g, { body, accent }) {
  const W = 1.74, D = 1.14, H = 2.72;

  const shell = new THREE.Mesh(
    loft(bagSections({ h: H, w: W, d: D, r: 0.3, bulge: 0.11, taper: 0.9, domeAt: 0.84 })),
    material("fabric", body)
  );
  shell.castShadow = shell.receiveShadow = true;
  g.add(shell);

  // Flat panel pocket — a plane, not a bubble. This is what separates a teen
  // pack from a primary one at a glance.
  const panel = new THREE.Mesh(
    loft([
      { y: -1.0, w: 1.44, d: 0.34, r: 0.2 },
      { y: -0.72, w: 1.5, d: 0.4, r: 0.22 },
      { y: 0.16, w: 1.5, d: 0.4, r: 0.22 },
      { y: 0.34, w: 1.42, d: 0.32, r: 0.19 },
    ]),
    material("fabric", accent ?? body)
  );
  panel.position.set(0, 0, D / 2 - 0.09);
  panel.castShadow = true;
  g.add(panel);

  addZip(g, [[-0.7, 0.28, 0.66], [0, 0.34, 0.72], [0.7, 0.28, 0.66]], accent ?? body, 0.026);

  // Webbing band across the panel.
  const band = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.11, 0.03), material("webbing", body));
  band.position.set(0, -0.46, 0.74);
  band.castShadow = true;
  g.add(band);

  // Small stash pocket at the top.
  const stash = new THREE.Mesh(
    loft([
      { y: 0.62, w: 1.05, d: 0.3, r: 0.16 },
      { y: 0.98, w: 1.0, d: 0.28, r: 0.15 },
    ]),
    material("fabric", accent ?? body)
  );
  stash.position.set(0, 0, D / 2 - 0.14);
  stash.castShadow = true;
  g.add(stash);

  packBottlePockets(g, { body, W, H });
  addZip(g, [[-0.82, 0.86, 0.24], [-0.46, 1.2, 0.46], [0, 1.3, 0.54], [0.46, 1.2, 0.46], [0.82, 0.86, 0.24]], body, 0.032);
  packHarness(g, { body, H, radius: 0.125, spread: 0.62 });
  packHandle(g, { body, H, kind: "grab" });

  g.scale.setScalar(0.92);
}

/** Campus: big, square-shouldered, two stacked pockets, daisy chain, haul handle. */
function packCampus(g, { body, accent }) {
  const W = 1.86, D = 1.3, H = 2.96;

  const shell = new THREE.Mesh(
    loft(bagSections({ h: H, w: W, d: D, r: 0.26, bulge: 0.08, taper: 0.93, domeAt: 0.9 })),
    material("fabric", body)
  );
  shell.castShadow = shell.receiveShadow = true;
  g.add(shell);

  // Two stacked front pockets, the lower one deeper.
  const lower = new THREE.Mesh(
    loft(bagSections({ h: 1.15, w: 1.5, d: 0.52, r: 0.2, bulge: 0.16, domeAt: 0.9 })),
    material("fabric", accent ?? body)
  );
  lower.position.set(0, -0.78, 0.48);
  lower.castShadow = true;
  g.add(lower);

  const upper = new THREE.Mesh(
    loft([
      { y: -0.06, w: 1.44, d: 0.36, r: 0.18 },
      { y: 0.2, w: 1.48, d: 0.4, r: 0.19 },
      { y: 0.78, w: 1.44, d: 0.36, r: 0.18 },
    ]),
    material("fabric", body)
  );
  upper.position.set(0, 0, D / 2 - 0.1);
  upper.castShadow = true;
  g.add(upper);

  addZip(g, [[-0.7, 0.72, 0.66], [0, 0.78, 0.72], [0.7, 0.72, 0.66]], accent ?? body, 0.026);
  addZip(g, [[-0.72, -0.34, 0.72], [0, -0.26, 0.8], [0.72, -0.34, 0.72]], body, 0.028);

  packDaisyChain(g, { body, H });
  packBottlePockets(g, { body, W, H });
  addZip(g, [[-0.88, 1.06, 0.3], [-0.5, 1.36, 0.5], [0, 1.44, 0.58], [0.5, 1.36, 0.5], [0.88, 1.06, 0.3]], body, 0.034);
  packHarness(g, { body, H, radius: 0.145, spread: 0.64 });
  packHandle(g, { body, H, kind: "haul" });

  // Sternum strap across the harness.
  const sternum = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.07, 0.06), material("webbing", body));
  sternum.position.set(0, 0.5, -0.72);
  g.add(sternum);

  g.scale.setScalar(1.0);
}

/**
 * Commuter: the restrained one. Slim depth, flat face, no patch pockets and no
 * bottle pockets — the whole point is that it has no bulges. Its only relief is
 * a single vertical zip and a leather grab handle.
 */
function packCommuter(g, { body, accent }) {
  const W = 1.7, D = 0.86, H = 2.78;

  const shell = new THREE.Mesh(
    loft(bagSections({ h: H, w: W, d: D, r: 0.2, bulge: 0.05, taper: 0.95, domeAt: 0.9 })),
    material("fabric", body)
  );
  shell.castShadow = shell.receiveShadow = true;
  g.add(shell);

  // One vertical zip down the face. Nothing else on the front.
  addZip(g, [[0.42, -1.24, 0.3], [0.47, -0.4, 0.44], [0.47, 0.5, 0.44], [0.42, 1.22, 0.28]], accent ?? body, 0.03);
  const pull = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.02), material("hardware"));
  pull.position.set(0.47, 1.0, 0.4);
  pull.castShadow = true;
  g.add(pull);

  // A single seam line that gives the flat face something to catch light on.
  const seam = new THREE.Mesh(
    tube([[-W / 2 + 0.1, 0.5, 0.36], [0, 0.56, 0.45], [W / 2 - 0.1, 0.5, 0.36]], 0.012),
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(body).lerp(new THREE.Color("#ffffff"), 0.25),
      roughness: 0.9,
    })
  );
  g.add(seam);

  // Luggage passthrough on the back panel.
  const pass = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.05), material("fabric", body));
  pass.position.set(0, -0.5, -D / 2 - 0.01);
  g.add(pass);

  addZip(g, [[-0.8, 0.98, 0.16], [-0.44, 1.22, 0.32], [0, 1.3, 0.38], [0.44, 1.22, 0.32], [0.8, 0.98, 0.16]], body, 0.028);

  // Leather handle rather than webbing — the one soft luxury on the object.
  const handle = new THREE.Mesh(
    tube([[-0.3, H / 2 - 0.12, -0.06], [-0.17, H / 2 + 0.2, 0], [0.17, H / 2 + 0.2, 0], [0.3, H / 2 - 0.12, -0.06]], 0.058),
    material("leather", accent ?? body)
  );
  handle.castShadow = true;
  g.add(handle);

  packHarness(g, { body, H, radius: 0.115, spread: 0.56, flat: true });

  g.scale.setScalar(0.96);
}

/** Travel: a squared box. Perimeter clamshell zip, compression, hip belt. */
function packTravel(g, { body, accent }) {
  const W = 2.0, D = 1.46, H = 3.1;

  const shell = new THREE.Mesh(
    loft(bagSections({ h: H, w: W, d: D, r: 0.18, bulge: 0.03, taper: 0.97, domeAt: 0.95 })),
    material("fabric", body)
  );
  shell.castShadow = shell.receiveShadow = true;
  g.add(shell);

  // The clamshell zip runs the whole perimeter of the face — the single clearest
  // signal that this pack opens flat like a suitcase.
  addZip(
    g,
    [
      [-W / 2 + 0.14, -H / 2 + 0.3, D / 2 - 0.04],
      [-W / 2 + 0.1, H / 2 - 0.42, D / 2 - 0.02],
      [0, H / 2 - 0.22, D / 2 + 0.02],
      [W / 2 - 0.1, H / 2 - 0.42, D / 2 - 0.02],
      [W / 2 - 0.14, -H / 2 + 0.3, D / 2 - 0.04],
    ],
    accent ?? body,
    0.034
  );

  // A flat document pocket, stitched not bulging.
  const doc = new THREE.Mesh(
    loft([
      { y: -0.7, w: 1.55, d: 0.24, r: 0.14 },
      { y: 0.4, w: 1.55, d: 0.24, r: 0.14 },
    ]),
    material("fabric", accent ?? body)
  );
  doc.position.set(0, 0, D / 2 - 0.05);
  doc.castShadow = true;
  g.add(doc);

  packCompression(g, { body, W, H, rows: [0.22, -0.12] });
  packDaisyChain(g, { body, H });

  // Hip belt wings.
  for (const side of [-1, 1]) {
    const wing = new THREE.Mesh(
      loft([
        { y: -0.16, w: 0.5, d: 0.42, r: 0.16 },
        { y: 0.16, w: 0.56, d: 0.46, r: 0.18 },
      ]),
      material("webbing", body)
    );
    wing.position.set(side * (W / 2 + 0.1), -H / 2 + 0.5, -0.34);
    wing.castShadow = true;
    g.add(wing);
  }

  packHarness(g, { body, H, radius: 0.16, spread: 0.66 });
  packHandle(g, { body, H, kind: "haul" });

  // Side haul handle — you carry this one like a duffle half the time.
  const sideHandle = new THREE.Mesh(
    tube([[W / 2 - 0.02, 0.34, -0.16], [W / 2 + 0.22, 0.34, 0], [W / 2 - 0.02, 0.34, 0.16]], 0.075),
    material("webbing", body)
  );
  sideHandle.castShadow = true;
  g.add(sideHandle);

  g.scale.setScalar(1.06);
}

/**
 * Laptop pack: the commuter's structured cousin. Same restraint, but it holds
 * its shape when empty, and it wears its one job on the outside — a horizontal
 * side zip that opens straight onto the laptop without unpacking the bag.
 */
function packLaptop(g, { body, accent }) {
  const W = 1.76, D = 1.0, H = 2.8;

  const shell = new THREE.Mesh(
    loft(bagSections({ h: H, w: W, d: D, r: 0.16, bulge: 0.04, taper: 0.96, domeAt: 0.93 })),
    material("fabric", body)
  );
  shell.castShadow = shell.receiveShadow = true;
  g.add(shell);

  // Side-access laptop zip — the feature that names the product.
  addZip(
    g,
    [
      [W / 2 - 0.02, 0.98, -D / 2 + 0.18],
      [W / 2 + 0.03, 0.94, 0],
      [W / 2 - 0.02, 0.98, D / 2 - 0.18],
    ],
    accent ?? body,
    0.028
  );

  // Flat slot pocket under a magnetic flap — a crease, not a bulge.
  const flap = new THREE.Mesh(
    loft([
      { y: 0.1, w: 1.5, d: 0.2, r: 0.1 },
      { y: 0.52, w: 1.52, d: 0.22, r: 0.11 },
      { y: 0.62, w: 1.44, d: 0.18, r: 0.09 },
    ]),
    material("fabric", accent ?? body)
  );
  flap.position.set(0, 0, D / 2 - 0.05);
  flap.castShadow = true;
  g.add(flap);

  const slot = new THREE.Mesh(
    loft([
      { y: -0.72, w: 1.5, d: 0.2, r: 0.1 },
      { y: 0.08, w: 1.5, d: 0.2, r: 0.1 },
    ]),
    material("fabric", body)
  );
  slot.position.set(0, 0, D / 2 - 0.05);
  slot.castShadow = true;
  g.add(slot);

  // Quilted back panel — four channels, which is what a suspended sleeve looks
  // like from behind and the only place this pack shows any texture.
  for (let i = 0; i < 4; i++) {
    const pad = new THREE.Mesh(
      loft([
        { y: -0.9 + i * 0.52, w: 1.44, d: 0.14, r: 0.07 },
        { y: -0.58 + i * 0.52, w: 1.44, d: 0.14, r: 0.07 },
      ]),
      material("fabric", body)
    );
    pad.position.set(0, 0, -D / 2 - 0.02);
    pad.castShadow = true;
    g.add(pad);
  }

  addZip(
    g,
    [[-0.84, 1.0, 0.2], [-0.46, 1.26, 0.38], [0, 1.34, 0.44], [0.46, 1.26, 0.38], [0.84, 1.0, 0.2]],
    body,
    0.03
  );

  packHarness(g, { body, H, radius: 0.13, spread: 0.6 });
  packHandle(g, { body, H, kind: "haul" });

  g.scale.setScalar(0.98);
}

const PACK_ARCHETYPES = {
  preschool: packPreschool,
  primary: packPrimary,
  teen: packTeen,
  campus: packCampus,
  commuter: packCommuter,
  laptop: packLaptop,
  travel: packTravel,
};

function backpack(colours, opts = {}) {
  const g = new THREE.Group();
  const build = PACK_ARCHETYPES[opts.archetype] ?? PACK_ARCHETYPES.primary;
  build(g, colours);
  return g;
}

function wallet({ body, accent }, opts = {}) {
  const g = new THREE.Group();
  const leather = material("leather", body);

  const W = 2.0;   // across the fold
  const T = 0.34;  // thickness when closed
  const Dp = 1.72; // top to bottom

  // One closed slab, softly pillowed — a wallet is never a sharp box.
  const slab = new THREE.Mesh(
    loft(
      [
        { y: -T / 2, w: W * 0.97, d: Dp * 0.97, r: 0.12 },
        { y: -T / 4, w: W, d: Dp, r: 0.14 },
        { y: T / 4, w: W, d: Dp, r: 0.14 },
        { y: T / 2, w: W * 0.97, d: Dp * 0.97, r: 0.12 },
      ],
      72
    ),
    leather
  );
  slab.castShadow = slab.receiveShadow = true;
  g.add(slab);

  // The spine: a rounded ridge down the fold, slightly proud.
  const spine = new THREE.Mesh(
    new THREE.CylinderGeometry(T / 2 + 0.005, T / 2 + 0.005, Dp * 0.99, 40, 1, false, 0, Math.PI),
    leather
  );
  spine.rotation.x = Math.PI / 2;
  spine.rotation.y = Math.PI / 2;
  spine.position.x = -W / 2 + 0.005;
  spine.castShadow = true;
  g.add(spine);

  // The opening edge, where cards show.
  const cardMat = material("plastic", accent ?? "#c9a227");
  for (let i = 0; i < 3; i++) {
    const card = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.02, 0.66), cardMat);
    card.position.set(0.34, T / 2 - 0.03 - i * 0.035, 0.3 - i * 0.14);
    card.rotation.y = 0.03;
    card.castShadow = true;
    g.add(card);
  }

  // Saddle stitching around the top face.
  const stitchMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(body).lerp(new THREE.Color("#ffffff"), 0.45),
    roughness: 0.9,
  });
  const inset = 0.1;
  const y = T / 2 + 0.004;
  const stitch = new THREE.Mesh(
    tube(
      [
        [-W / 2 + inset, y, -Dp / 2 + inset],
        [W / 2 - inset, y, -Dp / 2 + inset],
        [W / 2 - inset, y, Dp / 2 - inset],
        [-W / 2 + inset, y, Dp / 2 - inset],
        [-W / 2 + inset, y, -Dp / 2 + inset],
      ],
      0.012,
      160,
      6
    ),
    stitchMat
  );
  g.add(stitch);

  const tab = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.016, 0.12),
    new THREE.MeshPhysicalMaterial({ color: new THREE.Color("#12161c"), roughness: 0.7 })
  );
  tab.position.set(-0.42, y + 0.006, 0.0);
  g.add(tab);

  if (opts.small) g.scale.setScalar(0.78);
  g.scale.multiplyScalar(1.15);
  return g;
}

/* ================================================================== */
/* bags carried by hand, shoulder or across the body                   */
/* ================================================================== */

/**
 * SIX BAGS, NOT ONE BAG SIX TIMES.
 *
 * The old handbag() took no options at all — it built one structured twin-handle
 * tote and every product pointed at it got that. A sling, an open market tote, a
 * changing bag and a crossbody all rendered as the same object, so the picture
 * contradicted the product name on four of six.
 *
 * These forms differ in the three things a shopper actually reads: the outline,
 * how it is carried, and whether it is open or closed at the top. A market tote
 * has no lid and no clasp — its open mouth IS the silhouette. A sling is a flat-
 * backed crescent. A changing bag is a wide soft box with a pram strap.
 */
const HANDBAG_FORMS = {
  tote: {
    rings: [
      { y: -1.0, w: 1.5, d: 0.72, r: 0.16 },
      { y: -0.9, w: 1.62, d: 0.8, r: 0.18 },
      { y: -0.4, w: 1.78, d: 0.88, r: 0.2 },
      { y: 0.2, w: 1.9, d: 0.92, r: 0.2 },
      { y: 0.78, w: 1.96, d: 0.9, r: 0.18 },
      { y: 0.86, w: 1.9, d: 0.84, r: 0.16 },
    ],
    surface: "leather",
    structure: 0.5,
    carry: "twin",
    clasp: true,
    feet: true,
    panel: true,
    scale: 1.05,
  },
  shoulder: {
    rings: [
      { y: -0.72, w: 1.28, d: 0.6, r: 0.24 },
      { y: -0.5, w: 1.44, d: 0.68, r: 0.28 },
      { y: 0.0, w: 1.56, d: 0.74, r: 0.3 },
      { y: 0.46, w: 1.5, d: 0.68, r: 0.28 },
      { y: 0.62, w: 1.36, d: 0.58, r: 0.24 },
    ],
    surface: "leather",
    structure: 0.15,
    carry: "shoulder",
    clasp: true,
    feet: false,
    panel: false,
    flap: 0.34,
    scale: 1.0,
  },
  market: {
    // Straight-sided, open-mouthed, no dome. domeAt 0.99 keeps the top square.
    rings: [
      { y: -1.24, w: 1.9, d: 0.7, r: 0.1 },
      { y: -1.1, w: 2.0, d: 0.76, r: 0.11 },
      { y: 0.0, w: 2.06, d: 0.78, r: 0.11 },
      { y: 1.06, w: 2.02, d: 0.76, r: 0.11 },
      { y: 1.2, w: 1.98, d: 0.74, r: 0.1 },
    ],
    surface: "canvas",
    structure: 0,
    carry: "flat",
    clasp: false,
    feet: false,
    panel: false,
    openTop: true,
    scale: 1.0,
  },
  sling: {
    // A crescent: flat against the back, bowed at the front.
    rings: [
      { y: -0.5, w: 1.2, d: 0.4, r: 0.2, cz: 0.05 },
      { y: -0.26, w: 1.54, d: 0.5, r: 0.24, cz: 0.09 },
      { y: 0.06, w: 1.66, d: 0.54, r: 0.26, cz: 0.1 },
      { y: 0.34, w: 1.5, d: 0.46, r: 0.22, cz: 0.06 },
      { y: 0.48, w: 1.24, d: 0.36, r: 0.17, cz: 0.02 },
    ],
    surface: "fabric",
    structure: 0,
    carry: "cross",
    clasp: false,
    feet: false,
    panel: false,
    zipTop: true,
    scale: 1.0,
  },
  changing: {
    rings: [
      { y: -0.9, w: 1.82, d: 0.9, r: 0.16 },
      { y: -0.76, w: 1.96, d: 1.0, r: 0.18 },
      { y: -0.1, w: 2.04, d: 1.06, r: 0.18 },
      { y: 0.62, w: 2.0, d: 1.02, r: 0.17 },
      { y: 0.78, w: 1.9, d: 0.94, r: 0.15 },
    ],
    surface: "coatedCanvas",
    structure: 0.35,
    carry: "twinPlusStrap",
    clasp: false,
    feet: true,
    panel: false,
    zipTop: true,
    sidePocket: true,
    pramClips: true,
    scale: 1.0,
  },
  crossbody: {
    rings: [
      { y: -0.44, w: 1.02, d: 0.34, r: 0.12 },
      { y: -0.3, w: 1.1, d: 0.4, r: 0.14 },
      { y: 0.16, w: 1.12, d: 0.42, r: 0.14 },
      { y: 0.34, w: 1.08, d: 0.38, r: 0.12 },
    ],
    surface: "leather",
    structure: 0.7,
    carry: "cross",
    clasp: true,
    feet: false,
    panel: true,
    flap: 0.42,
    scale: 1.0,
  },
};

/** A flat webbing/leather strap between two points — shoulder and crossbody. */
function bagStrap(g, mat, { from, to, arc = 1.5, width = 0.075, flat = true }) {
  const mid = [(from[0] + to[0]) / 2, Math.max(from[1], to[1]) + arc, (from[2] + to[2]) / 2 - 0.1];
  const s = new THREE.Mesh(tube([from, mid, to], width, 72, flat ? 6 : 12), mat);
  if (flat) s.scale.z = 0.5;
  s.castShadow = true;
  g.add(s);
}

/** Two short top handles. `flat` gives a market tote its webbing tape handles. */
function bagTwinHandles(g, mat, { top, spread = 0.52, rise = 0.58, r = 0.055, flat = false }) {
  for (const side of [-1, 1]) {
    const h = new THREE.Mesh(
      tube(
        [
          [side * spread, top, 0.24],
          [side * (spread * 0.8), top + rise, 0.1],
          [side * (spread * 0.62), top + rise * 1.18, 0.04],
        ],
        r,
        64,
        flat ? 6 : 12
      ),
      mat
    );
    if (flat) h.scale.z = 0.45;
    h.castShadow = true;
    g.add(h);
  }
}

function handbag({ body, accent }, opts = {}) {
  const g = new THREE.Group();
  const F = HANDBAG_FORMS[opts.form] ?? HANDBAG_FORMS.tote;
  const surface = material(F.surface, body);
  const trim = material(F.surface === "canvas" ? "leather" : F.surface, accent ?? body);

  const shell = shellMesh(F.rings, surface, { structure: F.structure });
  g.add(shell);

  const top = F.rings[F.rings.length - 1].y;
  const topW = F.rings[F.rings.length - 1].w;

  /* ---- how it is carried ---- */
  if (F.carry === "twin" || F.carry === "twinPlusStrap") {
    bagTwinHandles(g, trim, { top, spread: topW * 0.27 });
  }
  if (F.carry === "flat") {
    bagTwinHandles(g, trim, { top, spread: topW * 0.3, rise: 0.72, r: 0.07, flat: true });
  }
  if (F.carry === "shoulder") {
    bagStrap(g, trim, {
      from: [-topW / 2 + 0.06, top - 0.04, 0],
      to: [topW / 2 - 0.06, top - 0.04, 0],
      arc: 1.15,
      width: 0.07,
    });
  }
  if (F.carry === "cross" || F.carry === "twinPlusStrap") {
    // A long strap that leaves the frame — a crossbody is worn, not held, and
    // the strap running off the top of the shot is what says so.
    bagStrap(g, material("webbing", accent ?? body), {
      from: [-topW / 2 + 0.04, top - 0.06, -0.04],
      to: [topW / 2 - 0.04, top - 0.06, -0.04],
      arc: F.carry === "cross" ? 1.9 : 1.35,
      width: 0.055,
    });
  }

  /* ---- how it closes ---- */
  if (F.flap) {
    const flap = new THREE.Mesh(
      loft([
        { y: top - 0.02, w: topW * 1.01, d: F.rings[F.rings.length - 1].d * 1.02, r: 0.16 },
        { y: top - F.flap * 0.35, w: topW * 1.0, d: F.rings[F.rings.length - 1].d * 1.01, r: 0.15 },
        { y: top - F.flap, w: topW * 0.94, d: F.rings[F.rings.length - 1].d * 0.5, r: 0.12 },
      ]),
      trim
    );
    // Sit the flap over the front face only.
    flap.position.z = 0.06;
    flap.castShadow = true;
    g.add(flap);
  }
  if (F.zipTop) {
    addZip(
      g,
      [
        [-topW / 2 + 0.1, top - 0.02, 0],
        [0, top + 0.03, 0],
        [topW / 2 - 0.1, top - 0.02, 0],
      ],
      accent ?? body,
      0.03
    );
  }
  if (F.clasp) {
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.09), material("hardware"));
    clasp.position.set(0, top - (F.flap ? F.flap : 0.04), F.rings[F.rings.length - 1].d / 2 + 0.06);
    clasp.castShadow = true;
    g.add(clasp);
  }

  /* ---- surface parts ---- */
  if (F.panel) {
    const mid = F.rings[Math.floor(F.rings.length / 2)];
    const panel = new THREE.Mesh(
      loft([
        { y: mid.y - 0.42, w: mid.w * 0.74, d: 0.16, r: 0.12 },
        { y: mid.y + 0.2, w: mid.w * 0.78, d: 0.18, r: 0.13 },
      ]),
      material("leather", accent ?? body)
    );
    panel.position.set(0, 0, mid.d / 2 + 0.02);
    panel.castShadow = true;
    g.add(panel);
  }
  if (F.sidePocket) {
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(
        loft([
          { y: -0.5, w: 0.34, d: 0.6, r: 0.14 },
          { y: 0.1, w: 0.4, d: 0.68, r: 0.17 },
        ]),
        surface
      );
      p.position.set(side * (F.rings[2].w / 2 - 0.02), 0, 0);
      p.castShadow = true;
      g.add(p);
    }
  }
  if (F.pramClips) {
    for (const side of [-1, 1]) {
      const clip = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.028, 8, 18), material("hardware"));
      clip.position.set(side * 0.5, top + 0.16, -0.1);
      clip.rotation.y = Math.PI / 2;
      clip.castShadow = true;
      g.add(clip);
    }
  }
  if (F.feet) {
    const base = F.rings[0];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const foot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), material("hardware"));
        foot.position.set(sx * (base.w / 2 - 0.14), base.y - 0.02, sz * (base.d / 2 - 0.1));
        g.add(foot);
      }
    }
  }

  g.scale.setScalar(F.scale);
  return g;
}


function bottle({ body, accent }, opts = {}) {
  const g = new THREE.Group();

  // A lathe is exactly the right tool: one profile, revolved. The shoulder is
  // short and the neck wide — a long tapered neck is what made this look like
  // a wine bottle on the first pass.
  const profile = [];
  const push = (x, y) => profile.push(new THREE.Vector2(x, y));
  push(0, -1.5);
  push(0.36, -1.5);
  push(0.42, -1.42);
  push(0.42, 0.92);      // straight sided almost to the top
  push(0.415, 1.02);
  push(0.36, 1.14);      // short shoulder
  push(0.3, 1.2);
  push(0.3, 1.3);        // wide neck
  push(0, 1.3);

  const shell = new THREE.Mesh(new THREE.LatheGeometry(profile, 128), material("steel", body));
  shell.castShadow = shell.receiveShadow = true;
  g.add(shell);

  const capCol = opts.capColor ?? "#2b3440";

  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.33, 0.4, 64),
    material("plastic", capCol)
  );
  cap.position.y = 1.44;
  cap.castShadow = true;
  g.add(cap);

  const capTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.34, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2),
    material("plastic", capCol)
  );
  capTop.position.y = 1.64;
  capTop.scale.y = 0.42;
  capTop.castShadow = true;
  g.add(capTop);

  // Grip ridges.
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const rid = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, 0.3, 0.03),
      material("plastic", capCol)
    );
    rid.position.set(Math.cos(a) * 0.335, 1.44, Math.sin(a) * 0.335);
    rid.rotation.y = -a;
    g.add(rid);
  }

  // Carry loop.
  const loop = new THREE.Mesh(
    new THREE.TorusGeometry(0.13, 0.028, 12, 40, Math.PI),
    material("hardware")
  );
  loop.position.set(0.3, 1.62, 0);
  loop.rotation.y = Math.PI / 2;
  loop.castShadow = true;
  g.add(loop);

  // Printed band, slightly proud of the shell.
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.428, 0.428, 0.66, 128, 1, true),
    material("plastic", accent ?? "#e4674f")
  );
  band.position.y = -0.2;
  g.add(band);

  const tab = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.1, 0.02),
    new THREE.MeshPhysicalMaterial({ color: new THREE.Color("#12161c"), roughness: 0.7 })
  );
  tab.position.set(0, -0.2, 0.44);
  g.add(tab);

  g.scale.setScalar(1.1);
  return g;
}


/** Soft-sided insulated box: a squat loft with a lid seam and a top handle. */
function lunchbox({ body, accent }, opts = {}) {
  const g = new THREE.Group();
  const shellMat = material("fabric", body);

  const W = 2.1, D = 1.5, H = 1.55;

  const shell = new THREE.Mesh(
    loft([
      { y: -H / 2, w: W * 0.93, d: D * 0.93, r: 0.2 },
      { y: -H / 2 + 0.12, w: W, d: D, r: 0.24 },
      { y: 0, w: W * 1.02, d: D * 1.02, r: 0.26 },
      { y: H / 2 - 0.12, w: W, d: D, r: 0.24 },
      { y: H / 2, w: W * 0.93, d: D * 0.93, r: 0.2 },
    ]),
    shellMat
  );
  shell.castShadow = shell.receiveShadow = true;
  g.add(shell);

  // Lid seam, running the full perimeter — the detail that says "this opens".
  addZip(
    g,
    [
      [-W / 2 - 0.02, 0.3, 0],
      [-W / 4, 0.32, D / 2 + 0.02],
      [W / 4, 0.32, D / 2 + 0.02],
      [W / 2 + 0.02, 0.3, 0],
    ],
    body,
    0.03
  );

  // Front panel in the accent.
  const panel = new THREE.Mesh(
    loft([
      { y: -0.5, w: 1.5, d: 0.12, r: 0.12 },
      { y: 0.08, w: 1.56, d: 0.14, r: 0.13 },
    ]),
    material("fabric", accent ?? body)
  );
  panel.position.set(0, -0.15, D / 2 - 0.02);
  panel.castShadow = true;
  g.add(panel);

  // Top grab handle.
  const handle = new THREE.Mesh(
    tube(
      [
        [-0.34, H / 2 - 0.04, 0],
        [-0.2, H / 2 + 0.34, 0],
        [0.2, H / 2 + 0.34, 0],
        [0.34, H / 2 - 0.04, 0],
      ],
      0.06
    ),
    material("webbing", body)
  );
  handle.castShadow = true;
  g.add(handle);

  const tab = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.1, 0.02),
    new THREE.MeshPhysicalMaterial({ color: new THREE.Color("#12161c"), roughness: 0.75 })
  );
  tab.position.set(0, -0.15, D / 2 + 0.1);
  g.add(tab);

  if (opts.small) g.scale.setScalar(0.85);
  return g;
}

/** Laptop bag / briefcase: a flat slab with a flap, clasps and a handle. */
function briefcase({ body, accent }, opts = {}) {
  const g = new THREE.Group();
  const leather = material("leather", body);

  const W = 2.5, D = 0.8, H = 1.85;

  const shell = new THREE.Mesh(
    loft([
      { y: -H / 2, w: W * 0.96, d: D * 0.9, r: 0.12 },
      { y: -H / 2 + 0.1, w: W, d: D, r: 0.14 },
      { y: 0.2, w: W, d: D * 1.04, r: 0.15 },
      { y: H / 2 - 0.08, w: W * 0.99, d: D, r: 0.14 },
      { y: H / 2, w: W * 0.96, d: D * 0.92, r: 0.12 },
    ]),
    leather
  );
  shell.castShadow = shell.receiveShadow = true;
  g.add(shell);

  // Flap over the front, proud enough to cast its own shadow line.
  const flap = new THREE.Mesh(
    loft([
      { y: -0.02, w: W * 1.01, d: D * 1.08, r: 0.15 },
      { y: 0.62, w: W * 1.01, d: D * 1.08, r: 0.15 },
      { y: 0.7, w: W * 0.97, d: D * 1.02, r: 0.13 },
    ]),
    material("leather", accent && accent !== body ? body : body)
  );
  flap.position.y = 0.16;
  flap.castShadow = true;
  g.add(flap);

  // Twin clasps.
  for (const side of [-1, 1]) {
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.28, 0.1), material("hardware"));
    clasp.position.set(side * 0.62, 0.06, D / 2 + 0.04);
    clasp.castShadow = true;
    g.add(clasp);
  }

  // Top handle.
  const handle = new THREE.Mesh(
    tube(
      [
        [-0.38, H / 2 - 0.02, 0],
        [-0.24, H / 2 + 0.4, 0],
        [0.24, H / 2 + 0.4, 0],
        [0.38, H / 2 - 0.02, 0],
      ],
      0.055
    ),
    leather
  );
  handle.castShadow = true;
  g.add(handle);

  // Shoulder strap, hanging off one side.
  const strap = new THREE.Mesh(
    tube(
      [
        [-W / 2 - 0.02, 0.5, 0],
        [-W / 2 - 0.42, -0.2, 0.1],
        [-W / 2 - 0.3, -0.9, 0.05],
      ],
      0.05
    ),
    material("webbing", body)
  );
  strap.castShadow = true;
  g.add(strap);

  const tab = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.1, 0.02),
    new THREE.MeshPhysicalMaterial({ color: new THREE.Color("#12161c"), roughness: 0.75 })
  );
  tab.position.set(0, 0.34, D / 2 + 0.1);
  g.add(tab);

  if (opts.small) g.scale.setScalar(0.88);
  return g;
}

/** Flat hinged case: geometry boxes and pencil cases. */
function flatcase({ body, accent }, opts = {}) {
  const g = new THREE.Group();
  const shellMat = material("plastic", body);

  const W = 2.4, D = 1.05, T = 0.42;

  const shell = new THREE.Mesh(
    loft([
      { y: -T / 2, w: W * 0.96, d: D * 0.94, r: 0.1 },
      { y: -T / 4, w: W, d: D, r: 0.12 },
      { y: T / 4, w: W, d: D, r: 0.12 },
      { y: T / 2, w: W * 0.96, d: D * 0.94, r: 0.1 },
    ]),
    shellMat
  );
  shell.castShadow = shell.receiveShadow = true;
  g.add(shell);

  // Hinge seam around the middle.
  const seam = new THREE.Mesh(
    loft([
      { y: -0.012, w: W * 1.004, d: D * 1.006, r: 0.12 },
      { y: 0.012, w: W * 1.004, d: D * 1.006, r: 0.12 },
    ]),
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(body).multiplyScalar(0.55),
      roughness: 0.7,
    })
  );
  g.add(seam);

  // Latch.
  const latch = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.08), material("hardware"));
  latch.position.set(0, 0, D / 2 + 0.02);
  latch.castShadow = true;
  g.add(latch);

  // Printed lid panel.
  const panel = new THREE.Mesh(
    new THREE.BoxGeometry(W * 0.72, 0.012, D * 0.5),
    material("plastic", accent ?? body)
  );
  panel.position.set(0, T / 2 + 0.004, 0);
  g.add(panel);

  const tab = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.014, 0.1),
    new THREE.MeshPhysicalMaterial({ color: new THREE.Color("#12161c"), roughness: 0.7 })
  );
  tab.position.set(0, T / 2 + 0.012, 0);
  g.add(tab);

  if (opts.small) g.scale.setScalar(0.8);
  return g;
}


/** Duffle: a horizontal capsule with a full-length zip and twin grab handles. */
function duffle({ body, accent }, opts = {}) {
  const g = new THREE.Group();
  const fab = material("fabric", body);

  // Lofted upright, then laid on its side — the loft always stacks along Y.
  const barrel = new THREE.Mesh(
    loft([
      { y: -1.5, w: 0.6, d: 1.1, r: 0.28 },
      { y: -1.35, w: 1.15, d: 1.3, r: 0.42 },
      { y: -0.7, w: 1.42, d: 1.42, r: 0.55 },
      { y: 0.7, w: 1.42, d: 1.42, r: 0.55 },
      { y: 1.35, w: 1.15, d: 1.3, r: 0.42 },
      { y: 1.5, w: 0.6, d: 1.1, r: 0.28 },
    ]),
    fab
  );
  barrel.rotation.z = Math.PI / 2;
  barrel.castShadow = barrel.receiveShadow = true;
  g.add(barrel);

  // Full-length zip along the top.
  addZip(
    g,
    [
      [-1.34, 0.62, 0.1],
      [-0.6, 0.72, 0.14],
      [0.6, 0.72, 0.14],
      [1.34, 0.62, 0.1],
    ],
    body,
    0.034
  );

  // Twin handles meeting in a grip wrap.
  const web = material("webbing", body);
  for (const side of [-1, 1]) {
    const h = new THREE.Mesh(
      tube(
        [
          [side * 0.5, 0.6, 0.5],
          [side * 0.42, 1.15, 0.2],
          [side * 0.06, 1.24, 0.08],
        ],
        0.055
      ),
      web
    );
    h.castShadow = true;
    g.add(h);
  }
  const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.42, 24), material("leather", body));
  wrap.rotation.z = Math.PI / 2;
  wrap.position.set(0, 1.24, 0.08);
  wrap.castShadow = true;
  g.add(wrap);

  // Shoulder strap slung across.
  const strap = new THREE.Mesh(
    tube(
      [
        [-1.26, 0.2, 0.3],
        [-1.5, -0.5, 0.5],
        [-1.3, -1.0, 0.4],
      ],
      0.05
    ),
    web
  );
  strap.castShadow = true;
  g.add(strap);

  // End pocket in the accent.
  const pocket = new THREE.Mesh(
    loft([
      { y: -0.4, w: 0.9, d: 0.12, r: 0.14 },
      { y: 0.3, w: 0.94, d: 0.13, r: 0.15 },
    ]),
    material("fabric", accent ?? body)
  );
  pocket.position.set(0.1, -0.15, 0.68);
  pocket.castShadow = true;
  g.add(pocket);

  const tab = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, 0.1, 0.02),
    new THREE.MeshPhysicalMaterial({ color: new THREE.Color("#12161c"), roughness: 0.75 })
  );
  tab.position.set(0.1, -0.15, 0.76);
  g.add(tab);

  if (opts.small) g.scale.setScalar(0.86);
  return g;
}


/** Tumbler: tapered so it drops into a cup holder, with a sealing lid. */
function tumbler({ body, accent }, opts = {}) {
  const g = new THREE.Group();

  // Wider at the lip than the base — that taper is the whole point of a
  // tumbler, and it is what a straight-sided bottle profile gets wrong.
  const profile = [];
  const push = (x, y) => profile.push(new THREE.Vector2(x, y));
  push(0, -1.2);
  push(0.34, -1.2);
  push(0.38, -1.12);
  push(0.46, 0.6);
  push(0.48, 0.92);
  push(0.48, 1.0);
  push(0, 1.0);

  const shell = new THREE.Mesh(new THREE.LatheGeometry(profile, 128), material("steel", body));
  shell.castShadow = shell.receiveShadow = true;
  g.add(shell);

  const capCol = opts.capColor ?? "#2b3440";

  // A lid that overhangs the lip, so it reads as sealing rather than resting.
  const lid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.51, 0.5, 0.26, 96),
    material("plastic", capCol)
  );
  lid.position.y = 1.1;
  lid.castShadow = true;
  g.add(lid);

  const lidTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.51, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2),
    material("plastic", capCol)
  );
  lidTop.position.y = 1.23;
  lidTop.scale.y = 0.3;
  lidTop.castShadow = true;
  g.add(lidTop);

  // Sip opening.
  const sip = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.07, 0.12, 8, 20),
    material("plastic", capCol)
  );
  sip.rotation.z = Math.PI / 2;
  sip.position.set(0.2, 1.3, 0);
  g.add(sip);

  if (opts.handles) {
    // Toddler version: two chunky handles.
    for (const side of [-1, 1]) {
      const h = new THREE.Mesh(
        new THREE.TorusGeometry(0.3, 0.075, 14, 40, Math.PI),
        material("plastic", accent ?? capCol)
      );
      h.position.set(side * 0.4, 0.05, 0);
      h.rotation.z = side * -Math.PI / 2;
      h.castShadow = true;
      g.add(h);
    }
  } else {
    // Grip band around the middle.
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.455, 0.43, 0.5, 128, 1, true),
      material("plastic", accent ?? "#2b3440")
    );
    band.position.y = -0.2;
    g.add(band);
  }

  const tab = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.09, 0.02),
    new THREE.MeshPhysicalMaterial({ color: new THREE.Color("#12161c"), roughness: 0.7 })
  );
  tab.position.set(0, -0.2, 0.47);
  g.add(tab);

  g.scale.setScalar(opts.small ? 0.9 : 1.15);
  return g;
}

/** Soft zip pouch: pencil cases, tech pouches, coin purses. */
function pouch({ body, accent }, opts = {}) {
  const g = new THREE.Group();
  const fab = material("fabric", body);

  const W = 2.0, D = 0.78, H = 0.9;

  // Pillowed, because an empty pouch has no corners.
  const shell = new THREE.Mesh(
    loft([
      { y: -H / 2, w: W * 0.9, d: D * 0.8, r: 0.2 },
      { y: -H / 4, w: W, d: D, r: 0.28 },
      { y: H / 6, w: W * 1.01, d: D * 1.02, r: 0.3 },
      { y: H / 2 - 0.06, w: W * 0.94, d: D * 0.78, r: 0.24 },
      { y: H / 2, w: W * 0.88, d: D * 0.6, r: 0.2 },
    ]),
    fab
  );
  shell.castShadow = shell.receiveShadow = true;
  g.add(shell);

  // Zip across the top, with an oversized pull.
  addZip(
    g,
    [
      [-W / 2 + 0.06, H / 2 - 0.02, 0],
      [0, H / 2 + 0.03, 0],
      [W / 2 - 0.06, H / 2 - 0.02, 0],
    ],
    body,
    0.032
  );
  const pull = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.22, 0.03),
    material("hardware")
  );
  pull.position.set(W / 2 - 0.1, H / 2 - 0.14, 0.04);
  pull.castShadow = true;
  g.add(pull);

  // Accent panel.
  const panel = new THREE.Mesh(
    loft([
      { y: -0.3, w: W * 0.66, d: 0.1, r: 0.12 },
      { y: 0.06, w: W * 0.68, d: 0.11, r: 0.13 },
    ]),
    material("fabric", accent ?? body)
  );
  panel.position.set(0, -0.06, D / 2 - 0.02);
  panel.castShadow = true;
  g.add(panel);

  const tab = new THREE.Mesh(
    new THREE.BoxGeometry(0.3, 0.09, 0.02),
    new THREE.MeshPhysicalMaterial({ color: new THREE.Color("#12161c"), roughness: 0.75 })
  );
  tab.position.set(0, -0.06, D / 2 + 0.06);
  g.add(tab);

  g.scale.setScalar(opts.small ? 0.62 : 1);
  return g;
}

/** Padded sleeve: a thin slab with a zip along one long edge. */
function sleeve({ body, accent }, opts = {}) {
  const g = new THREE.Group();

  const W = 2.6, D = 1.85, T = 0.34;

  const slab = new THREE.Mesh(
    loft(
      [
        { y: -T / 2, w: W * 0.97, d: D * 0.97, r: 0.14 },
        { y: -T / 5, w: W, d: D, r: 0.16 },
        { y: T / 5, w: W, d: D, r: 0.16 },
        { y: T / 2, w: W * 0.97, d: D * 0.97, r: 0.14 },
      ],
      72
    ),
    material("fabric", body)
  );
  slab.castShadow = slab.receiveShadow = true;
  g.add(slab);

  // Zip along the top long edge.
  addZip(
    g,
    [
      [-W / 2 + 0.12, T / 2 + 0.01, -D / 2 + 0.1],
      [0, T / 2 + 0.02, -D / 2 + 0.08],
      [W / 2 - 0.12, T / 2 + 0.01, -D / 2 + 0.1],
    ],
    accent ?? body,
    0.028
  );
  const pull = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.2), material("hardware"));
  pull.position.set(W / 2 - 0.18, T / 2 + 0.03, -D / 2 + 0.24);
  g.add(pull);

  // Stitched border, which is what makes a flat slab read as padded.
  const stitchMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(body).lerp(new THREE.Color("#ffffff"), 0.4),
    roughness: 0.9,
  });
  const inset = 0.14;
  const y = T / 2 + 0.004;
  g.add(
    new THREE.Mesh(
      tube(
        [
          [-W / 2 + inset, y, -D / 2 + inset],
          [W / 2 - inset, y, -D / 2 + inset],
          [W / 2 - inset, y, D / 2 - inset],
          [-W / 2 + inset, y, D / 2 - inset],
          [-W / 2 + inset, y, -D / 2 + inset],
        ],
        0.012,
        180,
        6
      ),
      stitchMat
    )
  );

  const tab = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.014, 0.1),
    new THREE.MeshPhysicalMaterial({ color: new THREE.Color("#12161c"), roughness: 0.7 })
  );
  tab.position.set(-0.72, y + 0.006, 0.42);
  g.add(tab);

  if (opts.small) g.scale.setScalar(0.62);
  return g;
}


/**
 * A set: three real pieces staged together at honest relative scale.
 *
 * Composed from the same builders as the individual products, so a bundle shot
 * can never show a bag that is not the bag you receive.
 */
function bundleSet({ body, accent, lining }, opts = {}) {
  const g = new THREE.Group();

  const bag = backpack({ body, accent, lining }, { small: opts.small });
  bag.position.set(-0.75, 0, -0.35);
  bag.rotation.y = 0.22;
  g.add(bag);

  const box = lunchbox({ body: accent ?? body, accent: body }, { small: true });
  box.position.set(1.05, 0, 0.15);
  box.rotation.y = -0.3;
  box.scale.multiplyScalar(0.62);
  g.add(box);

  const btl = bottle({ body: opts.bottleColor ?? body, accent: accent ?? body }, {});
  btl.position.set(1.85, 0, 0.7);
  btl.scale.multiplyScalar(0.62);
  g.add(btl);

  // Sit the whole group on the floor as one object.
  const box3 = new THREE.Box3().setFromObject(g);
  g.position.y -= box3.min.y;
  return g;
}

/**
 * Drawstring kit bag: the sports-kit sack that hangs off a school peg.
 *
 * The form is entirely soft — it has no frame, so the silhouette comes from
 * the cinch. The body swells below the gathered collar and the two cords run
 * from that collar down to reinforced bottom corners, which is what makes the
 * sack read as carryable rather than as a bag of laundry.
 */
function drawstring({ body, accent }, opts = {}) {
  const g = new THREE.Group();

  // A sack has no shoulder — it stays at full width until the cord and then
  // gathers over a few centimetres. Depth is the other half of the argument. A sack whose depth approaches its width reads
  // as a vessel — a vase, a flask — no matter how the neck is shaped. A real
  // kit bag is a flat envelope of cloth that only bulges where it is loaded,
  // so the belly here is barely a third as deep as it is wide.
  const RINGS = [
    { y: -1.24, w: 1.0, d: 0.32, r: 0.16 },
    { y: -1.1, w: 1.38, d: 0.46, r: 0.22 },
    { y: -0.7, w: 1.52, d: 0.54, r: 0.26 },
    { y: 0.1, w: 1.52, d: 0.54, r: 0.26 },
    { y: 0.62, w: 1.44, d: 0.5, r: 0.24 },
    { y: 0.88, w: 1.02, d: 0.4, r: 0.19 },
    { y: 1.04, w: 0.46, d: 0.26, r: 0.12 },
    { y: 1.16, w: 0.54, d: 0.3, r: 0.14 },
    { y: 1.27, w: 0.4, d: 0.24, r: 0.11 },
  ];

  const sack = new THREE.Mesh(loft(RINGS, 88), material("canvas", body));
  sack.castShadow = sack.receiveShadow = true;
  g.add(sack);

  // Where the cloth bunches on the cord.
  const collar = new THREE.Mesh(
    loft([
      { y: 0.94, w: 0.66, d: 0.34, r: 0.16 },
      { y: 1.03, w: 0.5, d: 0.28, r: 0.13 },
      { y: 1.1, w: 0.48, d: 0.27, r: 0.13 },
    ]),
    material("fabric", accent ?? body)
  );
  collar.castShadow = true;
  g.add(collar);

  // Cords run down the FACE of the bag, a few millimetres proud of the cloth,
  // into the bottom corners. Routed out at the sides they arc into free air
  // and read as rigid handles; routed across the face they read as cord.
  const cordMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(accent ?? body).lerp(new THREE.Color("#f2ede4"), 0.55),
    roughness: 0.92,
  });
  for (const side of [-1, 1]) {
    g.add(
      new THREE.Mesh(
        tube(
          [
            [side * 0.05, 1.26, 0.03],
            [side * 0.18, 1.04, 0.15],
            [side * 0.42, 0.62, 0.25],
            [side * 0.52, -0.2, 0.27],
            [side * 0.48, -0.86, 0.23],
            [side * 0.34, -1.04, 0.14],
          ],
          0.026,
          72,
          10
        ),
        cordMat
      )
    );
  }

  // Reinforcement at the two bottom corners, as flat pads on the face rather
  // than blocks pushed through it — the previous version's blocks punched out
  // through the silhouette wherever the sack narrowed.
  for (const side of [-1, 1]) {
    for (const face of [1, -1]) {
      const pad = new THREE.Mesh(
        loft([
          { y: -1.08, w: 0.3, d: 0.04, r: 0.07 },
          { y: -0.9, w: 0.28, d: 0.04, r: 0.07 },
        ]),
        material("leather", accent ?? body)
      );
      pad.position.set(side * 0.36, 0, face * 0.17);
      pad.castShadow = true;
      g.add(pad);
    }
  }

  // Name panel: a lighter patch of the same cloth. A block of accent at this
  // size stops reading as a label and starts reading as a print.
  const panel = new THREE.Mesh(
    loft([
      { y: -0.44, w: 0.66, d: 0.05, r: 0.08 },
      { y: -0.06, w: 0.66, d: 0.05, r: 0.08 },
    ]),
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(body).lerp(new THREE.Color("#f2ede4"), 0.6),
      roughness: 0.95,
    })
  );
  panel.position.set(0, 0, 0.29);
  panel.castShadow = true;
  g.add(panel);

  g.scale.setScalar(opts.small ? 0.84 : 1.05);
  return g;
}

export const BUILDERS = {
  backpack, wallet, handbag, bottle,
  lunchbox, briefcase, flatcase, duffle,
  tumbler, pouch, sleeve, bundleSet,
  drawstring,
};

/* ================================================================== */
/* scene                                                               */
/* ================================================================== */

export function createScene(renderer, { background = "#c8794f" } = {}) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(background);

  // Image-based lighting. This is what makes metal look like metal.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  // Enough to give metal and leather something to reflect, not so much that it
  // floods the albedo. Above ~0.6 every colourway converges on grey.
  scene.environmentIntensity = 0.42;

  // A key light for the shadow, since IBL alone casts none.
  const key = new THREE.DirectionalLight(0xffffff, 2.1);
  key.position.set(-2.6, 4.4, 3.2);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 20;
  key.shadow.camera.left = -3.5;
  key.shadow.camera.right = 3.5;
  key.shadow.camera.top = 3.5;
  key.shadow.camera.bottom = -3.5;
  key.shadow.radius = 4;
  key.shadow.bias = -0.0009;
  scene.add(key);

  const rim = new THREE.DirectionalLight(0xffffff, 0.9);
  rim.position.set(2.8, 1.6, -3.4);
  scene.add(rim);

  // Catches the shadow without painting over the backdrop colour.
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.ShadowMaterial({ opacity: 0.34 })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  return { scene, floor, key };
}

/** Frames the subject so it fills a consistent share of the image. */
export function frame(
  camera,
  object,
  { fill = 0.82, angle = 0.34, tilt = 0.1, refHeight = null, aim = 0.5 } = {}
) {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());

  const fov = (camera.fov * Math.PI) / 180;

  /**
   * THE SIZE BUG.
   *
   * Camera distance used to be derived from the subject's own bounding box, so
   * it scaled linearly with the subject — and every product came out filling
   * exactly the same fraction of the frame. Seven backpacks built at seven
   * genuinely different sizes were photographed from seven different distances
   * and arrived identical. A 10-litre preschool pack and a 38-litre travel pack
   * were the same number of pixels tall.
   *
   * refHeight is the tallest member of the product FAMILY. Framing against it
   * means a small bag actually renders small. The clamp guarantees nothing can
   * overflow the frame even if a family reference is set too low.
   */
  const own = Math.max(size.y, size.x / camera.aspect);
  const height = Math.max(refHeight ?? own, own * 1.02);
  const dist = (height / fill / 2) / Math.tan(fov / 2);

  // aim > 0.5 looks slightly down the subject, which leaves headroom and pins
  // the contact shadow to a consistent place in the frame.
  const look = new THREE.Vector3(centre.x, centre.y + (aim - 0.5) * size.y, centre.z);

  camera.position.set(
    look.x + Math.sin(angle) * dist,
    look.y + Math.sin(tilt) * dist,
    look.z + Math.cos(angle) * Math.cos(tilt) * dist
  );
  camera.lookAt(look);
  camera.updateProjectionMatrix();
  return { box, centre, size };
}

export { THREE };
