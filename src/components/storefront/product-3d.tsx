"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw, Move3d } from "lucide-react";
import { cn } from "@/lib/utils";

/** Mirrors `Build3D` in src/lib/3d/catalog-3d.js — keep the two in step. */
export type Build3D =
  | "backpack"
  | "wallet"
  | "handbag"
  | "bottle"
  | "lunchbox"
  | "briefcase"
  | "flatcase"
  | "duffle"
  | "tumbler"
  | "pouch"
  | "sleeve"
  | "bundleSet";

export interface Product3DSpec {
  build: Build3D;
  colorway: { body: string; accent?: string; lining?: string };
  backdrop: string;
  small?: boolean;
  /** Which silhouette to build — backpacks are seven different objects. */
  archetype?: string;
  /** Which carried-bag form: tote, shoulder, market, sling, changing, crossbody. */
  form?: string;
  handles?: boolean;
}

/**
 * Live 3D product viewer — drag to turn it.
 *
 * The same scene module that renders the catalogue stills runs here, so what
 * you spin is exactly the object in the photographs rather than a lookalike.
 *
 * It is strictly an enhancement: three.js is imported only after the component
 * mounts and only when WebGL is actually available, so the static image stays
 * on screen until the real thing is ready, and stays forever if it never is.
 * Nobody waits on a 600 kB download to see a product.
 */
export function Product3DViewer({
  spec,
  className,
  onReady,
}: {
  spec: Product3DSpec;
  className?: string;
  onReady?: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "unsupported">("idle");
  const apiRef = useRef<{ reset: () => void; dispose: () => void } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const host = hostRef.current;
    if (!host) return;

    // Bail before importing anything heavy if the device cannot render it.
    const probe = document.createElement("canvas");
    const gl =
      probe.getContext("webgl2") ||
      probe.getContext("webgl") ||
      probe.getContext("experimental-webgl");
    if (!gl) {
      // Probing WebGL means touching the DOM, which cannot happen during
      // render — so this one setState has to live in the effect.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState("unsupported");
      return;
    }

    setState("loading");

    (async () => {
      try {
        const [THREE, sceneMod] = await Promise.all([
          import("three"),
          import("@/lib/3d/product-scene.js"),
        ]);
        if (cancelled) return;

        const { BUILDERS, createScene, frame } = sceneMod as unknown as {
          BUILDERS: Record<string, (cw: unknown, opts: unknown) => import("three").Group>;
          createScene: (
            r: import("three").WebGLRenderer,
            o: { background: string }
          ) => { scene: import("three").Scene; floor: import("three").Mesh };
          frame: (
            c: import("three").PerspectiveCamera,
            o: import("three").Object3D,
            opts: { fill?: number; angle?: number; tilt?: number }
          ) => void;
        };

        const width = host.clientWidth;
        const height = host.clientHeight;

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
        renderer.setSize(width, height, false);
        renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 0.92;
        renderer.domElement.style.width = "100%";
        renderer.domElement.style.height = "100%";
        renderer.domElement.style.display = "block";
        renderer.domElement.style.touchAction = "pan-y";
        host.appendChild(renderer.domElement);

        const { scene, floor } = createScene(renderer, { background: spec.backdrop });
        const camera = new THREE.PerspectiveCamera(28, width / height, 0.1, 200);

        const obj = BUILDERS[spec.build](spec.colorway, {
          small: spec.small,
          handles: spec.handles,
          archetype: spec.archetype,
          form: spec.form,
        });
        scene.add(obj);

        const box = new THREE.Box3().setFromObject(obj);
        obj.position.y -= box.min.y;
        floor.position.y = 0;

        // Flat things have to be looked down on — a wallet at eye level is a
        // horizontal line. Mirrors CAMERA_BY_BUILD in scripts/3d/render.mjs.
        const FRAMING: Record<string, { fill: number; angle: number; tilt: number }> = {
          wallet: { fill: 0.72, angle: 0.62, tilt: 0.82 },
          flatcase: { fill: 0.74, angle: 0.5, tilt: 0.72 },
          handbag: { fill: 0.78, angle: 0.4, tilt: 0.14 },
          lunchbox: { fill: 0.78, angle: 0.42, tilt: 0.2 },
          briefcase: { fill: 0.78, angle: 0.38, tilt: 0.16 },
          duffle: { fill: 0.74, angle: 0.46, tilt: 0.22 },
          bottle: { fill: 0.78, angle: 0.34, tilt: 0.05 },
          tumbler: { fill: 0.78, angle: 0.3, tilt: 0.08 },
          pouch: { fill: 0.78, angle: 0.44, tilt: 0.34 },
          sleeve: { fill: 0.78, angle: 0.55, tilt: 0.46 },
          bundleSet: { fill: 0.86, angle: 0.28, tilt: 0.14 },
        };
        const framing = FRAMING[spec.build] ?? { fill: 0.78, angle: 0.34, tilt: 0.08 };
        frame(camera, obj, framing);

        // --- interaction: drag to spin, with inertia -------------------
        let spin = 0;
        let velocity = 0;
        let dragging = false;
        let lastX = 0;
        let idle = true;

        const onDown = (e: PointerEvent) => {
          dragging = true;
          idle = false;
          lastX = e.clientX;
          renderer.domElement.setPointerCapture(e.pointerId);
        };
        const onMove = (e: PointerEvent) => {
          if (!dragging) return;
          const dx = e.clientX - lastX;
          lastX = e.clientX;
          velocity = dx * 0.006;
          spin += velocity;
        };
        const onUp = (e: PointerEvent) => {
          dragging = false;
          renderer.domElement.releasePointerCapture?.(e.pointerId);
        };

        renderer.domElement.addEventListener("pointerdown", onDown);
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);

        // Keyboard: the viewer must be usable without a pointer.
        const onKey = (e: KeyboardEvent) => {
          if (e.key === "ArrowLeft") { spin -= 0.18; idle = false; }
          else if (e.key === "ArrowRight") { spin += 0.18; idle = false; }
          else return;
          e.preventDefault();
        };
        renderer.domElement.tabIndex = 0;
        renderer.domElement.setAttribute("role", "img");
        renderer.domElement.setAttribute(
          "aria-label",
          "Interactive 3D view. Drag, or use the left and right arrow keys, to turn the product."
        );
        renderer.domElement.addEventListener("keydown", onKey);

        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        let raf = 0;
        const tick = () => {
          raf = requestAnimationFrame(tick);

          if (!dragging) {
            velocity *= 0.94;
            spin += velocity;
            // A slow idle turn invites the interaction without demanding it.
            if (idle && !reduced) spin += 0.0016;
          }
          obj.rotation.y = spin;
          renderer.render(scene, camera);
        };
        tick();

        const ro = new ResizeObserver(() => {
          const w = host.clientWidth;
          const h = host.clientHeight;
          if (!w || !h) return;
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          frame(camera, obj, framing);
        });
        ro.observe(host);

        apiRef.current = {
          reset: () => {
            spin = 0;
            velocity = 0;
            idle = true;
          },
          dispose: () => {
            cancelAnimationFrame(raf);
            ro.disconnect();
            renderer.domElement.removeEventListener("pointerdown", onDown);
            renderer.domElement.removeEventListener("keydown", onKey);
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            scene.traverse((o) => {
              const m = o as unknown as {
                geometry?: { dispose(): void };
                material?: { dispose(): void } | { dispose(): void }[];
              };
              m.geometry?.dispose();
              if (Array.isArray(m.material)) m.material.forEach((x) => x.dispose());
              else m.material?.dispose();
            });
            renderer.dispose();
            renderer.domElement.remove();
          },
        };

        setState("ready");
        onReady?.();
      } catch {
        // A viewer that fails is not an error the shopper needs to see — the
        // photograph behind it is a complete experience on its own.
        if (!cancelled) setState("unsupported");
      }
    })();

    return () => {
      cancelled = true;
      apiRef.current?.dispose();
      apiRef.current = null;
    };
  }, [spec.build, spec.colorway, spec.backdrop, spec.small, spec.handles, spec.archetype, spec.form, onReady]);

  if (state === "unsupported") return null;

  return (
    <div className={cn("absolute inset-0", className)}>
      <div
        ref={hostRef}
        className={cn(
          "h-full w-full cursor-grab transition-opacity duration-500 active:cursor-grabbing",
          state === "ready" ? "opacity-100" : "opacity-0"
        )}
      />

      {state === "ready" && (
        <>
          <span className="pointer-events-none absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-ink/78 px-3 py-1.5 text-[0.6875rem] font-medium tracking-[0.1em] text-[#f2efe9] uppercase backdrop-blur-sm">
            <Move3d className="size-3.5" aria-hidden="true" />
            Drag to turn
          </span>
          <button
            type="button"
            onClick={() => apiRef.current?.reset()}
            aria-label="Reset the 3D view"
            className="absolute right-3 bottom-3 grid size-9 place-items-center rounded-full bg-ink/78 text-[#f2efe9] backdrop-blur-sm transition-colors hover:bg-ink"
          >
            <RotateCcw className="size-4" />
          </button>
        </>
      )}
    </div>
  );
}
