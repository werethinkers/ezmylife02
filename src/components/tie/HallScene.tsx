import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { ROLE_HEX, TABLES, THEMES, type Theme } from "@/lib/tie/matching";

/*
 * The meeting hall in 3D: 50 round tables in 5 rows of 10, two chairs each. For the chosen slot the
 * two people of each meeting sit down (coloured by what they are), the table top shows the kind of
 * meeting, and the tables you are following glow. Drag to orbit, scroll to zoom, tap a table.
 */

export type Seat = { name: string; role: string; photo?: string; sub?: string };
export type TableState = { table: number; th: Theme; a: Seat; b: Seat; rejected?: boolean; rematch?: boolean };
export type HallView = "iso" | "top" | "floor" | "detail";
/** Sit in one of the two chairs at a table (side 0 = the person listed first) and look at the hall from there. */
export type SeatPick = { table: number; side: 0 | 1 };

const COLS = 10, ROWS = 5, DX = 5.3, DZ = 5.6, FOV = 36, EYE = 2.4;
const tablePos = (n: number) => {
  const i = n - 1, c = i % COLS, r = Math.floor(i / COLS);
  return new THREE.Vector3((c - (COLS - 1) / 2) * DX, 0, (r - (ROWS - 1) / 2) * DZ - 1.5);
};

function label(text: string, opts: { size?: number; bg?: string; fg?: string; round?: boolean; w?: number; h?: number } = {}) {
  const { size = 120, bg = "#fffdf6", fg = "#14110f", round = true, w = 256, h = 256 } = opts;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d")!;
  g.fillStyle = bg;
  if (round) { g.beginPath(); g.arc(w / 2, h / 2, Math.min(w, h) / 2 - 8, 0, Math.PI * 2); g.fill(); g.lineWidth = 12; g.strokeStyle = fg; g.stroke(); }
  else { g.fillRect(0, 0, w, h); }
  g.fillStyle = fg; g.textAlign = "center"; g.textBaseline = "middle";
  let px = size; g.font = `800 ${px}px Unbounded, system-ui, sans-serif`;
  const room = round ? w * 0.62 : w - 56;
  const tw = g.measureText(text).width; if (tw > room) { px = Math.floor((px * room) / tw); g.font = `800 ${px}px Unbounded, system-ui, sans-serif`; }
  g.fillText(text, w / 2, h / 2 + 6);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

type Api = { set: (s: TableState[]) => void; follow: (t: Set<number>, sel: number | null) => void; view: (v: HallView) => void; focus: (n: number) => void; sit: (s: SeatPick | null) => void };

export function HallScene({ tables, follow, selected, view, seat, onPick, onHover, className }: {
  tables: TableState[]; follow: Set<number>; selected: number | null; view: HallView; seat: SeatPick | null; className?: string;
  onPick: (table: number, side: 0 | 1 | null) => void; onHover: (table: number | null, x: number, y: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const cb = useRef({ onPick, onHover });
  cb.current = { onPick, onHover };

  useEffect(() => {
    const el = host.current!;
    // On the modern (purple and black) pages the hall is a dark room; elsewhere it keeps the cream look.
    const dk = !!el.closest(".ez-legacy, .ez-modern");
    const C = dk
      ? { bg: 0x0c0c10, floor: 0x1a1a22, carpet: 0x23232d, g1: 0x34343f, g2: 0x2a2a34, wall: 0x2a2a35, top: 0x3a3a48, chair: 0x55556a, leg: 0x15151a, hemi: 0xdcd8ff, hemiG: 0x2c2840, sun: 1.05, hemiI: 0.95, sign: "#7c3aed", signFg: "#ffffff", door: "#7c3aed" }
      : { bg: 0xf6efdc, floor: 0xe9dfc4, carpet: 0xf8f1de, g1: 0xd9cdab, g2: 0xe3d8bb, wall: 0xfbf6e8, top: 0xefe4c8, chair: 0x3a342d, leg: 0x2b2622, hemi: 0xfff8e6, hemiG: 0xcdbf9a, sun: 1.35, hemiI: 1.05, sign: "#ffc918", signFg: "#14110f", door: "#20c9a8" };
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(C.bg);
    scene.fog = new THREE.Fog(C.bg, 70, 150);
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.3, 400);
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block"; renderer.domElement.style.touchAction = "none";

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.maxPolarAngle = Math.PI / 2.05; controls.minDistance = 8; controls.maxDistance = 95;

    scene.add(new THREE.HemisphereLight(C.hemi, C.hemiG, C.hemiI));
    const sun = new THREE.DirectionalLight(0xffffff, C.sun);
    sun.position.set(-22, 46, 26); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 40, bottom: -40, near: 1, far: 140 });
    scene.add(sun);

    // ── hall shell ──
    const W = COLS * DX + 7, D = ROWS * DZ + 10;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: C.floor, roughness: 0.95 }));
    floor.rotation.x = -Math.PI / 2; floor.position.z = -1.5; floor.receiveShadow = true; scene.add(floor);
    const carpet = new THREE.Mesh(new THREE.PlaneGeometry(COLS * DX + 2, ROWS * DZ + 1.5), new THREE.MeshStandardMaterial({ color: C.carpet, roughness: 1 }));
    carpet.rotation.x = -Math.PI / 2; carpet.position.set(0, 0.01, -1.5); carpet.receiveShadow = true; scene.add(carpet);
    const grid = new THREE.GridHelper(Math.max(W, D), 28, C.g1, C.g2); grid.position.set(0, 0.015, -1.5); scene.add(grid);
    const wallMat = new THREE.MeshStandardMaterial({ color: C.wall, roughness: 1 });
    const wall = (w: number, h: number, x: number, z: number, ry = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.6), wallMat); m.position.set(x, h / 2, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; scene.add(m);
    };
    wall(W, 5, 0, -D / 2 - 1.5); wall(D, 1.1, -W / 2, -1.5, Math.PI / 2); wall(D, 1.1, W / 2, -1.5, Math.PI / 2);
    const frontL = (W - 12) / 2; wall(frontL, 1.1, -(6 + frontL / 2), D / 2 - 1.5); wall(frontL, 1.1, 6 + frontL / 2, D / 2 - 1.5);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(26, 3.6), new THREE.MeshBasicMaterial({ map: label("TiE GLOBAL SUMMIT 2026 · MATCH HALL", { size: 42, bg: C.sign, fg: C.signFg, round: false, w: 1024, h: 144 }) }));
    sign.position.set(0, 3.1, -D / 2 - 1.15); scene.add(sign);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.6), new THREE.MeshBasicMaterial({ map: label("ENTRANCE", { size: 70, bg: C.door, fg: C.signFg, round: false, w: 640, h: 112 }) }));
    door.position.set(0, 0.08, D / 2 - 3); door.rotation.x = -Math.PI / 2; scene.add(door);
    "ABCDE".split("").forEach((l, r) => {
      const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: label(`Row ${l}`, { size: 90, bg: C.sign, fg: C.signFg, round: false, w: 384, h: 128 }), depthWrite: false }));
      p.scale.set(2.6, 0.87, 1); p.position.set(-(COLS * DX) / 2 - 0.6, 0.9, tablePos(r * COLS + 1).z); scene.add(p);
    });

    // ── tables ──
    const ringGeo = new THREE.TorusGeometry(2.3, 0.1, 10, 56);
    const topGeo = new THREE.CylinderGeometry(1.15, 1.15, 0.12, 40), legGeo = new THREE.CylinderGeometry(0.12, 0.2, 1.05, 12);
    const seatGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.12, 20), backGeo = new THREE.BoxGeometry(0.8, 0.7, 0.1);
    const torsoGeo = new THREE.CapsuleGeometry(0.3, 0.5, 4, 14), headGeo = new THREE.SphereGeometry(0.25, 20, 16);
    const hairGeo = new THREE.SphereGeometry(0.275, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), thighGeo = new THREE.BoxGeometry(0.36, 0.17, 0.62), shinGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.62, 8);
    const legMat = new THREE.MeshStandardMaterial({ color: C.leg, roughness: 0.6 }), chairMat = new THREE.MeshStandardMaterial({ color: C.chair, roughness: 0.7 });
    const skin = new THREE.MeshStandardMaterial({ color: 0xe8bf9b, roughness: 0.8 }), hair = new THREE.MeshStandardMaterial({ color: 0x2a211b, roughness: 0.9 });
    const limb = (a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material) => {
      const d = b.clone().sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), mat);
      m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); m.castShadow = true; return m;
    };

    type Fig = { g: THREE.Group; body: THREE.Mesh; head: THREE.Mesh; cur: number; tgt: number };
    type T = { n: number; g: THREE.Group; top: THREE.Mesh; ring: THREE.Mesh; spr: THREE.Sprite; fig: Fig[] };
    const T_: T[] = [];
    for (let n = 1; n <= TABLES; n++) {
      const g = new THREE.Group(); g.position.copy(tablePos(n)); scene.add(g);
      const top = new THREE.Mesh(topGeo, new THREE.MeshStandardMaterial({ color: C.top, roughness: 0.5 })); top.position.y = 1.1; top.castShadow = true; top.receiveShadow = true; g.add(top);
      const leg = new THREE.Mesh(legGeo, legMat); leg.position.y = 0.52; leg.castShadow = true; g.add(leg);
      const tl = new THREE.Mesh(new THREE.CircleGeometry(0.78, 32), new THREE.MeshBasicMaterial({ map: label(String(n), { size: n > 9 ? 124 : 150, bg: "#fffdf6" }), transparent: true }));
      tl.rotation.x = -Math.PI / 2; tl.position.y = 1.17; g.add(tl);
      const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: label(String(n), { size: 118, bg: "#14110f", fg: "#fffdf6" }), depthWrite: false, transparent: true, opacity: 0.95 }));
      spr.scale.set(0.8, 0.8, 1); spr.position.y = 1.85; g.add(spr);
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xff4d7d })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.12; ring.visible = false; g.add(ring);
      const fig: Fig[] = [];
      for (const s of [-1, 1]) {
        const ch = new THREE.Group(); ch.position.set(0, 0, s * 1.75); g.add(ch);
        const seat = new THREE.Mesh(seatGeo, chairMat); seat.position.y = 0.62; seat.castShadow = true; ch.add(seat);
        const back = new THREE.Mesh(backGeo, chairMat); back.position.set(0, 1.05, s * 0.44); back.castShadow = true; ch.add(back);
        const chl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 8), legMat); chl.position.y = 0.3; ch.add(chl);
        // a seated person, built facing +z and turned to face the table
        const pg = new THREE.Group(); pg.position.set(0, 0.68, 0); pg.rotation.y = s > 0 ? Math.PI : 0; pg.scale.setScalar(0.001); pg.visible = false; ch.add(pg);
        const bodyMat = new THREE.MeshStandardMaterial({ color: 0x999999, roughness: 0.7 });
        const body = new THREE.Mesh(torsoGeo, bodyMat); body.position.set(0, 0.82, -0.02); body.castShadow = true; pg.add(body);
        const head = new THREE.Mesh(headGeo, skin); head.position.set(0, 1.62, 0.02); head.castShadow = true; pg.add(head);
        const hr = new THREE.Mesh(hairGeo, hair); hr.position.set(0, 1.64, -0.02); hr.rotation.x = -0.35; pg.add(hr);
        for (const x of [-0.17, 0.17]) {
          const th = new THREE.Mesh(thighGeo, legMat); th.position.set(x, 0.14, 0.34); th.castShadow = true; pg.add(th);
          const sh = new THREE.Mesh(shinGeo, legMat); sh.position.set(x, -0.18, 0.62); pg.add(sh);
          pg.add(limb(new THREE.Vector3(x * 1.9, 1.2, 0), new THREE.Vector3(x * 1.1, 0.55, 0.62), 0.075, bodyMat));
        }
        fig.push({ g: pg, body, head, cur: 0, tgt: 0 });
      }
      g.traverse((o) => { o.userData.table = n; });
      fig[0].body.userData.side = 0; fig[0].head.userData.side = 0; fig[1].body.userData.side = 1; fig[1].head.userData.side = 1;
      T_.push({ n, g, top, ring, spr, fig });
    }

    // ── name tags over every seated person (HTML, projected each frame; shown when the camera is close) ──
    const labelRoot = document.createElement("div");
    labelRoot.style.cssText = "position:absolute;inset:0;overflow:hidden;pointer-events:none";
    el.appendChild(labelRoot);
    type Tag = { box: HTMLDivElement; img: HTMLImageElement; name: HTMLSpanElement; sub: HTMLSpanElement; dot: HTMLSpanElement; tbl: number; side: number; on: boolean };
    const tags: Tag[] = [];
    for (let n = 1; n <= TABLES; n++) for (const side of [0, 1]) {
      const box = document.createElement("div");
      box.style.cssText = "position:absolute;left:0;top:0;display:none;align-items:center;gap:6px;padding:3px 9px 3px 3px;border:2px solid #14110f;border-radius:999px;background:#fffdf6;box-shadow:2px 2px 0 #14110f;white-space:nowrap;will-change:transform";
      const img = document.createElement("img"); img.style.cssText = "width:26px;height:26px;border-radius:999px;object-fit:cover;border:1.5px solid #14110f;background:#eee"; img.referrerPolicy = "no-referrer"; img.onerror = () => { img.style.visibility = "hidden"; };
      const col = document.createElement("div"); col.style.cssText = "display:flex;flex-direction:column;line-height:1.1;text-align:left";
      const name = document.createElement("span"); name.style.cssText = "font:700 11.5px Hind,system-ui,sans-serif;color:#14110f";
      const row = document.createElement("span"); row.style.cssText = "display:flex;align-items:center;gap:4px;font:500 9.5px Hind,system-ui,sans-serif;color:#6b6258";
      const dot = document.createElement("span"); dot.style.cssText = "width:7px;height:7px;border-radius:99px;border:1px solid #14110f";
      const sub = document.createElement("span"); sub.style.cssText = "max-width:130px;overflow:hidden;text-overflow:ellipsis";
      row.append(dot, sub); col.append(name, row); box.append(img, col); labelRoot.appendChild(box);
      tags.push({ box, img, name, sub, dot, tbl: n, side, on: false });
    }
    const tv = new THREE.Vector3();

    // ── state + view tween ──
    const views: Record<HallView, [[number, number, number], [number, number, number]]> = { iso: [[0, 38, 44], [0, 0, -1.5]], top: [[0, 74, 0.01], [0, 0, -1.5]], floor: [[0, 5.5, 40], [0, 1.6, -4]], detail: [[0, 15, 22], [0, 0, -1]] };
    const goal = { p: new THREE.Vector3(...views.iso[0]), t: new THREE.Vector3(...views.iso[1]), on: true };
    camera.position.copy(goal.p); controls.target.copy(goal.t); controls.update();
    controls.addEventListener("start", () => { goal.on = false; });

    const follow = new Set<number>(); let selected: number | null = null;
    let seatNow: { table: number; idx: number; yaw: number; pitch: number } | null = null;
    const topColor = (t: TableState | undefined) => (t ? (t.rejected ? 0xff8a6b : new THREE.Color(THEMES[t.th].hex).getHex()) : C.top);

    api.current = {
      set(states) {
        const by = new Map(states.map((s) => [s.table, s]));
        for (const t of T_) {
          const s = by.get(t.n);
          (t.top.material as THREE.MeshStandardMaterial).color.setHex(topColor(s));
          [s?.a, s?.b].forEach((p, i) => {
            const f = t.fig[i];
            const tg = tags[(t.n - 1) * 2 + i];
            tg.on = !!p && !s?.rejected;
            if (p) { tg.name.textContent = p.name; tg.sub.textContent = p.sub ?? p.role; tg.dot.style.background = `#${(ROLE_HEX[p.role] ?? 0x999999).toString(16).padStart(6, "0")}`; if (p.photo) { tg.img.style.visibility = "visible"; if (tg.img.getAttribute("src") !== p.photo) tg.img.src = p.photo; } else tg.img.style.visibility = "hidden"; }
            if (p && !s?.rejected) { (f.body.material as THREE.MeshStandardMaterial).color.setHex(ROLE_HEX[p.role] ?? 0x999999); f.g.visible = true; f.tgt = 1; if (f.cur > 0.5) f.cur = 0.25; }
            else f.tgt = 0;
          });
        }
      },
      follow(t, sel) { follow.clear(); t.forEach((x) => follow.add(x)); selected = sel; },
      view(v) { goal.p.set(...views[v][0]); goal.t.set(...views[v][1]); goal.on = true; },
      focus(n) { const q = tablePos(n); goal.p.set(q.x, 6.8, q.z + 9); goal.t.set(q.x, 1.4, q.z); goal.on = true; },
      sit(s) {
        if (!s) {
          if (seatNow) { const q = tablePos(seatNow.table); controls.target.set(q.x, 1.4, q.z); camera.fov = FOV; camera.updateProjectionMatrix(); }
          seatNow = null; controls.enabled = true; return;
        }
        // you sit in the chair of person `side`; side 0 sits on the -z side and looks along +z
        seatNow = { table: s.table, idx: s.side, yaw: s.side === 0 ? Math.PI : 0, pitch: -0.12 };
        controls.enabled = false; goal.on = false; camera.fov = 58; camera.updateProjectionMatrix();
      },
    };

    // ── picking ──
    const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
    let down: [number, number] | null = null;
    const hit = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(mouse, camera);
      const h = ray.intersectObjects(T_.flatMap((t) => [t.top, t.fig[0].body, t.fig[0].head, t.fig[1].body, t.fig[1].head]), false).find((i) => i.object.visible);
      return h ? { table: h.object.userData.table as number, side: (h.object.userData.side ?? null) as 0 | 1 | null } : null;
    };
    const onDown = (e: PointerEvent) => { down = [e.clientX, e.clientY]; };
    const onUp = (e: PointerEvent) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) { const n = hit(e); if (n) cb.current.onPick(n.table, n.side); } down = null; };
    const onMove = (e: PointerEvent) => {
      if (seatNow && e.buttons & 1) { seatNow.yaw -= e.movementX * 0.0045; seatNow.pitch = Math.max(-1.1, Math.min(1.1, seatNow.pitch - e.movementY * 0.0035)); }
      const n = hit(e); renderer.domElement.style.cursor = seatNow ? (e.buttons & 1 ? "grabbing" : n ? "pointer" : "grab") : n ? "pointer" : "grab";
      const r = renderer.domElement.getBoundingClientRect(); cb.current.onHover(n ? n.table : null, e.clientX - r.left, e.clientY - r.top);
    };
    const onWheel = (e: WheelEvent) => { if (!seatNow) return; e.preventDefault(); camera.fov = Math.max(26, Math.min(85, camera.fov + e.deltaY * 0.04)); camera.updateProjectionMatrix(); };
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });
    const onLeave = () => cb.current.onHover(null, 0, 0);
    renderer.domElement.addEventListener("pointerdown", onDown); renderer.domElement.addEventListener("pointerup", onUp);
    renderer.domElement.addEventListener("pointermove", onMove); renderer.domElement.addEventListener("pointerleave", onLeave);

    const resize = () => { const w = el.clientWidth, h = el.clientHeight; renderer.setSize(w, h, false); renderer.domElement.style.width = "100%"; renderer.domElement.style.height = "100%"; camera.aspect = w / h; camera.updateProjectionMatrix(); };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();

    let raf = 0; const clock = new THREE.Clock();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const t = clock.getElapsedTime();
      if (goal.on) { camera.position.lerp(goal.p, 0.07); controls.target.lerp(goal.t, 0.07); if (camera.position.distanceTo(goal.p) < 0.05) goal.on = false; }
      if (seatNow) {
        const q = tablePos(seatNow.table), sd = seatNow.idx === 0 ? -1 : 1;
        camera.position.set(q.x, EYE, q.z + sd * 1.95); camera.rotation.set(seatNow.pitch, seatNow.yaw, 0, "YXZ");
      } else controls.update();
      for (const x of T_) {
        x.spr.visible = camera.position.distanceTo(x.g.position) > 6;
        const on = follow.has(x.n) || x.n === selected;
        x.ring.visible = on;
        if (on) { const s = 1 + Math.sin(t * 4) * 0.05; x.ring.scale.set(s, s, 1); (x.ring.material as THREE.MeshBasicMaterial).color.setHex(x.n === selected ? 0x14110f : 0xff4d7d); }
        x.fig.forEach((f, i) => { f.cur += (f.tgt - f.cur) * 0.14; const s = Math.max(0.001, f.cur); f.g.scale.setScalar(s); f.g.visible = (f.tgt > 0 || f.cur >= 0.02) && !(seatNow && seatNow.table === x.n && seatNow.idx === i); });
      }
      const w = el.clientWidth, hgt = el.clientHeight;
      for (const tg of tags) {
        if (!tg.on || (seatNow && seatNow.table === tg.tbl && seatNow.idx === tg.side)) { tg.box.style.display = "none"; continue; }
        const q = tablePos(tg.tbl); tv.set(q.x, 3.35, q.z + (tg.side ? 1.75 : -1.75));
        const dist = camera.position.distanceTo(tv); tv.project(camera);
        const op = Math.max(0, Math.min(1, ((seatNow ? 15 : 36) - dist) / (seatNow ? 5 : 8)));
        if (tv.z > 1 || op < 0.05) { tg.box.style.display = "none"; continue; }
        tg.box.style.display = "flex"; tg.box.style.opacity = String(op);
        tg.box.style.transform = `translate(${((tv.x + 1) / 2) * w}px, ${((1 - tv.y) / 2) * hgt}px) translate(-50%, -100%)`;
      }
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      renderer.domElement.removeEventListener("pointerdown", onDown); renderer.domElement.removeEventListener("pointerup", onUp);
      renderer.domElement.removeEventListener("pointermove", onMove); renderer.domElement.removeEventListener("wheel", onWheel); renderer.domElement.removeEventListener("pointerleave", onLeave);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => { (x as THREE.MeshBasicMaterial).map?.dispose?.(); x.dispose(); });
      });
      renderer.dispose(); renderer.domElement.remove(); labelRoot.remove(); api.current = null;
    };
  }, []);

  useEffect(() => { api.current?.set(tables); }, [tables]);
  useEffect(() => { api.current?.follow(follow, selected); }, [follow, selected]);
  useEffect(() => { api.current?.sit(seat); }, [seat?.table, seat?.side]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (seat) return; if (selected != null) api.current?.focus(selected); else api.current?.view(view); }, [view, selected, seat?.table, seat?.side]); // eslint-disable-line react-hooks/exhaustive-deps

  return <div ref={host} className={className} />;
}
