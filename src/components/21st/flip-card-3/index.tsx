// Adapted from 21st.dev: Flip Card — https://21st.dev/@rama/components/fancy-flip-card
// Source code by its author on 21st.dev; imports and Tailwind classes adjusted for this app.
// FlipCard — fancy-ui (https://github.com/RamaHerbin/fancy-ui, react 0.8.0). MIT License, Copyright (c) 2025 RamaHerbin.
import { useCallback, useSyncExternalStore, useEffect, useLayoutEffect, useRef, useInsertionEffect, type RefCallback, useState, type CSSProperties, type FocusEvent, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react"
import { cn } from "@/lib/utils"

/**
 * Live `matchMedia` state as a hook.
 *
 * `useSyncExternalStore`, and this file is the archetype for choosing it: a
 * store React does not own, mutated outside React's knowledge, that must not
 * tear across a concurrent render — and whose `getServerSnapshot` returns
 * `fallback` for the server render AND the hydration render, which eliminates
 * the whole mismatch class rather than papering over it. A
 * `useState` + `useEffect` version reaches the same end state with one extra
 * committed frame and a real hydration mismatch the moment someone
 * "optimises" the initializer into a lazy `window.matchMedia` read.
 *
 * The Svelte source's `start()`/`stop()` pair has no counterpart here (D-4): it
 * exists only because that framework has no lifecycle-bound reactive
 * primitive, so the factory had to be constructible during SSR before any
 * effect ran. `useSyncExternalStore` IS that lifecycle, with the hydration
 * guarantee on top. The consuming pattern collapses from three lines to
 * `const reduced = useReducedMotion();`.
 *
 * `getSnapshot` is called by React on every render and again after every store
 * change, so it must not allocate: `window.matchMedia(query)` mints a NEW
 * `MediaQueryList` on each call, and one `useReducedMotion()` in a
 * scroll-driven tree turns that into garbage on every frame. The list is
 * therefore memoised per query, and dropped again on the two events that can
 * make a memoised one wrong:
 *
 * - `window.matchMedia` itself being replaced. The cache is keyed on the
 *   current function as well as the query, which is what keeps the source's
 *   own rationale intact: a test that overrides `matchMedia` wholesale
 *   installs a different function, the key stops matching, and the very next
 *   call resolves against the new implementation.
 * - A `change` event actually firing. A real `MediaQueryList.matches` is live
 *   — the browser updates the object you already hold — but a stub that
 *   captures `matches` at construction is not, and re-resolving once per real
 *   preference change (a rare, user-driven event) costs nothing and makes the
 *   hook correct against both. The subscription itself stays on the list it
 *   was added to, so no listener is stranded.
 *
 * Between those, every render reuses one list. `matches` is a boolean, so
 * snapshot identity is a non-issue either way.
 */


export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function canMatchMedia(): boolean {
	return typeof window !== "undefined" && typeof window.matchMedia === "function";
}

/** The `window.matchMedia` the cache below was built against. A different
 *  function means a different implementation, so the cache is dropped. */
let cachedImpl: typeof window.matchMedia | undefined;
let cache = new Map<string, MediaQueryList>();

/**
 * The `MediaQueryList` for `query`, allocated once per (implementation, query)
 * pair. Called through `window.` rather than a saved reference, because
 * `matchMedia` is a `Window` method and an unbound call throws in a real
 * browser; the saved reference is only ever compared, never invoked.
 */
function mediaQueryList(query: string): MediaQueryList {
	if (cachedImpl !== window.matchMedia) {
		cachedImpl = window.matchMedia;
		cache = new Map();
	}

	const existing = cache.get(query);
	if (existing) return existing;

	const mql = window.matchMedia(query);
	cache.set(query, mql);
	return mql;
}

/** Drop one query's memoised list, so the next snapshot resolves a fresh one. */
function invalidate(query: string): void {
	cache.delete(query);
}

/**
 * `true` while `query` matches. `fallback` is the answer on the server, during
 * hydration, and on a host without `matchMedia` at all.
 */
export function useMediaQuery(query: string, fallback = false): boolean {
	const subscribe = useCallback(
		(onStoreChange: () => void) => {
			if (!canMatchMedia()) return () => {};

			const mql = mediaQueryList(query);
			// Invalidate BEFORE waking React, so the snapshot it reads next is
			// resolved against the media state that just changed.
			const handleChange = () => {
				invalidate(query);
				onStoreChange();
			};

			mql.addEventListener("change", handleChange);
			return () => {
				mql.removeEventListener("change", handleChange);
			};
		},
		[query]
	);

	const getSnapshot = useCallback(() => {
		if (!canMatchMedia()) return fallback;
		return mediaQueryList(query).matches;
	}, [query, fallback]);

	const getServerSnapshot = useCallback(() => fallback, [fallback]);

	return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** `useMediaQuery(REDUCED_MOTION_QUERY, false)` — reduced motion is never
 * assumed before the browser has actually been asked. */
export function useReducedMotion(): boolean {
	return useMediaQuery(REDUCED_MOTION_QUERY, false);
}

/**
 * `useLayoutEffect` in the browser, `useEffect` on the server. Everything whose
 * absence is visible in the first painted frame — position, focus, scroll lock, a
 * transition leg — runs through this.
 *
 * The branch is taken once at module scope, never in a render path, so it costs
 * nothing per render and cannot desynchronise a hydration.
 */
export const useIsomorphicLayoutEffect: typeof useLayoutEffect =
	typeof document !== "undefined" ? useLayoutEffect : useEffect;

const emptySubscribe = () => () => {};
const getSnapshot = () => true;
const getServerSnapshot = () => false;

/**
 * `false` on the server AND during the hydration render, `true` from the first
 * post-hydration render on. useSyncExternalStore, not useState+useEffect: no extra
 * commit, and tear-free under concurrent rendering.
 */
export function useIsHydrated(): boolean {
	return useSyncExternalStore(emptySubscribe, getSnapshot, getServerSnapshot);
}

/** Nothing a caller can produce is this symbol, so it is a safe "not created yet". */
const UNSET = Symbol("useConstant.unset");

/**
 * Lazily create a per-instance value exactly once. StrictMode-safe only because every
 * `create*` factory in this contract is allocation-only — no listeners, no timers.
 */
export function useConstant<T>(create: () => T): T {
	const ref = useRef<T | typeof UNSET>(UNSET);
	if (ref.current === UNSET) ref.current = create();
	return ref.current as T;
}

/**
 * A read-only ref mirroring `value`, written in `useInsertionEffect` for the same
 * reason as `useEventCallback`. The React counterpart of a Svelte getter for a
 * NON-callback value: a long-lived closure (a document listener, an observer
 * callback, a stack entry) reads `ref.current` and sees the latest render's value
 * without being rebuilt.
 */
export function useLiveRef<T>(value: T): { readonly current: T } {
	const ref = useRef<T>(value);

	useInsertionEffect(() => {
		ref.current = value;
	}, [value]);

	return ref;
}

/**
 * Keeps the `inert` ATTRIBUTE on an element in sync with a boolean, imperatively.
 *
 * Not a JSX prop, because there is no spelling of one that works across this
 * package's peer range: `inert={true}` is dropped with a warning by React 18
 * (which knows no such attribute and refuses to guess), and `inert=""` is
 * rejected by React 19 (which knows it as a boolean). The attribute itself is
 * what `:not([inert])` selectors and assistive technology key on, so it is
 * written straight to the node instead — one mechanism, identical output on 18
 * and 19.
 *
 * The returned callback ref is identity-stable, so React never detaches and
 * reattaches it; it applies the current value the instant a node arrives (which
 * is what covers a node that REMOUNTS while the flag is unchanged), and the
 * layout effect applies every later change to the node already held. Layout, not
 * passive: inertness that lands a frame late is a frame in which a collapsed
 * region is still clickable and still reachable by Tab.
 *
 * Compose it with `useComposedRefs` when the element already has a ref.
 *
 * SSR: an element is never inert in the server HTML — an attribute this hook
 * writes at commit cannot exist before hydration. Divergence from the Svelte
 * source, which SSRs `inert` inline; observable only in the pre-hydration frame.
 */
export function useInertAttribute<T extends Element = HTMLElement>(inert: boolean): RefCallback<T> {
	const nodeRef = useRef<T | null>(null);
	const inertRef = useLiveRef(inert);

	// Block body, never a concise arrow: React 19 reads a returned value as a
	// cleanup function (convention C-3), and `toggleAttribute` returns a boolean.
	const ref = useCallback<RefCallback<T>>(
		(node) => {
			nodeRef.current = node;
			if (node) node.toggleAttribute("inert", inertRef.current);
		},
		[inertRef]
	);

	useIsomorphicLayoutEffect(() => {
		nodeRef.current?.toggleAttribute("inert", inert);
	}, [inert]);

	return ref;
}

export type FlipCardTrigger = "hover" | "click";

export interface FlipCardProps {
	/** Axis of rotation */
	rotate?: "x" | "y";
	/**
	 * What flips the card. `hover` (default) flips on pointer hover and on
	 * keyboard focus; `click` makes the card a toggle button (click, tap,
	 * Enter or Space).
	 */
	trigger?: FlipCardTrigger;
	/**
	 * Whether the back is showing. Seeds the card on mount; changing it later
	 * turns the card the rest of the way. Pair with `onFlip` to keep it in sync
	 * (the React counterpart of the Svelte source's `bind:flipped`).
	 */
	flipped?: boolean;
	/** Called with the new state after every flip, however it happened. */
	onFlip?: (flipped: boolean) => void;
	/** Length of one flip in milliseconds */
	duration?: number;
	/** Light the faces as they turn: a sheen sweeping across and shading edge-on */
	glare?: boolean;
	/** Accessible name for the card (announced in click mode) */
	label?: string;
	/** Additional CSS classes on the card */
	className?: string;
	/** Front face content */
	children?: ReactNode;
	/** Back face content */
	back?: ReactNode;
}

/** Whether an accumulated angle (a whole number of half turns) shows the back. */
export function showsBack(angle: number): boolean {
	return Math.abs(Math.round(angle / 180)) % 2 === 1;
}

/**
 * Which way to turn, from where the pointer crosses the card's edge: the
 * card turns the way the pointer travels, so it seems pushed by it.
 * `entering` is true on enter, false on leave.
 */
export function flipDirection(
	rect: { left: number; top: number; width: number; height: number },
	point: { x: number; y: number },
	axis: "x" | "y",
	entering: boolean
): 1 | -1 {
	const along =
		axis === "y" ? point.x - rect.left - rect.width / 2 : point.y - rect.top - rect.height / 2;
	// Entering from the start side, or leaving through the end side, is
	// travelling toward the end: turn positive.
	const towardEnd = entering ? along < 0 : along >= 0;
	const sign = towardEnd ? 1 : -1;
	// rotateX turns the top away for positive angles: flip the sign so a
	// pointer moving down tips the card down.
	return (axis === "y" ? sign : -sign) as 1 | -1;
}

const INTERACTIVE =
	"a, button, input, select, textarea, label, [role='button'], [contenteditable='true']";

export function FlipCard({
	rotate = "y",
	trigger = "hover",
	flipped = false,
	onFlip,
	duration = 700,
	glare = true,
	label,
	className = "",
	children,
	back,
}: FlipCardProps) {
	const reduced = useReducedMotion();

	/** Accumulated angle: every flip adds a half turn, so it never rewinds. */
	const [angle, setAngle] = useState(() => (flipped ? 180 : 0));
	// Mirrors `angle` synchronously, so two flips inside one render cycle
	// each read the angle the previous one left.
	const angleRef = useRef(angle);
	const showingBack = showsBack(angle);

	const rootRef = useRef<HTMLDivElement | null>(null);
	const liftRef = useRef<HTMLDivElement | null>(null);
	const shadowRef = useRef<HTMLDivElement | null>(null);

	const frontInertRef = useInertAttribute<HTMLDivElement>(showingBack);
	const backInertRef = useInertAttribute<HTMLDivElement>(!showingBack);

	const live = useLiveRef({ onFlip, duration, reduced });

	function setAngleTo(next: number) {
		angleRef.current = next;
		setAngle(next);
	}

	/** The card rises through the middle of the flip and settles; its shadow spreads, then gathers. */
	function lift() {
		const { reduced, duration } = live.current;
		if (reduced) return;
		const opts = { duration, easing: "cubic-bezier(0.33, 1, 0.68, 1)" };
		liftRef.current?.animate?.(
			[
				{ transform: "translateZ(0) scale(1)" },
				{ transform: "translateZ(40px) scale(1.05)", offset: 0.45 },
				{ transform: "translateZ(0) scale(1)" },
			],
			opts
		);
		shadowRef.current?.animate?.(
			[
				{ opacity: 0.35, transform: "translateY(10px) scale(0.92)", filter: "blur(14px)" },
				{
					opacity: 0.18,
					transform: "translateY(26px) scale(0.85)",
					filter: "blur(26px)",
					offset: 0.45,
				},
				{ opacity: 0.35, transform: "translateY(10px) scale(0.92)", filter: "blur(14px)" },
			],
			opts
		);
	}

	function turn(direction: 1 | -1) {
		setAngleTo(angleRef.current + 180 * direction);
		const next = showsBack(angleRef.current);
		live.current.onFlip?.(next);
		lift();
	}

	// A `flipped` changed from outside turns the card the rest of the way.
	// Keyed on the prop alone: an internal flip never re-runs it, and a
	// consumer echoing the new state back through `onFlip` finds the card
	// already there.
	const liveLift = useLiveRef(lift);
	useEffect(() => {
		if (flipped !== showsBack(angleRef.current)) {
			setAngleTo(angleRef.current + 180);
			live.current.onFlip?.(flipped);
			liveLift.current();
		}
	}, [flipped, live, liveLift]);

	// ---- hover mode --------------------------------------------------------

	function pointerCross(event: PointerEvent<HTMLDivElement>, entering: boolean) {
		const root = rootRef.current;
		if (trigger !== "hover" || event.pointerType === "touch" || !root) return;
		const wantBack = entering;
		if (showsBack(angleRef.current) === wantBack) return;
		const dir = flipDirection(
			root.getBoundingClientRect(),
			{ x: event.clientX, y: event.clientY },
			rotate,
			entering
		);
		turn(dir);
	}

	// Keyboard users reach the back by focusing the card, in hover mode too.
	function handleFocus(event: FocusEvent<HTMLDivElement>) {
		if (trigger !== "hover" || showsBack(angleRef.current)) return;
		if (event.target === rootRef.current) turn(1);
	}
	function handleBlur(event: FocusEvent<HTMLDivElement>) {
		// React's onBlur bubbles (focusout); the Svelte source's listener does
		// not, so only the card's own blur counts here.
		if (event.target !== rootRef.current) return;
		if (trigger !== "hover" || !showsBack(angleRef.current)) return;
		const root = rootRef.current;
		if (root && event.relatedTarget instanceof Node && root.contains(event.relatedTarget)) return;
		turn(1);
	}

	// ---- click mode / touch --------------------------------------------------

	/** A click on a link or button inside a face is that control's, not the card's. */
	function isInnerControl(target: EventTarget | null): boolean {
		const root = rootRef.current;
		if (!(target instanceof Element) || !root) return false;
		const control = target.closest(INTERACTIVE);
		return control !== null && control !== root && root.contains(control);
	}

	function handleClick(event: MouseEvent<HTMLDivElement>) {
		// A tap flips a hover card too: touch has no hover to reveal the back.
		const touchOnHover =
			trigger === "hover" && (event.nativeEvent as globalThis.PointerEvent).pointerType === "touch";
		if (trigger !== "click" && !touchOnHover) return;
		if (isInnerControl(event.target)) return;
		turn(1);
	}

	function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
		if (trigger !== "click" || event.target !== rootRef.current) return;
		if (event.key === "Enter" || event.key === " ") {
			event.preventDefault();
			turn(1);
		}
	}

	const style = {
		"--fc-duration": `${duration}ms`,
		"--fc-target": `${angle}deg`,
	} as CSSProperties;

	return (
		<div
			ref={rootRef}
			className={cn("group ft-flip-card relative h-72 w-56 [perspective:1000px]", className)}
			data-axis={rotate}
			data-flipped={showingBack ? "" : undefined}
			data-trigger={trigger}
			style={style}
			role={trigger === "click" ? "button" : "group"}
			tabIndex={0}
			aria-pressed={trigger === "click" ? showingBack : undefined}
			aria-label={label}
			aria-roledescription="flip card"
			onPointerEnter={(e) => pointerCross(e, true)}
			onPointerLeave={(e) => pointerCross(e, false)}
			onFocus={handleFocus}
			onBlur={handleBlur}
			onClick={handleClick}
			onKeyDown={handleKeyDown}
		>
			<div ref={shadowRef} className="ft-flip-card__shadow" aria-hidden="true"></div>

			<div ref={liftRef} className="ft-flip-card__lift size-full [transform-style:preserve-3d]">
				<div className="ft-flip-card__inner relative size-full rounded-2xl [transform-style:preserve-3d]">
					{/* Front */}
					<div
						ref={frontInertRef}
						className="ft-flip-card__face ft-flip-card__front bg-card text-card-foreground absolute size-full overflow-hidden rounded-2xl border [backface-visibility:hidden]"
						aria-hidden={showingBack ? "true" : undefined}
					>
						{children}
						{glare ? <span className="ft-flip-card__light" aria-hidden="true"></span> : null}
					</div>

					{/* Back */}
					<div
						ref={backInertRef}
						className="ft-flip-card__face ft-flip-card__back bg-card text-card-foreground absolute size-full overflow-hidden rounded-2xl border p-4 [backface-visibility:hidden]"
						aria-hidden={showingBack ? undefined : "true"}
					>
						{back}
						{glare ? <span className="ft-flip-card__light" aria-hidden="true"></span> : null}
					</div>
				</div>
			</div>
		</div>
	);
}

// ---- upstream stylesheet (flip-card.css), mounted once per document ----
const FANCY_UI_STYLES = `/* flip-card.css */
/*
 * FlipCard — ported verbatim from the Svelte <style> block. Every rule is
 * anchored on the root class \`.ft-flip-card\`, which the Svelte source already
 * names, so nothing leaks once the compiler-scoped rules become global.
 */

/* The one number everything turns on: the card's rotation. Registered so
   it can transition, and inherited so the faces can light themselves
   from it. */
@property --fc-angle {
	syntax: "<angle>";
	inherits: true;
	initial-value: 0deg;
}

.ft-flip-card {
	--fc-angle: var(--fc-target);
	outline: none;
	-webkit-tap-highlight-color: transparent;
}

.ft-flip-card:focus-visible .ft-flip-card__inner {
	box-shadow: 0 0 0 3px color-mix(in oklab, var(--color-ring, #888) 60%, transparent);
}

.ft-flip-card[data-trigger="click"] {
	cursor: pointer;
}

.ft-flip-card__lift,
.ft-flip-card__inner {
	position: relative;
}

.ft-flip-card[data-axis="y"] .ft-flip-card__inner {
	transform: rotateY(var(--fc-angle));
}

.ft-flip-card[data-axis="x"] .ft-flip-card__inner {
	transform: rotateX(var(--fc-angle));
}

.ft-flip-card[data-axis="y"] .ft-flip-card__back {
	transform: rotateY(180deg);
}

.ft-flip-card[data-axis="x"] .ft-flip-card__back {
	transform: rotateX(180deg);
}

/* The shadow on the "table" under the card. */
.ft-flip-card__shadow {
	position: absolute;
	inset: 8% 6% -4%;
	border-radius: 1.25rem;
	background: rgb(0 0 0 / 0.9);
	opacity: 0.35;
	transform: translateY(10px) scale(0.92);
	filter: blur(14px);
	pointer-events: none;
}

/* ---- light: off unless the browser can compute it ---------------------- */

.ft-flip-card__light {
	display: none;
}

@supports (opacity: calc(sin(30deg))) {
	.ft-flip-card__face {
		/* the face's own turn: the back starts half a turn round */
		--fc-face: var(--fc-angle);
		/* |sin| — 0 facing you, 1 edge-on */
		--fc-edge: max(sin(var(--fc-face)), -1 * sin(var(--fc-face)));
	}

	.ft-flip-card__back {
		--fc-face: calc(var(--fc-angle) + 180deg);
	}

	.ft-flip-card__light {
		display: block;
		position: absolute;
		inset: 0;
		pointer-events: none;
		border-radius: inherit;
		/* a sheen that sweeps across as the face turns, over a shade that
		   deepens as the face goes edge-on */
		background:
			linear-gradient(
				var(--fc-sheen-angle, 105deg),
				transparent 38%,
				rgb(255 255 255 / 0.55) 50%,
				transparent 62%
			),
			rgb(0 0 0 / calc(var(--fc-edge) * 0.55));
		background-size:
			300% 300%,
			100% 100%;
		background-repeat: no-repeat;
		background-position:
			calc(50% - sin(var(--fc-face)) * 45%) calc(50% - sin(var(--fc-face)) * 45%),
			0 0;
	}

	/* the sheen is brightest part-way round, never facing you or edge-on */
	.ft-flip-card__light {
		opacity: calc(min(1, var(--fc-edge) * 2.4));
	}

	.ft-flip-card[data-axis="x"] .ft-flip-card__light {
		--fc-sheen-angle: 15deg;
	}
}

/* ---- motion ---------------------------------------------------------------- */

@media (prefers-reduced-motion: no-preference) {
	.ft-flip-card {
		/* a slight overshoot, so the card lands rather than stops */
		transition: --fc-angle var(--fc-duration) cubic-bezier(0.34, 1.25, 0.64, 1);
	}
}

/* Reduced motion: no turning at all — the faces cross-fade in place. */
@media (prefers-reduced-motion: reduce) {
	/* as specific as the axis rules above, and later, so it wins */
	.ft-flip-card[data-axis] .ft-flip-card__inner,
	.ft-flip-card[data-axis] .ft-flip-card__back {
		transform: none;
	}

	.ft-flip-card__face {
		transition: opacity 0.2s ease;
	}

	.ft-flip-card__front,
	.ft-flip-card[data-flipped] .ft-flip-card__back {
		opacity: 1;
	}

	.ft-flip-card__back,
	.ft-flip-card[data-flipped] .ft-flip-card__front {
		opacity: 0;
	}

	.ft-flip-card__light {
		display: none;
	}
}`;

if (typeof document !== "undefined" && !document.getElementById("ft-flip-card-styles")) {
	const style = document.createElement("style");
	style.id = "ft-flip-card-styles";
	style.textContent = FANCY_UI_STYLES;
	document.head.appendChild(style);
}

export default FlipCard
