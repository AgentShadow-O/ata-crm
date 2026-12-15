"use client";

import { RefObject, useEffect, useLayoutEffect, useRef } from "react";

type Pos = { x: number; y: number };

/** Where a card should appear to start from (e.g. the point it was dropped), in viewport pixels. */
export type FlipOrigin = { id: string; clientX: number; clientY: number };

const MAX_ANIMATED = 40; // a bulk change (filter, city switch) just snaps instead of animating 100+ cards
const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";

/**
 * FLIP animation for a board of cards. Give every card `data-flip-id`.
 * Whenever `signature` changes (the order/placement of cards), cards that ended up somewhere
 * else glide from their old spot to the new one, and the cards around them slide to close the gap.
 * Cards that change column are lifted while they travel and get a soft ring when they land.
 */
export function useFlip(containerRef: RefObject<HTMLElement | null>, signature: string, origin?: RefObject<FlipOrigin | null>) {
  const prev = useRef(new Map<string, Pos>());

  const measure = (root: HTMLElement) => {
    // A card mid-flight reports its transformed position, so measure the resting layout.
    root.querySelectorAll<HTMLElement>("[data-flip-id]").forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
    const rr = root.getBoundingClientRect();
    const out = new Map<string, Pos>();
    root.querySelectorAll<HTMLElement>("[data-flip-id]").forEach((el) => {
      const r = el.getBoundingClientRect();
      out.set(el.dataset.flipId!, { x: r.left - rr.left + root.scrollLeft, y: r.top - rr.top });
    });
    return { rr, out };
  };

  useLayoutEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const { rr, out } = measure(root);
    const before = prev.current;
    prev.current = out;
    if (before.size === 0) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const o = origin?.current ?? null;
    if (origin) origin.current = null;

    const moves: { el: HTMLElement; dx: number; dy: number }[] = [];
    root.querySelectorAll<HTMLElement>("[data-flip-id]").forEach((el) => {
      const id = el.dataset.flipId!;
      const now = out.get(id)!;
      let was = before.get(id);
      if (o && o.id === id) {
        // Start from where the card was let go, not from where it used to sit.
        const r = el.getBoundingClientRect();
        was = { x: o.clientX - rr.left + root.scrollLeft - r.width / 2, y: o.clientY - rr.top - r.height / 2 };
      }
      if (!was) return;
      const dx = was.x - now.x;
      const dy = was.y - now.y;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moves.push({ el, dx, dy });
    });
    if (reduce || moves.length === 0 || moves.length > MAX_ANIMATED) return;

    for (const { el, dx, dy } of moves) {
      const crossColumn = Math.abs(dx) > 24;
      if (!crossColumn) {
        // Neighbours simply slide into the space that opened up.
        el.animate(
          [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }],
          { duration: 380, easing: EASE }
        );
        continue;
      }
      // The card that changed column: lift, travel, settle, then a soft ring.
      el.style.zIndex = "40";
      el.style.position = "relative";
      const fly = el.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) scale(1)`, boxShadow: "0 0 0 rgba(31,41,40,0)", offset: 0 },
          { transform: `translate(${dx * 0.45}px, ${dy * 0.45}px) scale(1.05) rotate(${dx > 0 ? 1.2 : -1.2}deg)`, boxShadow: "0 16px 32px rgba(31,41,40,0.22)", offset: 0.4 },
          { transform: "translate(0, 0) scale(1) rotate(0deg)", boxShadow: "0 0 0 rgba(31,41,40,0)", offset: 1 },
        ],
        { duration: 560, easing: EASE }
      );
      const done = () => {
        el.style.zIndex = "";
        el.style.position = "";
        el.animate(
          [
            { boxShadow: "0 0 0 0 rgba(47,111,107,0.55)", backgroundColor: "rgba(47,111,107,0.10)" },
            { boxShadow: "0 0 0 6px rgba(47,111,107,0)", backgroundColor: "rgba(47,111,107,0)" },
          ],
          { duration: 750, easing: "ease-out" }
        );
      };
      fly.addEventListener("finish", done, { once: true });
      fly.addEventListener("cancel", () => { el.style.zIndex = ""; el.style.position = ""; }, { once: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  // Window resizes move every card without changing the board, so keep the remembered spots fresh.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const onResize = () => {
      clearTimeout(t);
      t = setTimeout(() => { if (containerRef.current) prev.current = measure(containerRef.current).out; }, 150);
    };
    window.addEventListener("resize", onResize);
    return () => { clearTimeout(t); window.removeEventListener("resize", onResize); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** Fades a card out (used when a deal is marked lost) and resolves when it is gone. */
export function flyOut(id: string): Promise<void> {
  const el = document.querySelector<HTMLElement>(`[data-flip-id="${CSS.escape(id)}"]`);
  if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return Promise.resolve();
  const a = el.animate(
    [{ opacity: 1, transform: "scale(1)" }, { opacity: 0, transform: "scale(0.92) translateY(-6px)" }],
    { duration: 200, easing: "ease-in", fill: "forwards" }
  );
  return a.finished.then(() => undefined).catch(() => undefined);
}
