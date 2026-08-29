/**
 * Renders the 3D product stills.
 *
 * Serves the scene module to a headless Chrome, renders each product /
 * colourway / angle, and writes WebP. Run:
 *
 *   node scripts/3d/render.mjs            # everything
 *   node scripts/3d/render.mjs --preview  # one shot per product, to a contact sheet
 */
import http from "node:http";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import sharp from "sharp";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const PREVIEW = process.argv.includes("--preview");

/* --only=slug,slug re-renders just those products. The manifest merge below is
   per-product, so a scoped run leaves every other product's entry intact. */
const ONLY = (() => {
  const arg = process.argv.find((a) => a.startsWith("--only="));
  return arg ? new Set(arg.slice(7).split(",").filter(Boolean)) : null;
})();

/* Rendered larger than needed, then downsampled — cheap supersampling that
   removes the stair-stepping MSAA alone leaves on the silhouette. */
const W = 1400;
const H = 1750;
const SS = 1.6;

/* ================================================================== */
/* what to render                                                      */
/* ================================================================== */

/**
 * Backdrops, the catalogue and camera framing all come from the shared module
 * so the stills and the live viewer can never disagree about a product.
 */
import {
  CATALOG_3D as CATALOG,
  pickBackdrop3D as pickBackdrop,
  FAMILY_REF,
  cameraFor,
} from "../../src/lib/3d/catalog-3d.js";

/** Camera angles per role. */
const ROLES = {
  front: { angle: 0.0, tilt: 0.06, fill: 0.8 },
  angled: { angle: 0.55, tilt: 0.16, fill: 0.76 },
  detail: { angle: 0.28, tilt: -0.02, fill: 1.55 },
  scale: { angle: 0.0, tilt: 0.04, fill: 0.62 },
  lifestyle: { angle: -0.42, tilt: 0.22, fill: 0.66 },
};

/**
 * Some products are flat. A wallet photographed at eye level is a horizontal
 * line — it has to be looked down on, the way you would actually photograph one
 * on a table. Tilt is in radians above the horizon.
 */
const CAMERA_BY_BUILD = {
  wallet: { tilt: 0.82, angle: 0.62, fill: 0.72 },
  flatcase: { tilt: 0.72, angle: 0.5, fill: 0.74 },
  handbag: { tilt: 0.14 },
  bottle: { tilt: 0.05 },
  lunchbox: { tilt: 0.2, angle: 0.42 },
  briefcase: { tilt: 0.16, angle: 0.38 },
  duffle: { tilt: 0.22, angle: 0.46, fill: 0.74 },
  tumbler: { tilt: 0.08, angle: 0.3 },
  pouch: { tilt: 0.34, angle: 0.44 },
  sleeve: { tilt: 0.46, angle: 0.55, fill: 0.78 },
  drawstring: { tilt: 0.12, angle: 0.36 },
};

const ROLES_FOR = {
  backpack: ["front", "angled", "detail", "scale", "lifestyle"],
  wallet: ["front", "angled", "detail", "lifestyle"],
  handbag: ["front", "angled", "detail", "scale", "lifestyle"],
  bottle: ["front", "angled", "detail", "lifestyle"],
  lunchbox: ["front", "angled", "detail", "scale", "lifestyle"],
  briefcase: ["front", "angled", "detail", "scale", "lifestyle"],
  flatcase: ["front", "angled", "detail", "lifestyle"],
  duffle: ["front", "angled", "detail", "scale", "lifestyle"],
  tumbler: ["front", "angled", "detail", "lifestyle"],
  pouch: ["front", "angled", "detail", "lifestyle"],
  sleeve: ["front", "angled", "detail", "lifestyle"],
  bundleSet: ["front", "angled", "lifestyle"],
  drawstring: ["front", "angled", "detail", "scale", "lifestyle"],
};

/* ================================================================== */
/* harness                                                             */
/* ================================================================== */

const HTML = `<!doctype html>
<html><head><meta charset="utf-8"><style>html,body{margin:0;overflow:hidden}canvas{display:block}</style></head>
<body>
<script type="importmap">
{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}
</script>
<script type="module">
import * as THREE from "three";
import { BUILDERS, createScene, frame, material } from "/scene.js";

const canvas = document.createElement("canvas");
document.body.appendChild(canvas);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.setPixelRatio(1);

let ctx = null;

window.__render = function (spec) {
  const { w, h, build, colorway, role, backdrop, opts } = spec;

  renderer.setSize(w, h, false);

  if (ctx) {
    ctx.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
    });
  }

  const { scene, floor } = createScene(renderer, { background: backdrop });
  // A per-product lens. frame() reads camera.fov, so it must be set first.
  const camera = new THREE.PerspectiveCamera(role.fov ?? 28, w / h, 0.1, 200);

  const obj = BUILDERS[build](colorway, opts || {});
  scene.add(obj);

  // Sit the subject on the floor so the contact shadow is believable.
  const box = new THREE.Box3().setFromObject(obj);
  obj.position.y -= box.min.y;
  floor.position.y = 0;

  frame(camera, obj, { ...role, refHeight: spec.refHeight ?? null });

  renderer.render(scene, camera);
  ctx = { scene, camera };
  return true;
};

window.__ready = true;
</script>
</body></html>`;

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = req.url.split("?")[0];
      if (url === "/favicon.ico") {
        // Served so its 404 does not masquerade as a scene failure.
        res.writeHead(204).end();
        return;
      }
      if (url === "/" ) {
        res.writeHead(200, { "content-type": "text/html" });
        return res.end(HTML);
      }
      if (url === "/scene.js") {
        res.writeHead(200, { "content-type": "text/javascript" });
        return res.end(fs.readFileSync(path.join(ROOT, "src/lib/3d/product-scene.js")));
      }
      if (url.startsWith("/three/")) {
        const p = path.join(ROOT, "node_modules/three", url.slice("/three/".length));
        if (fs.existsSync(p) && fs.statSync(p).isFile()) {
          res.writeHead(200, { "content-type": "text/javascript" });
          return res.end(fs.readFileSync(p));
        }
      }
      if (url !== "/favicon.ico") console.error("404:", url);
      res.writeHead(404).end();
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

const kebab = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/* ================================================================== */

const server = await serve();
const port = server.address().port;

const browser = await chromium.launch({
  executablePath: CHROME,
  args: [
    "--headless=new",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--disable-gpu-sandbox",
  ],
});

const page = await browser.newPage({
  viewport: { width: Math.round(W * SS), height: Math.round(H * SS) },
});
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => {
  if (m.type() !== "error") return;
  const t = m.text();
  if (t.includes("favicon")) return; // harmless, and not a scene problem
  errors.push(t);
});

await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "load" });
await page.waitForFunction("window.__ready === true", { timeout: 60000 });

if (errors.length) {
  console.error("Scene failed to initialise:\n" + errors.join("\n"));
  await browser.close();
  server.close();
  process.exit(1);
}

const outRoot = path.join(ROOT, "public/products");
const manifestPath = path.join(ROOT, "src/data/generated/media-manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

let count = 0;
const previewShots = [];

for (const entry of CATALOG) {
  if (ONLY && !ONLY.has(entry.slug)) continue;
  const roles = PREVIEW ? ["front"] : ROLES_FOR[entry.build];
  const dir = path.join(outRoot, entry.slug);
  await fsp.mkdir(dir, { recursive: true });

  const fresh = [];

  for (const [ci, cw] of entry.colorways.entries()) {
    const backdrop = pickBackdrop(cw.body, entry.temp, entry.slug.length + ci);
    const cwSlug = kebab(cw.name);

    for (const role of roles) {
      const rw = Math.round(W * SS);
      const rh = Math.round(H * SS);

      await page.evaluate(
        (spec) => window.__render(spec),
        {
          w: rw,
          h: rh,
          build: entry.build,
          colorway: cw,
          // Slug beats family beats role, so a single product can be
          // given its own lens without touching everything that shares a build.
          role: cameraFor(
            { ...ROLES[role], ...(CAMERA_BY_BUILD[entry.build] ?? {}) },
            entry.slug
          ),
          // Frame against the family's tallest member so small products render
          // small. Without this every product filled the frame identically.
          refHeight: FAMILY_REF[entry.build] ?? null,
          backdrop,
          opts: {
            small: !!entry.small,
            handles: !!entry.handles,
            archetype: entry.archetype,
            form: entry.form,
          },
        }
      );

      const buf = await page.locator("canvas").screenshot({ type: "png" });
      const file = `${cwSlug}-${role}.webp`;
      await sharp(buf)
        .resize(W, H, { fit: "fill", kernel: "lanczos3" })
        .webp({ quality: 86, effort: 4 })
        .toFile(path.join(dir, file));

      fresh.push({
        id: `${entry.slug}-${cwSlug}-${role}`,
        src: `/products/${entry.slug}/${file}`,
        role,
        colorName: cw.name,
        width: W,
        height: H,
        tone: backdrop,
      });

      if (PREVIEW && ci === 0) previewShots.push(path.join(dir, file));
      count++;
      process.stdout.write(`\r  ${count} rendered — ${entry.slug} ${cwSlug} ${role}      `);
    }
  }

  if (!PREVIEW) {
    // Replace only the roles we re-rendered; anything else this product had
    // (interior shots from the old pipeline) is dropped deliberately.
    manifest[entry.slug] = fresh;
  }
}

if (!PREVIEW) {
  await fsp.writeFile(manifestPath, JSON.stringify(manifest, null, 2), "utf8");
}

await browser.close();
server.close();

console.log(`\n${count} images rendered${errors.length ? ` (${errors.length} console errors)` : ""}`);
if (errors.length) console.log(errors.slice(0, 4).join("\n"));

if (PREVIEW) {
  const out = path.join(__dirname, "preview.png");
  const tiles = await Promise.all(
    previewShots.slice(0, 12).map((f) => sharp(f).resize(330, 412).toBuffer())
  );
  const cols = Math.min(6, tiles.length);
  const rows = Math.ceil(tiles.length / cols);
  await sharp({
    create: { width: 330 * cols, height: 412 * rows, channels: 3, background: "#ffffff" },
  })
    .composite(tiles.map((input, i) => ({ input, left: (i % cols) * 330, top: Math.floor(i / cols) * 412 })))
    .png()
    .toFile(out);
  console.log("preview ->", out);
}
