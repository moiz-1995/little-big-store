"use client";

import { useCallback, useRef } from "react";

/**
 * Shared-element morph across navigations.
 *
 * A product's image keeps its identity from the grid to the product page: the
 * thumbnail grows into the hero rather than one thing vanishing and another
 * appearing. That continuity is the difference between a page swap and a
 * camera move.
 *
 * WHY THIS IS HAND-ROLLED. React ships a `<ViewTransition>` component and Next
 * documents it, but on Next 16.3.3 the router only wraps navigation in
 * `document.startViewTransition` inside its *experimental* server runtime —
 * `needs-experimental-react.js` swaps React channels only for `blockingSSR`,
 * `taint`, `transitionIndicator` or `gestureTransition`. There is no flag that
 * means "turn on view transitions", and moving the whole app onto an
 * experimental React build as a side effect of an unrelated flag is not a
 * trade worth making for one animation. Verified empirically: across a card
 * click, 188 sampled frames showed no element ever carrying a
 * `view-transition-name`.
 *
 * So this does the same job with FLIP, which needs nothing but the stable
 * runtime: the card records where its plate was on the way out, and the
 * product page plays its stage back from that rectangle on the way in.
 */

type Snapshot = { rect: DOMRect; at: number };

/**
 * Module scope survives client-side navigation but not a full document load,
 * which is exactly the lifetime we want: a hard refresh should not replay an
 * animation from a page the browser has already forgotten.
 */
const pending = new Map<string, Snapshot>();

/** Beyond this the navigation was slow enough that a morph reads as a glitch. */
const MAX_AGE_MS = 1400;

function reducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
}

/** Called by the outgoing element as the shopper commits to the navigation. */
export function recordMorph(name: string, el: HTMLElement | null) {
  if (!el || reducedMotion()) return;
  const rect = el.getBoundingClientRect();
  // An element scrolled out of view has nothing to travel from.
  if (rect.width < 8 || rect.height < 8) return;
  if (rect.bottom < 0 || rect.top > window.innerHeight) return;
  pending.set(name, { rect, at: Date.now() });
}

/**
 * Ref callback for the incoming element. On mount it looks for a fresh
 * snapshot under the same name and, if it finds one, plays the element in from
 * that rectangle.
 */
export function useMorphTarget(name: string | undefined, enabled = true) {
  const played = useRef(false);

  return useCallback(
    (el: HTMLElement | null) => {
      if (!el || !name || !enabled || played.current) return;

      const snap = pending.get(name);
      pending.delete(name);
      if (!snap || Date.now() - snap.at > MAX_AGE_MS) return;
      if (reducedMotion() || typeof el.animate !== "function") return;

      played.current = true;

      /**
       * The ref fires while the browser is still at the previous page's scroll
       * offset — Next resets it a frame or two later. Measuring then puts the
       * target hundreds or thousands of pixels off-screen, and the stage flies
       * in from somewhere absurd. So wait until the element is actually on
       * screen before deciding where it is travelling to.
       */
      let tries = 0;
      const attempt = () => {
        const to = el.getBoundingClientRect();
        const onScreen = to.top < window.innerHeight && to.bottom > 0 && to.width >= 8;
        if (!onScreen) {
          if (tries++ < 8) requestAnimationFrame(attempt);
          return;
        }
        play(el, snap.rect, to);
      };
      requestAnimationFrame(attempt);
    },
    [name, enabled]
  );
}

function play(el: HTMLElement, from: DOMRect, to: DOMRect) {
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const sx = from.width / to.width;
  const sy = from.height / to.height;

  // Already in place — animating a no-op only adds a flicker.
  if (Math.abs(dx) < 4 && Math.abs(dy) < 4 && Math.abs(sx - 1) < 0.02) return;

  // A move longer than a screen is not a morph any more, it is a projectile.
  if (Math.abs(dy) > window.innerHeight * 1.25) return;

  el.animate(
    [
      {
        transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`,
        // A touch of blur hides the pixel stretching mid-flight — the same
        // trick the CSS view-transition recipe uses.
        filter: "blur(2px)",
        offset: 0,
      },
      { filter: "blur(0px)", offset: 0.45 },
      { transform: "translate(0, 0) scale(1, 1)", filter: "blur(0px)", offset: 1 },
    ],
    {
      duration: 460,
      easing: "cubic-bezier(0.16, 1, 0.3, 1)",
      fill: "none",
      composite: "replace",
    }
  );
}
