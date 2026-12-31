import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { followsTheme, useModernTheme } from "../theme";

/*
 * All page motion in one place, so no card or button carries its own listeners. It works by class name
 * (the classes live in src/editorial.css):
 *  - .card-reveal, .reveal-el and .heading-kinetic get data-seen when they scroll into view;
 *  - .spotlight-card gets the pointer position, .tilt-card leans towards it, .magnetic-btn is pulled by it;
 *  - the gradient bar at the top follows the scroll, and the aurora behind the page drifts with it.
 * Nothing runs when the visitor asks for reduced motion: html.motion-on is never set, so nothing starts hidden.
 */

const REDUCED = "(prefers-reduced-motion: reduce)";
const canMove = () => typeof window !== "undefined" && "IntersectionObserver" in window && !window.matchMedia?.(REDUCED).matches;

// Set before React draws, so content that enters with an animation is never seen first without it.
if (canMove()) document.documentElement.classList.add("motion-on");

const ENTERS = ".card-reveal:not([data-seen]), .reveal-el:not([data-seen]), .heading-kinetic:not([data-seen])";

function watchEntrances() {
  const io = new IntersectionObserver(
    (entries) => {
      let i = 0;
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const el = e.target as HTMLElement;
        el.style.setProperty("--reveal-i", String(i++ % 4));
        el.setAttribute("data-seen", "");
        io.unobserve(el);
      }
    },
    { threshold: 0.01, rootMargin: "0px 0px 100px 0px" },
  );
  const scan = (root: ParentNode) => root.querySelectorAll(ENTERS).forEach((el) => io.observe(el));
  scan(document);
  const mo = new MutationObserver((changes) => {
    for (const c of changes)
      c.addedNodes.forEach((n) => {
        if (!(n instanceof Element)) return;
        if (n.matches(ENTERS)) io.observe(n);
        if (n.firstElementChild) scan(n);
      });
  });
  mo.observe(document.body, { childList: true, subtree: true });
  return () => {
    mo.disconnect();
    io.disconnect();
  };
}

function watchPointer(aura: () => HTMLElement | null) {
  let tilted: HTMLElement | null = null;
  let pulled: HTMLElement | null = null;
  let frame = 0;
  let last: PointerEvent | null = null;
  const release = () => {
    if (tilted) tilted.style.transform = "";
    if (pulled) pulled.style.transform = "";
    tilted = pulled = null;
  };
  const apply = () => {
    frame = 0;
    const e = last;
    if (!e) return;
    const glow = aura();
    if (glow) {
      glow.style.opacity = "1";
      glow.style.transform = `translate3d(${e.clientX - 170}px, ${e.clientY - 170}px, 0)`;
    }
    const target = e.target instanceof Element ? e.target : null;
    const card = target?.closest<HTMLElement>(".spotlight-card") ?? null;
    if (tilted && tilted !== card) {
      tilted.style.transform = "";
      tilted = null;
    }
    if (card) {
      const r = card.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      card.style.setProperty("--mx", `${x}px`);
      card.style.setProperty("--my", `${y}px`);
      if (card.classList.contains("tilt-card")) {
        const rx = (y / r.height - 0.5) * -5.5;
        const ry = (x / r.width - 0.5) * 5.5;
        card.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-3px)`;
        tilted = card;
      }
    }
    const btn = target?.closest<HTMLElement>(".magnetic-btn") ?? null;
    if (pulled && pulled !== btn) {
      pulled.style.transform = "";
      pulled = null;
    }
    if (btn) {
      const r = btn.getBoundingClientRect();
      const dx = ((e.clientX - (r.left + r.width / 2)) / (r.width / 2)) * 5;
      const dy = ((e.clientY - (r.top + r.height / 2)) / (r.height / 2)) * 4;
      btn.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
      pulled = btn;
    }
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return; // a finger has no hover: it would leave cards tilted
    last = e;
    if (!frame) frame = requestAnimationFrame(apply);
  };
  const onLeave = () => {
    const glow = aura();
    if (glow) glow.style.opacity = "0";
    release();
  };
  document.addEventListener("pointermove", onMove, { passive: true });
  document.documentElement.addEventListener("pointerleave", onLeave);
  return () => {
    cancelAnimationFrame(frame);
    document.removeEventListener("pointermove", onMove);
    document.documentElement.removeEventListener("pointerleave", onLeave);
    release();
  };
}

export function MotionLayer() {
  const { pathname } = useLocation();
  const { dark } = useModernTheme();
  const bar = useRef<HTMLDivElement>(null);
  const aura = useRef<HTMLDivElement>(null);
  // Customers' published pages, the builder and full-screen tools are not ours to decorate.
  const decorated = followsTheme(pathname);

  useLayoutEffect(() => {
    if (!canMove()) return;
    return watchEntrances();
  }, []);

  useEffect(() => {
    if (!canMove()) return;
    return watchPointer(() => aura.current);
  }, []);

  useEffect(() => {
    if (!decorated) return;
    const drift = canMove();
    let frame = 0;
    const draw = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (bar.current) bar.current.style.transform = `scaleX(${max > 0 ? Math.min(1, window.scrollY / max) : 0})`;
      // Half a screen of drift at most, so the lights never leave a long page.
      if (drift) {
        const y = -Math.min(window.scrollY * 0.06, window.innerHeight / 2);
        document.querySelectorAll<HTMLElement>(".aurora-wrap").forEach((w) => (w.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`));
      }
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    draw();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [decorated, pathname]);

  if (!decorated) return null;
  return (
    <>
      <div ref={bar} className="scroll-progress" aria-hidden />
      <div ref={aura} className={cn("cursor-aura", dark && "dark")} aria-hidden />
    </>
  );
}
