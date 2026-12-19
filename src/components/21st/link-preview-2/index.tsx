// Adapted from 21st.dev: Link Preview — https://21st.dev/@aadixc0de/components/link-preview
// Source code by its author on 21st.dev; imports and Tailwind classes adjusted for this app.
// From chatcn, chat, voice and agent UI for shadcn: https://chatcn.dev

import * as React from "react"
import { forwardRef, createElement, type SVGAttributes, type ForwardRefExoticComponent, type RefAttributes } from "react"
import { cn } from "@/lib/utils"

/** chatcn theme variables and utilities this file uses, light and dark. */
const CHATCN_CSS = ":root{--chatcn-accent:var(--chatcn-gray-1000);--chatcn-alpha-300:oklch(0 0 0 / 0.08);--chatcn-bg-subtle:oklch(0.985 0 0);--chatcn-border-strong:var(--chatcn-gray-600);--chatcn-card:oklch(1 0 0);--chatcn-ease-out:cubic-bezier(0.23, 1, 0.32, 1);--chatcn-ease-standard:ease;--chatcn-fg:var(--chatcn-gray-1000);--chatcn-fg-faint:var(--chatcn-gray-700);--chatcn-fg-muted:var(--chatcn-gray-900);--chatcn-fg-subtle:var(--chatcn-gray-800);--chatcn-fill:var(--chatcn-gray-100);--chatcn-fill-hover:var(--chatcn-gray-200);--chatcn-gray-100:oklch(0.970 0 0);--chatcn-gray-1000:oklch(0.145 0 0);--chatcn-gray-200:oklch(0.950 0 0);--chatcn-gray-600:oklch(0.800 0 0);--chatcn-gray-700:oklch(0.700 0 0);--chatcn-gray-800:oklch(0.525 0 0);--chatcn-gray-900:oklch(0.440 0 0);--chatcn-radius-lg:12px;--chatcn-radius-md:8px;--chatcn-radius-xl:16px;--chatcn-radius-xs:4px;--chatcn-shadow-sm-hover:0 0 0 1px oklch(0 0 0 / 0.08), 0 1px 2px -1px oklch(0 0 0 / 0.08), 0 2px 4px oklch(0 0 0 / 0.06);--chatcn-shadow-sm:0 0 0 1px oklch(0 0 0 / 0.08), 0 1px 2px oklch(0 0 0 / 0.04)}.dark{--chatcn-accent:var(--chatcn-gray-1000);--chatcn-alpha-300:oklch(1 0 0 / 0.09);--chatcn-bg-subtle:oklch(0.178 0 0);--chatcn-border-strong:var(--chatcn-gray-600);--chatcn-card:oklch(0.175 0 0);--chatcn-fg:var(--chatcn-gray-1000);--chatcn-fg-faint:var(--chatcn-gray-700);--chatcn-fg-muted:var(--chatcn-gray-900);--chatcn-fg-subtle:var(--chatcn-gray-800);--chatcn-fill:var(--chatcn-gray-100);--chatcn-fill-hover:var(--chatcn-gray-200);--chatcn-gray-100:oklch(0.195 0 0);--chatcn-gray-1000:oklch(0.970 0 0);--chatcn-gray-200:oklch(0.225 0 0);--chatcn-gray-600:oklch(0.410 0 0);--chatcn-gray-700:oklch(0.500 0 0);--chatcn-gray-800:oklch(0.620 0 0);--chatcn-gray-900:oklch(0.720 0 0);--chatcn-shadow-sm-hover:0 0 0 1px oklch(1 0 0 / 0.12), inset 0 1px 0 oklch(1 0 0 / 0.04), 0 2px 4px oklch(0 0 0 / 0.4);--chatcn-shadow-sm:0 0 0 1px oklch(1 0 0 / 0.08), 0 1px 2px oklch(0 0 0 / 0.4)}.chatcn-focus{}.chatcn-focus:focus-visible{outline: 2px solid var(--chatcn-accent); outline-offset: 2px;}"
if (typeof document !== "undefined" && !document.getElementById("chatcn-link-preview")) {
  const style = document.createElement("style")
  style.id = "chatcn-link-preview"
  style.textContent = CHATCN_CSS
  document.head.appendChild(style)
}

/* -------------------------------------------------------------------------------------------------
 * Types
 * -----------------------------------------------------------------------------------------------*/

export type LinkPreviewState = "loading" | "ready" | "error"

export interface LinkPreviewProps extends Omit<React.ComponentProps<"a">, "title" | "href"> {
  url: string
  title?: React.ReactNode
  description?: React.ReactNode
  /** Publisher name. Defaults to the domain. */
  siteName?: React.ReactNode
  /** Favicon URL. Falls back to a globe. */
  favicon?: string
  /** Open Graph image. Shown at 1.91:1 in the expanded variant. */
  image?: string
  imageAlt?: string
  /** `loading` shows a skeleton in the final layout. `error` falls back to a plain link. */
  state?: LinkPreviewState
  variant?: "compact" | "expanded"
}

/* -------------------------------------------------------------------------------------------------
 * Helpers
 * -----------------------------------------------------------------------------------------------*/

function domainOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return url
  }
}

interface IconProps extends SVGAttributes<SVGSVGElement> {
  /** Width and height. Number means px. Default 24. */
  size?: number | string
  /** Stroke width in viewBox units (24 grid). Default 1.5. */
  strokeWidth?: number | string
  /** Keep the rendered stroke at `strokeWidth` px at any size. */
  absoluteStrokeWidth?: boolean
  /** Stroke color. Default currentColor. */
  color?: string
  /** Accessible name. Renders <title> and sets role="img"; without it the icon is aria-hidden. */
  title?: string
}

type Icon = ForwardRefExoticComponent<IconProps & RefAttributes<SVGSVGElement>>

/** Shape elements an icon may contain. */
type IconElement = "path" | "circle" | "rect" | "ellipse" | "line" | "polyline" | "polygon"

/** An icon's drawing: a flat list of [element, attributes] pairs, lucide compatible. */
type IconNode = ReadonlyArray<readonly [IconElement, Readonly<Record<string, string>>]>

const toPascal = (name: string): string =>
  name
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("")

/**
 * Builds a React icon component from an icon node.
 * `name` is the kebab-case icon name, used for the class `chatcn-icon-<name>` and displayName.
 */
function createIcon(name: string, iconNode: IconNode): Icon {
  // biome-ignore lint/correctness/noComponentHookFactories: runs once per icon at module load
  const Component = forwardRef<SVGSVGElement, IconProps>(function ChatcnIcon(
    {
      size = 24,
      strokeWidth = 1.5,
      absoluteStrokeWidth = false,
      color = "currentColor",
      title,
      className,
      children,
      ...rest
    },
    ref,
  ) {
    const stroke = absoluteStrokeWidth
      ? (Number(strokeWidth) * 24) / Number.parseFloat(String(size))
      : strokeWidth
    const labelled = Boolean(title || rest["aria-label"] || rest["aria-labelledby"])
    return createElement(
      "svg",
      {
        ref,
        xmlns: "http://www.w3.org/2000/svg",
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: color,
        strokeWidth: stroke,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "data-slot": "icon",
        className: className
          ? `chatcn-icon chatcn-icon-${name} ${className}`
          : `chatcn-icon chatcn-icon-${name}`,
        ...(labelled ? { role: "img" } : { "aria-hidden": true }),
        ...rest,
      },
      title ? createElement("title", null, title) : null,
      ...iconNode.map(([tag, attrs], i) => createElement(tag, { key: i, ...attrs })),
      children,
    )
  })
  Component.displayName = `${toPascal(name)}Icon`
  return Component
}

const iconNode: IconNode = [
  ["path", {"d":"M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0"}],
  ["path", {"d":"M12.72 3.8a11.9 11.9 0 0 1 0 16.4 1 1 0 0 1-1.44 0 11.9 11.9 0 0 1 0-16.4 1 1 0 0 1 1.44 0"}],
  ["path", {"d":"M3 12h2.25"}],
  ["path", {"d":"M10.75 12h2.5"}],
  ["path", {"d":"M18.75 12H21"}],
]

const GlobeIcon: Icon = /* @__PURE__ */ createIcon("globe", iconNode)

function Favicon({ src, className }: { src?: string; className?: string }) {
  const [failed, setFailed] = React.useState(false)
  if (!src || failed) {
    return (
      <GlobeIcon
        aria-hidden="true"
        className={cn("text-(color:--chatcn-fg-subtle) size-4 shrink-0", className)}
      />
    )
  }
  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      width={16}
      height={16}
      onError={() => setFailed(true)}
      className={cn("rounded-(--chatcn-radius-xs) size-4 shrink-0 object-contain", className)}
    />
  )
}

const NEW_TAB = <span className="sr-only"> (opens in a new tab)</span>

/** Skeleton blocks are static: no shimmer, no pulse. They mirror the real layout exactly. */
function Bone({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("bg-(color:--chatcn-fill-hover) block rounded-[4px]", className)}
    />
  )
}

const iconNode2: IconNode = [
  ["path", {"d":"M7 7h7.5A2.5 2.5 0 0 1 17 9.5V17"}],
  ["path", {"d":"m7 17 6.46-6.46"}],
]

const ArrowUpRightIcon: Icon = /* @__PURE__ */ createIcon("arrow-up-right", iconNode2)

function Arrow({ className }: { className?: string }) {
  return (
    <ArrowUpRightIcon
      aria-hidden="true"
      className={cn(
        "text-(color:--chatcn-fg-subtle) size-3.5 shrink-0 rtl:-scale-x-100",
        // The arrow leans a pixel toward where the link goes while the card is hovered.
        "ease-(--chatcn-ease-out) transition-[color,translate] duration-150 motion-reduce:transition-colors",
        "group-hover/link:text-(color:--chatcn-fg) group-hover/link:translate-x-px group-hover/link:-translate-y-px",
        "motion-reduce:group-hover/link:translate-none rtl:group-hover/link:-translate-x-px",
        className,
      )}
    />
  )
}

/* -------------------------------------------------------------------------------------------------
 * LinkPreview
 * -----------------------------------------------------------------------------------------------*/

export function LinkPreview({
  url,
  title,
  description,
  siteName,
  favicon,
  image,
  imageAlt = "",
  state = "ready",
  variant = "compact",
  className,
  ...props
}: LinkPreviewProps) {
  const domain = domainOf(url)
  const [imageFailed, setImageFailed] = React.useState(false)
  const expanded = variant === "expanded"

  // An unfurl that failed is still a link. Show it plainly instead of an empty card.
  if (state === "error" || (state === "ready" && !title)) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        data-slot="link-preview"
        data-link-state="error"
        className={cn(
          "chatcn-focus rounded-(--chatcn-radius-xs) text-[0.875rem]/[1.25rem] tracking-[-0.003em] text-(color:--chatcn-fg) inline-flex max-w-full items-center gap-1.5",
          "decoration-(color:--chatcn-border-strong) hover:decoration-(color:--chatcn-accent) underline decoration-1 underline-offset-[0.22em]",
          "ease-(--chatcn-ease-standard) transition-[text-decoration-color] duration-150",
          className,
        )}
        {...props}
      >
        <Favicon src={favicon} className="no-underline" />
        <span className="truncate">{domain}</span>
        {NEW_TAB}
      </a>
    )
  }

  const loading = state === "loading"
  const showImage = expanded && image !== undefined && !imageFailed

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      data-slot="link-preview"
      data-link-state={state}
      data-variant={variant}
      aria-busy={loading || undefined}
      aria-label={loading ? `Loading preview for ${domain}` : undefined}
      className={cn(
        "group/link chatcn-focus bg-(color:--chatcn-card) shadow-(--chatcn-shadow-sm) text-(color:--chatcn-fg) relative flex min-w-0 overflow-hidden",
        "ease-(--chatcn-ease-standard) transition-[box-shadow,background-color,scale] duration-150",
        // A large card presses less than a button: the same feel without the jolt.
        "active:scale-[0.985] active:duration-100 motion-reduce:active:scale-100",
        "[@media(hover:hover)_and_(pointer:fine)]:hover:shadow-(--chatcn-shadow-sm-hover) [@media(hover:hover)_and_(pointer:fine)]:hover:bg-(color:--chatcn-bg-subtle)",
        "forced-colors:outline-1 forced-colors:outline-solid",
        expanded
          ? "rounded-(--chatcn-radius-lg) w-full max-w-md flex-col"
          : "rounded-(--chatcn-radius-md) max-w-md items-center gap-2.5 py-2 ps-2.5 pe-3",
        className,
      )}
      {...props}
    >
      {expanded && (image !== undefined || loading) ? (
        <span className="bg-(color:--chatcn-fill) relative block aspect-[1.91/1] w-full overflow-hidden">
          {showImage && !loading ? (
            <img
              src={image}
              alt={imageAlt}
              loading="lazy"
              ref={(el) => {
                // Already decoded (cache, or loaded before hydration): show it without a fade.
                if (el?.complete && el.naturalWidth > 0) el.setAttribute("data-loaded", "")
              }}
              onLoad={(event) => event.currentTarget.setAttribute("data-loaded", "")}
              onError={() => setImageFailed(true)}
              // Arrives inside the reserved 1.91:1 box with a short fade, so nothing moves.
              className="ease-(--chatcn-ease-out) size-full object-cover opacity-0 transition-opacity duration-200 data-[loaded]:opacity-100"
            />
          ) : null}
          <span
            aria-hidden="true"
            className="bg-(color:--chatcn-alpha-300) pointer-events-none absolute inset-x-0 bottom-0 h-px"
          />
        </span>
      ) : null}

      {expanded ? (
        <span className="flex min-w-0 flex-col gap-1 p-3">
          <span className="text-[0.75rem]/[1rem] text-(color:--chatcn-fg-subtle) flex items-center gap-1.5">
            {loading ? <Bone className="size-4" /> : <Favicon src={favicon} />}
            {loading ? (
              <Bone className="h-3 w-24" />
            ) : (
              <span className="truncate">{siteName ?? domain}</span>
            )}
            {loading ? null : <Arrow className="ms-auto" />}
          </span>
          {loading ? (
            <span className="flex flex-col gap-1.5 py-0.5">
              <Bone className="h-3.5 w-11/12" />
              <Bone className="h-3 w-full" />
              <Bone className="h-3 w-2/3" />
            </span>
          ) : (
            <>
              <span className="text-[0.875rem]/[1.25rem] tracking-[-0.003em] line-clamp-2 font-medium text-pretty">{title}</span>
              {description ? (
                <span className="text-[0.8125rem]/[1.25rem] text-(color:--chatcn-fg-muted) line-clamp-2 text-pretty">
                  {description}
                </span>
              ) : null}
            </>
          )}
        </span>
      ) : (
        <>
          {loading ? <Bone className="size-4" /> : <Favicon src={favicon} />}
          <span className="flex min-w-0 flex-1 items-baseline gap-2">
            {loading ? (
              <>
                <Bone className="h-3.5 w-40" />
                <Bone className="h-3 w-16" />
              </>
            ) : (
              <>
                <span className="text-[0.8125rem]/[1.25rem] min-w-0 truncate font-medium">{title}</span>
                <span className="text-[0.75rem]/[1rem] text-(color:--chatcn-fg-subtle) shrink-0">{domain}</span>
              </>
            )}
          </span>
        </>
      )}

      {loading || expanded ? null : <Arrow />}
      {NEW_TAB}
    </a>
  )
}

export default LinkPreview
