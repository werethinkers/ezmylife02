// Adapted from 21st.dev: Connectors — https://21st.dev/@aadixc0de/components/connectors
// Source code by its author on 21st.dev; imports and Tailwind classes adjusted for this app.
// From chatcn, chat, voice and agent UI for shadcn: https://chatcn.dev

import * as React from "react"
import { forwardRef, createElement, type SVGAttributes, type ForwardRefExoticComponent, type RefAttributes } from "react"
import { cn } from "@/lib/utils"
import { Collapsible } from "@base-ui/react/collapsible"
import { Menu as MenuPrimitive } from "@base-ui/react/menu"

/** chatcn theme variables and utilities this file uses, light and dark. */
const CHATCN_CSS = ":root{--chatcn-accent:var(--chatcn-gray-1000);--chatcn-alpha-300:oklch(0 0 0 / 0.08);--chatcn-alpha-500:oklch(0 0 0 / 0.14);--chatcn-alpha-600:oklch(0 0 0 / 0.2);--chatcn-bg:oklch(1 0 0);--chatcn-bg-subtle:oklch(0.985 0 0);--chatcn-border:var(--chatcn-gray-400);--chatcn-card:oklch(1 0 0);--chatcn-ease-out:cubic-bezier(0.23, 1, 0.32, 1);--chatcn-ease-standard:ease;--chatcn-fg:var(--chatcn-gray-1000);--chatcn-fg-faint:var(--chatcn-gray-700);--chatcn-fg-muted:var(--chatcn-gray-900);--chatcn-fg-subtle:var(--chatcn-gray-800);--chatcn-fill:var(--chatcn-gray-100);--chatcn-fill-hover:var(--chatcn-gray-200);--chatcn-gray-100:oklch(0.970 0 0);--chatcn-gray-1000:oklch(0.145 0 0);--chatcn-gray-200:oklch(0.950 0 0);--chatcn-gray-400:oklch(0.910 0 0);--chatcn-gray-700:oklch(0.700 0 0);--chatcn-gray-800:oklch(0.525 0 0);--chatcn-gray-900:oklch(0.440 0 0);--chatcn-press-scale:0.97;--chatcn-press-scale-icon:0.94;--chatcn-primary:var(--chatcn-gray-1000);--chatcn-primary-fg:var(--chatcn-bg);--chatcn-primary-hover:var(--chatcn-gray-900);--chatcn-radius-lg:12px;--chatcn-radius-md:8px;--chatcn-radius-sm:6px;--chatcn-radius-xs:4px;--chatcn-red:oklch(0.560 0.200 27);--chatcn-scrollbar:var(--chatcn-alpha-500);--chatcn-scrollbar-hover:var(--chatcn-alpha-600);--chatcn-shadow-md:0 0 0 1px oklch(0 0 0 / 0.06), 0 2px 4px -1px oklch(0 0 0 / 0.06), 0 8px 16px -4px oklch(0 0 0 / 0.08);--chatcn-shadow-sm:0 0 0 1px oklch(0 0 0 / 0.06), 0 1px 2px -1px oklch(0 0 0 / 0.06), 0 2px 4px oklch(0 0 0 / 0.04);--chatcn-shadow-sm:0 0 0 1px oklch(0 0 0 / 0.08), 0 1px 2px oklch(0 0 0 / 0.04);--chatcn-surface:oklch(1 0 0)}.dark{--chatcn-accent:var(--chatcn-gray-1000);--chatcn-alpha-300:oklch(1 0 0 / 0.09);--chatcn-alpha-500:oklch(1 0 0 / 0.16);--chatcn-alpha-600:oklch(1 0 0 / 0.24);--chatcn-bg:oklch(0.145 0 0);--chatcn-bg-subtle:oklch(0.178 0 0);--chatcn-border:var(--chatcn-gray-400);--chatcn-card:oklch(0.175 0 0);--chatcn-fg:var(--chatcn-gray-1000);--chatcn-fg-faint:var(--chatcn-gray-700);--chatcn-fg-muted:var(--chatcn-gray-900);--chatcn-fg-subtle:var(--chatcn-gray-800);--chatcn-fill:var(--chatcn-gray-100);--chatcn-fill-hover:var(--chatcn-gray-200);--chatcn-gray-100:oklch(0.195 0 0);--chatcn-gray-1000:oklch(0.970 0 0);--chatcn-gray-200:oklch(0.225 0 0);--chatcn-gray-400:oklch(0.285 0 0);--chatcn-gray-700:oklch(0.500 0 0);--chatcn-gray-800:oklch(0.620 0 0);--chatcn-gray-900:oklch(0.720 0 0);--chatcn-primary:var(--chatcn-gray-1000);--chatcn-primary-fg:var(--chatcn-bg);--chatcn-primary-hover:var(--chatcn-gray-900);--chatcn-red:oklch(0.700 0.175 22);--chatcn-scrollbar:var(--chatcn-alpha-500);--chatcn-scrollbar-hover:var(--chatcn-alpha-600);--chatcn-shadow-md:0 0 0 1px oklch(1 0 0 / 0.09), inset 0 1px 0 oklch(1 0 0 / 0.04), 0 8px 16px -4px oklch(0 0 0 / 0.5);--chatcn-shadow-sm:0 0 0 1px oklch(1 0 0 / 0.08), inset 0 1px 0 oklch(1 0 0 / 0.03), 0 2px 4px oklch(0 0 0 / 0.4);--chatcn-shadow-sm:0 0 0 1px oklch(1 0 0 / 0.08), 0 1px 2px oklch(0 0 0 / 0.4);--chatcn-surface:oklch(0.205 0 0)}.chatcn-focus{}.chatcn-focus:focus-visible{outline: 2px solid var(--chatcn-accent); outline-offset: 2px;}.chatcn-spin{animation: chatcn-spin 0.8s linear infinite;}.chatcn-scroll{scrollbar-width: thin; scrollbar-color: var(--chatcn-scrollbar) transparent;}.chatcn-scroll:hover{scrollbar-color: var(--chatcn-scrollbar-hover) transparent;}.chatcn-scroll::-webkit-scrollbar{width: 10px; height: 10px;}.chatcn-scroll::-webkit-scrollbar-track, .chatcn-scroll::-webkit-scrollbar-corner{background: transparent;}.chatcn-scroll::-webkit-scrollbar-thumb{background-color: var(--chatcn-scrollbar); background-clip: content-box; border: 3px solid transparent; border-radius: 9999px;}.chatcn-scroll::-webkit-scrollbar-thumb:hover{background-color: var(--chatcn-scrollbar-hover);}@keyframes chatcn-spin { to { transform: rotate(360deg); } }@media (prefers-reduced-motion: reduce){:root{--chatcn-press-scale:1;--chatcn-press-scale-icon:1;--chatcn-enter-scale:1}}"
if (typeof document !== "undefined" && !document.getElementById("chatcn-connectors")) {
  const style = document.createElement("style")
  style.id = "chatcn-connectors"
  style.textContent = CHATCN_CSS
  document.head.appendChild(style)
}

/** What the agent may do with a tool: run it, ask first, or never. */
export type ToolPermission = "allow" | "ask" | "deny"

export interface ToolPermissionControlProps
  extends Omit<React.ComponentProps<"div">, "onChange" | "defaultValue"> {
  /** Undefined shows no selection, for a mixed "set all" control. */
  value?: ToolPermission
  onValueChange?: (value: ToolPermission) => void
  /** Accessible name: "create_issue permission". */
  label: string
  disabled?: boolean
}

/* -------------------------------------------------------------------------------------------------
 * Segmented
 * -----------------------------------------------------------------------------------------------*/

interface SettingsSegmentedOption {
  value: string
  label: React.ReactNode
  icon?: React.ReactNode
  /** Show only the icon; `label` becomes the accessible name. */
  iconOnly?: boolean
  disabled?: boolean
}

interface SettingsSegmentedProps
  extends Omit<React.ComponentProps<"div">, "onChange" | "defaultValue"> {
  options: SettingsSegmentedOption[]
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  disabled?: boolean
  size?: "xs" | "sm"
}

interface SettingsRowContextValue {
  labelId: string
  descriptionId?: string
  disabled?: boolean
}

const SettingsRowContext = React.createContext<SettingsRowContextValue | null>(null)

/** Label and description ids of the nearest `SettingsRow`, so a control can name itself. */
function useSettingsRow() {
  return React.useContext(SettingsRowContext)
}

/**
 * Two to four exclusive choices in one track. Native radio inputs underneath: Tab enters the
 * group, arrow keys move and select, and screen readers hear a radio group. The selection moves
 * instantly; it is changed often and from the keyboard.
 */
function SettingsSegmented({
  options,
  value: valueProp,
  defaultValue,
  onValueChange,
  disabled: disabledProp,
  size = "sm",
  className,
  ...props
}: SettingsSegmentedProps) {
  const row = useSettingsRow()
  const disabled = disabledProp ?? row?.disabled
  const [valueState, setValueState] = React.useState(defaultValue ?? options[0]?.value ?? "")
  const value = valueProp ?? valueState
  const name = React.useId()
  return (
    <div
      role="radiogroup"
      aria-labelledby={props["aria-label"] ? undefined : row?.labelId}
      aria-describedby={row?.descriptionId}
      aria-disabled={disabled || undefined}
      data-slot="settings-segmented"
      data-size={size}
      className={cn(
        "bg-(color:--chatcn-fill) inline-flex shrink-0 items-center gap-0.5 p-0.5",
        size === "xs" ? "rounded-(--chatcn-radius-sm)" : "rounded-(--chatcn-radius-md)",
        disabled && "opacity-50",
        className,
      )}
      {...props}
    >
      {options.map((option) => {
        const checked = option.value === value
        return (
          <label
            key={option.value}
            data-checked={checked ? "" : undefined}
            className={cn(
              "relative inline-flex cursor-pointer items-center justify-center gap-1.5 font-medium whitespace-nowrap select-none",
              size === "xs"
                ? "text-[0.75rem]/[1rem] rounded-(--chatcn-radius-xs) h-6 px-2 [&_svg]:size-3.5"
                : "text-[0.8125rem]/[1.25rem] rounded-(--chatcn-radius-sm) h-7 px-2.5 [&_svg]:size-4",
              option.iconOnly && (size === "xs" ? "w-6 px-0" : "w-8 px-0"),
              "text-(color:--chatcn-fg-muted) hover:text-(color:--chatcn-fg) transition-colors duration-150",
              "data-[checked]:bg-(color:--chatcn-card) data-[checked]:text-(color:--chatcn-fg) data-[checked]:shadow-(--chatcn-shadow-sm) data-[checked]:transition-none",
              "has-[:focus-visible]:outline-(color:--chatcn-accent) has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1",
              "has-[:disabled]:pointer-events-none has-[:disabled]:opacity-50",
              "pointer-coarse:min-h-11",
              "forced-colors:data-[checked]:outline-1 forced-colors:data-[checked]:outline-solid",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={checked}
              disabled={disabled || option.disabled}
              aria-label={
                option.iconOnly && typeof option.label === "string" ? option.label : undefined
              }
              onChange={() => {
                if (valueProp === undefined) setValueState(option.value)
                onValueChange?.(option.value)
              }}
              className="sr-only"
            />
            {option.icon ? (
              <span aria-hidden="true" className="grid place-items-center">
                {option.icon}
              </span>
            ) : null}
            {option.iconOnly ? null : <span>{option.label}</span>}
          </label>
        )
      })}
    </div>
  )
}

/* -------------------------------------------------------------------------------------------------
 * ToolPermissionControl
 * -----------------------------------------------------------------------------------------------*/

const PERMISSIONS: { value: ToolPermission; label: string }[] = [
  { value: "allow", label: "Allow" },
  { value: "ask", label: "Ask" },
  { value: "deny", label: "Deny" },
]

/**
 * Allow, Ask or Deny as one small segmented radio group. Arrow keys move and select. The choice
 * swaps instantly: people set a dozen of these in a row.
 */
export function ToolPermissionControl({
  value,
  onValueChange,
  label,
  disabled,
  className,
  ...props
}: ToolPermissionControlProps) {
  return (
    <SettingsSegmented
      size="xs"
      aria-label={label}
      value={value ?? ""}
      onValueChange={(v) => onValueChange?.(v as ToolPermission)}
      disabled={disabled}
      data-slot="tool-permission"
      data-permission={value ?? "mixed"}
      options={PERMISSIONS}
      className={className}
      {...props}
    />
  )
}

/* -------------------------------------------------------------------------------------------------
 * Types
 * -----------------------------------------------------------------------------------------------*/

export type ConnectorStatus =
  | "available"
  | "connecting"
  | "connected"
  | "needs-reauth"
  | "error"
  | "disabled"

export interface ConnectorTool {
  /** Tool name from the server, set in mono: `create_issue`. */
  name: string
  /** Human label: "Create issues". */
  label?: string
  description?: string
  permission: ToolPermission
  /** `read` tools look things up, `write` tools change something. Groups the list. */
  kind?: "read" | "write"
}

export interface Connector {
  id: string
  name: string
  description?: React.ReactNode
  /**
   * The provider's mark. chatcn ships no third-party logos; pass your own image or SVG. Without
   * one, the first letter of the name stands in.
   */
  icon?: React.ReactNode
  /** Groups the directory: "Development", "Productivity". */
  category?: string
  status: ConnectorStatus
  /** Who it is connected as: "aadi@tidewaterpay.com". */
  account?: React.ReactNode
  /** Why the last attempt failed, and what to do. */
  error?: React.ReactNode
  /** Why it is disabled, for the `disabled` status. Default "Managed by your admin". */
  adminNote?: React.ReactNode
  tools?: ConnectorTool[]
}

export interface ConnectorsProps extends Omit<React.ComponentProps<"div">, "children"> {
  connectors: Connector[]
  onConnect?: (id: string) => void
  /** Called after the inline confirmation. */
  onDisconnect?: (id: string) => void
  onReconnect?: (id: string) => void
  onPermissionChange?: (connectorId: string, tool: string, permission: ToolPermission) => void
  /** Set every tool of a connector at once. Falls back to `onPermissionChange` per tool. */
  onPermissionChangeAll?: (connectorId: string, permission: ToolPermission) => void
  /** Show the search field. Default true. */
  searchable?: boolean
  /** Show the All, Connected, Available filter. Default true. */
  filterable?: boolean
  /** A connector whose tools start expanded. */
  defaultExpanded?: string
  /** Something at the end of the toolbar, such as an Add custom connector button. */
  action?: React.ReactNode
}

/* -------------------------------------------------------------------------------------------------
 * Connectors
 * -----------------------------------------------------------------------------------------------*/

type ConnectorFilter = "all" | "connected" | "available"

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
  ["path", {"d":"M4 10.75a6.75 6.75 0 1 0 13.5 0 6.75 6.75 0 1 0-13.5 0"}],
  ["path", {"d":"m15.75 15.75 4.5 4.5"}],
]

const SearchIcon: Icon = /* @__PURE__ */ createIcon("search", iconNode)

type ButtonVariant = "solid" | "outline" | "ghost" | "subtle"

type ButtonSize = "xs" | "sm" | "md" | "lg" | "icon-xs" | "icon-sm" | "icon-md" | "icon-lg"

interface ButtonProps extends React.ComponentProps<"button"> {
  variant?: ButtonVariant
  size?: ButtonSize
}

const base = cn(
  "chatcn-focus inline-flex shrink-0 items-center justify-center gap-1.5 font-medium whitespace-nowrap select-none",
  "ease-(--chatcn-ease-standard) transition-[background-color,color,box-shadow,scale] duration-150",
  "active:scale-(--chatcn-press-scale) active:duration-100 disabled:pointer-events-none disabled:opacity-50",
  "[&_svg]:pointer-events-none [&_svg]:shrink-0",
)

const variants: Record<ButtonVariant, string> = {
  solid: "bg-(color:--chatcn-primary) text-(color:--chatcn-primary-fg) hover:bg-(color:--chatcn-primary-hover)",
  outline: "bg-(color:--chatcn-card) text-(color:--chatcn-fg) shadow-(--chatcn-shadow-sm) hover:bg-(color:--chatcn-fill-hover)",
  ghost: "text-(color:--chatcn-fg-muted) hover:bg-(color:--chatcn-fill-hover) hover:text-(color:--chatcn-fg)",
  subtle: "bg-(color:--chatcn-fill) text-(color:--chatcn-fg) hover:bg-(color:--chatcn-fill-hover)",
}

// Heights follow the control scale: 24, 28, 32, 36. Radii stay concentric inside 12 px surfaces.
const sizes: Record<ButtonSize, string> = {
  xs: "h-6 rounded-(--chatcn-radius-sm) px-2 text-[0.75rem]/[1rem] [&_svg]:size-3.5",
  sm: "h-7 rounded-(--chatcn-radius-sm) px-2.5 text-[0.8125rem]/[1.25rem] [&_svg]:size-3.5",
  md: "h-8 rounded-(--chatcn-radius-md) px-3 text-[0.875rem]/[1.25rem] tracking-[-0.003em] [&_svg]:size-4",
  lg: "h-9 rounded-(--chatcn-radius-md) px-3.5 text-[0.875rem]/[1.25rem] tracking-[-0.003em] [&_svg]:size-4",
  "icon-xs": "size-6 rounded-(--chatcn-radius-sm) active:scale-(--chatcn-press-scale-icon) [&_svg]:size-3.5",
  "icon-sm": "size-7 rounded-(--chatcn-radius-sm) active:scale-(--chatcn-press-scale-icon) [&_svg]:size-3.5",
  "icon-md": "size-8 rounded-(--chatcn-radius-md) active:scale-(--chatcn-press-scale-icon) [&_svg]:size-4",
  "icon-lg": "size-9 rounded-(--chatcn-radius-md) active:scale-(--chatcn-press-scale-icon) [&_svg]:size-4",
}

/** Class names for anything that should look like a button, such as a link. */
function buttonVariants({
  variant = "ghost",
  size = "md",
}: {
  variant?: ButtonVariant
  size?: ButtonSize
} = {}) {
  return cn(base, variants[variant], sizes[size])
}

function Button({
  variant = "ghost",
  size = "md",
  type = "button",
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      data-slot="button"
      data-variant={variant}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
}

const iconNode2: IconNode = [
  ["path", {"d":"m6 6 12 12"}],
  ["path", {"d":"m18 6-3.88 3.88"}],
  ["path", {"d":"M9.88 14.12 6 18"}],
]

const XIcon: Icon = /* @__PURE__ */ createIcon("x", iconNode2)

/* -------------------------------------------------------------------------------------------------
 * ConnectorRow
 * -----------------------------------------------------------------------------------------------*/

export interface ConnectorRowProps extends Omit<React.ComponentProps<"div">, "children"> {
  connector: Connector
  /** Tools panel open state. Controlled. */
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  onConnect?: () => void
  onDisconnect?: () => void
  onReconnect?: () => void
  onPermissionChange?: (tool: string, permission: ToolPermission) => void
  onPermissionChangeAll?: (permission: ToolPermission) => void
}

/* -------------------------------------------------------------------------------------------------
 * Small parts
 * -----------------------------------------------------------------------------------------------*/

/** The provider mark in a quiet frame, or the first letter of the name. Never a colored tile. */
export function ConnectorMark({ name, icon }: { name: string; icon?: React.ReactNode }) {
  return (
    <span
      aria-hidden="true"
      data-slot="connector-mark"
      className={cn(
        "bg-(color:--chatcn-fill) text-(color:--chatcn-fg-muted) rounded-(--chatcn-radius-md) grid size-8 shrink-0 place-items-center overflow-hidden",
        "text-[0.8125rem]/[1.25rem] font-medium [&_img]:size-5 [&_img]:object-contain [&_svg]:size-4",
      )}
    >
      {icon ?? name.trim().charAt(0).toUpperCase()}
    </span>
  )
}

/** The kit's one spinner. 0.8 s per turn, slowed to 1.2 s under reduced motion. */
function Spinner({ className, label }: { className?: string; label?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-slot="spinner"
      className={cn("chatcn-spin size-3.5 shrink-0", className)}
    >
      <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeOpacity="0.2" strokeWidth="1.5" />
      <path
        d="M8 1.75A6.25 6.25 0 0 1 14.25 8"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

const iconNode3: IconNode = [
  ["path", {"d":"m13.74 4.64 6.95 12.17a2 2 0 0 1-1.74 2.99H5.05a2 2 0 0 1-1.74-2.99l6.95-12.17a2 2 0 0 1 3.48 0"}],
  ["path", {"d":"M12 9.25V13"}],
  ["path", {"d":"M12 16.25h.01"}],
]

const TriangleAlertIcon: Icon = /* @__PURE__ */ createIcon("triangle-alert", iconNode3)

const iconNode4: IconNode = [
  ["path", {"d":"M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0"}],
  ["path", {"d":"M12 7.75v5"}],
  ["path", {"d":"M12 16.25h.01"}],
]

const CircleAlertIcon: Icon = /* @__PURE__ */ createIcon("circle-alert", iconNode4)

const iconNode5: IconNode = [
  ["path", {"d":"M7 10.5h10a3 3 0 0 1 3 3V18a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-4.5a3 3 0 0 1 3-3"}],
  ["path", {"d":"M8 7.5V7a4 4 0 0 1 4-4 4 4 0 0 1 4 4v.5"}],
]

const LockIcon: Icon = /* @__PURE__ */ createIcon("lock", iconNode5)

function ConnectorStatusLabel({ connector }: { connector: Connector }) {
  const { status } = connector
  const base = "text-[0.75rem]/[1rem] inline-flex shrink-0 items-center gap-1.5 [&_svg]:size-3.5"
  let content: React.ReactNode = null
  if (status === "connected") {
    content = (
      <span className={cn(base, "text-(color:--chatcn-fg-subtle)")}>
        <span aria-hidden="true" className="bg-(color:--chatcn-fg) size-1.5 rounded-full" />
        Connected
      </span>
    )
  } else if (status === "connecting") {
    content = (
      <span className={cn(base, "text-(color:--chatcn-fg-muted)")}>
        <Spinner />
        Connecting
      </span>
    )
  } else if (status === "needs-reauth") {
    content = (
      <span className={cn(base, "text-(color:--chatcn-fg)")}>
        <TriangleAlertIcon aria-hidden="true" className="text-(color:--chatcn-fg)" />
        Reconnect needed
      </span>
    )
  } else if (status === "error") {
    content = (
      <span className={cn(base, "text-(color:--chatcn-fg)")}>
        <CircleAlertIcon aria-hidden="true" className="text-(color:--chatcn-red)" />
        Couldn't connect
      </span>
    )
  } else if (status === "disabled") {
    content = (
      <span className={cn(base, "text-(color:--chatcn-fg-subtle)")}>
        <LockIcon aria-hidden="true" />
        Off
      </span>
    )
  }
  if (!content) return null
  return (
    <span
      key={status}
      className="inline-flex motion-safe:animate-[chatcn-swap_150ms_var(--chatcn-ease-out)]"
    >
      {content}
    </span>
  )
}

const iconNode6: IconNode = [
  ["path", {"d":"M4.37 13.34A7.76 7.76 0 0 1 14.9 4.81"}],
  ["path", {"d":"m13.89 7.95 2.56-1.08a1.88 1.88 0 0 0 .99-2.47l-1.09-2.55"}],
  ["path", {"d":"M19.63 10.66A7.76 7.76 0 0 1 9.1 19.19"}],
  ["path", {"d":"m10.11 16.05-2.56 1.08a1.88 1.88 0 0 0-.99 2.47l1.09 2.55"}],
]

const RefreshCwIcon: Icon = /* @__PURE__ */ createIcon("refresh-cw", iconNode6)

const iconNode7: IconNode = [
  ["path", {"d":"m6 9.25 4.23 4.23a2.5 2.5 0 0 0 3.54 0L18 9.25"}],
]

const ChevronDownIcon: Icon = /* @__PURE__ */ createIcon("chevron-down", iconNode7)

/* -------------------------------------------------------------------------------------------------
 * Root and trigger
 * -----------------------------------------------------------------------------------------------*/

/** Root. Controlled with `open` and `onOpenChange`, or uncontrolled. Modal by default. */
function Menu(props: MenuPrimitive.Root.Props) {
  return <MenuPrimitive.Root {...props} />
}

/** The button that opens the menu. Pass `render={<Button />}` to use your own element. */
function MenuTrigger(props: MenuPrimitive.Trigger.Props) {
  return <MenuPrimitive.Trigger data-slot="menu-trigger" {...props} />
}

const iconNode8: IconNode = [
  ["path", {"d":"M4.9 12a.6.6 0 1 0 1.2 0 .6.6 0 1 0-1.2 0"}],
  ["path", {"d":"M11.4 12a.6.6 0 1 0 1.2 0 .6.6 0 1 0-1.2 0"}],
  ["path", {"d":"M17.9 12a.6.6 0 1 0 1.2 0 .6.6 0 1 0-1.2 0"}],
]

const EllipsisIcon: Icon = /* @__PURE__ */ createIcon("ellipsis", iconNode8)

/* -------------------------------------------------------------------------------------------------
 * Content
 * -----------------------------------------------------------------------------------------------*/

interface MenuContentProps extends MenuPrimitive.Popup.Props {
  /** Default `bottom`. Flips when there is no room. */
  side?: MenuPrimitive.Positioner.Props["side"]
  /** Default `start`, so the menu lines up with the trigger's leading edge. */
  align?: MenuPrimitive.Positioner.Props["align"]
  /** Gap to the trigger in px. Default 6. */
  sideOffset?: MenuPrimitive.Positioner.Props["sideOffset"]
  alignOffset?: MenuPrimitive.Positioner.Props["alignOffset"]
  container?: MenuPrimitive.Portal.Props["container"]
}

/** Surface shared by popovers and menus: 12 px radius, surface fill, medium shadow. */
const popupSurface = cn(
  "bg-(color:--chatcn-surface) text-(color:--chatcn-fg) shadow-(--chatcn-shadow-md) rounded-(--chatcn-radius-lg) outline-none",
  "max-h-(--available-height) max-w-(--available-width)",
  // Shadows vanish in forced colors; keep an edge.
  "forced-colors:outline-1 forced-colors:outline-solid",
)

/* -------------------------------------------------------------------------------------------------
 * Motion
 *
 * Enter: opacity, scale from 0.96 and 4 px of travel away from the trigger, 180 ms ease-(--chatcn-ease-out),
 * growing out of the trigger through `--transform-origin`. Exit: 140 ms to scale 0.98, no travel.
 * Opened or dismissed with the keyboard, Base UI sets `data-instant` and nothing animates.
 * Reduced motion keeps the fade and drops scale and travel.
 * -----------------------------------------------------------------------------------------------*/

const popupMotion = cn(
  "ease-(--chatcn-ease-out) origin-(--transform-origin) transition-[opacity,scale,translate] duration-180",
  "data-[starting-style]:scale-96 data-[starting-style]:opacity-0",
  "data-[side=bottom]:data-[starting-style]:-translate-y-1 data-[side=top]:data-[starting-style]:translate-y-1",
  "data-[side=left]:data-[starting-style]:translate-x-1 data-[side=right]:data-[starting-style]:-translate-x-1",
  "data-[side=inline-end]:data-[starting-style]:-translate-x-1 data-[side=inline-start]:data-[starting-style]:translate-x-1",
  "data-[ending-style]:scale-98 data-[ending-style]:opacity-0 data-[ending-style]:duration-140",
  "data-[instant]:transition-none",
  "motion-reduce:translate-none! motion-reduce:scale-none!",
)

/** The floating list. Portalled, positioned and at least as wide as its trigger. */
function MenuContent({
  side = "bottom",
  align = "start",
  sideOffset = 6,
  alignOffset = 0,
  container,
  className,
  ...props
}: MenuContentProps) {
  return (
    <MenuPrimitive.Portal container={container}>
      <MenuPrimitive.Positioner
        side={side}
        align={align}
        sideOffset={sideOffset}
        alignOffset={alignOffset}
        className="z-50 outline-none"
      >
        <MenuPrimitive.Popup
          data-slot="menu-content"
          className={cn(
            popupSurface,
            popupMotion,
            "chatcn-scroll min-w-[max(11rem,var(--anchor-width))] overflow-y-auto p-1",
            className,
          )}
          {...props}
        />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  )
}

/* -------------------------------------------------------------------------------------------------
 * Items
 * -----------------------------------------------------------------------------------------------*/

interface MenuItemProps extends MenuPrimitive.Item.Props {
  /** Indent the label to line up with items that have an icon. */
  inset?: boolean
}

/* -------------------------------------------------------------------------------------------------
 * Geometry: a 12 px container with 4 px padding holds 8 px items, so the radii stay concentric.
 * Highlight is instant: menus are used too often for an animated hover.
 * -----------------------------------------------------------------------------------------------*/

const item = cn(
  "group/menu-item rounded-(--chatcn-radius-md) relative flex min-h-8 w-full cursor-default items-center gap-2 px-2 py-1.5",
  "text-[0.875rem]/[1.25rem] tracking-[-0.003em] text-(color:--chatcn-fg) text-start outline-none select-none",
  "data-[highlighted]:bg-(color:--chatcn-fill-hover) data-[popup-open]:bg-(color:--chatcn-fill)",
  "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
  "[&>svg]:text-(color:--chatcn-fg-subtle) data-[highlighted]:[&>svg]:text-(color:--chatcn-fg) [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  "pointer-coarse:min-h-11",
)

/** An action. Put an icon first and a `MenuShortcut` last; both are styled for you. */
function MenuItem({ className, inset, ...props }: MenuItemProps) {
  return (
    <MenuPrimitive.Item
      data-slot="menu-item"
      className={cn(item, inset && "ps-8", className)}
      {...props}
    />
  )
}

function MenuSeparator({
  className,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.Separator>) {
  return (
    <MenuPrimitive.Separator
      data-slot="menu-separator"
      className={cn("bg-(color:--chatcn-border) -mx-1 my-1 h-px", className)}
      {...props}
    />
  )
}

const iconNode9: IconNode = [
  ["path", {"d":"M9.5 3h-3a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h3"}],
  ["path", {"d":"m16.5 16.5 3.09-3.09a2 2 0 0 0 0-2.82L16.5 7.5"}],
  ["path", {"d":"M9.25 12h7.25"}],
]

const LogOutIcon: Icon = /* @__PURE__ */ createIcon("log-out", iconNode9)

function DisconnectConfirm({
  name,
  toolCount,
  onCancel,
  onConfirm,
}: {
  name: string
  toolCount: number
  onCancel: () => void
  onConfirm: () => void
}) {
  const cancelRef = React.useRef<HTMLButtonElement>(null)
  React.useEffect(() => {
    // After the menu closes and returns focus to its trigger.
    const id = window.requestAnimationFrame(() => cancelRef.current?.focus({ preventScroll: true }))
    return () => window.cancelAnimationFrame(id)
  }, [])
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset implies form semantics here
    <div
      role="group"
      aria-label={`Confirm disconnect ${name}`}
      data-slot="connector-confirm"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation()
          onCancel()
        }
      }}
      className={cn(
        "bg-(color:--chatcn-bg-subtle) rounded-(--chatcn-radius-md) ms-11 mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 py-2 ps-3 pe-1.5",
        "ease-(--chatcn-ease-out) transition-[opacity,translate] duration-200 starting:-translate-y-1 starting:opacity-0",
        "motion-reduce:starting:translate-y-0",
      )}
    >
      <p className="text-[0.8125rem]/[1.25rem] text-(color:--chatcn-fg-muted) min-w-48 flex-1 text-pretty">
        Disconnect {name}?{" "}
        {toolCount > 0
          ? `Chats lose access to its ${toolCount} ${toolCount === 1 ? "tool" : "tools"}. Your permission choices are kept.`
          : "Chats lose access to it."}
      </p>
      <div className="flex shrink-0 gap-1.5">
        <Button ref={cancelRef} size="sm" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" variant="solid" onClick={onConfirm}>
          Disconnect
        </Button>
      </div>
    </div>
  )
}

function ConnectorTools({
  connector,
  all,
  onPermissionChange,
  onPermissionChangeAll,
}: {
  connector: Connector
  all: ToolPermission | undefined
  onPermissionChange?: (tool: string, permission: ToolPermission) => void
  onPermissionChangeAll?: (permission: ToolPermission) => void
}) {
  const tools = connector.tools ?? []
  const groups = [
    { key: "read", title: "Read", items: tools.filter((t) => t.kind === "read") },
    { key: "write", title: "Write", items: tools.filter((t) => t.kind === "write") },
    { key: "other", title: undefined, items: tools.filter((t) => !t.kind) },
  ].filter((g) => g.items.length > 0)

  return (
    <div data-slot="connector-tools" className="flex flex-col gap-3 ps-11 pb-4">
      <div className="bg-(color:--chatcn-bg-subtle) rounded-(--chatcn-radius-md) flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-1.5 ps-3 pe-1.5">
        <p className="text-[0.8125rem]/[1.25rem] text-(color:--chatcn-fg-muted)">
          All tools
          {all === undefined ? <span className="text-(color:--chatcn-fg-subtle)"> · mixed</span> : null}
        </p>
        <ToolPermissionControl
          label={`All ${connector.name} tools permission`}
          value={all}
          onValueChange={(permission) => {
            if (onPermissionChangeAll) onPermissionChangeAll(permission)
            else for (const tool of tools) onPermissionChange?.(tool.name, permission)
          }}
        />
      </div>
      {groups.map((group) => (
        <section key={group.key} aria-label={group.title} className="flex flex-col">
          {group.title ? (
            <h4 className="text-[0.75rem]/[1rem] text-(color:--chatcn-fg-subtle) flex h-7 items-center gap-1.5 font-medium">
              {group.title}
              <span className="font-normal tabular-nums">{group.items.length}</span>
            </h4>
          ) : null}
          <ul className="flex flex-col">
            {group.items.map((tool) => (
              <li
                key={tool.name}
                data-slot="connector-tool"
                data-permission={tool.permission}
                className="flex min-h-11 items-center gap-3 py-1.5"
              >
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[0.8125rem]/[1.25rem] text-(color:--chatcn-fg) truncate">
                    {tool.label ?? tool.name}
                  </span>
                  <span className="text-[0.75rem]/[1rem] text-(color:--chatcn-fg-subtle) truncate">
                    {tool.label ? <span className="font-mono">{tool.name}</span> : null}
                    {tool.label && tool.description ? <span aria-hidden="true"> · </span> : null}
                    {tool.description}
                  </span>
                </div>
                <ToolPermissionControl
                  label={`${tool.label ?? tool.name} permission`}
                  value={tool.permission}
                  onValueChange={(permission) => onPermissionChange?.(tool.name, permission)}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/**
 * One connector: mark, name, status and the one action that matters for its state. Connected
 * ones expand into their tools, each with Allow, Ask or Deny. Disconnect asks once, inline.
 */
export function ConnectorRow({
  connector,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  onConnect,
  onDisconnect,
  onReconnect,
  onPermissionChange,
  onPermissionChangeAll,
  className,
  ...props
}: ConnectorRowProps) {
  const [openState, setOpenState] = React.useState(defaultOpen)
  const tools = connector.tools ?? []
  const hasTools = connector.status === "connected" && tools.length > 0
  const open = hasTools && (openProp ?? openState)
  const setOpen = (next: boolean) => {
    if (openProp === undefined) setOpenState(next)
    onOpenChange?.(next)
  }
  const [confirming, setConfirming] = React.useState(false)
  const menuTriggerRef = React.useRef<HTMLButtonElement>(null)

  // Leaving the connected state closes the confirmation.
  React.useEffect(() => {
    if (connector.status !== "connected") setConfirming(false)
  }, [connector.status])

  const { status } = connector
  const secondary =
    status === "error" && connector.error
      ? connector.error
      : status === "disabled"
        ? (connector.adminNote ?? "Managed by your admin")
        : (status === "connected" || status === "needs-reauth") && connector.account
          ? connector.account
          : connector.description

  const set = new Set(tools.map((t) => t.permission))
  const all = set.size === 1 ? tools[0]?.permission : undefined

  return (
    <Collapsible.Root
      open={open}
      onOpenChange={setOpen}
      render={<div />}
      data-slot="connector"
      data-connector-status={status}
      className={cn("group/connector flex flex-col", className)}
      {...props}
    >
      <div className="flex min-h-16 items-center gap-3 py-3">
        <ConnectorMark name={connector.name} icon={connector.icon} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5">
            <span className="text-[0.875rem]/[1.25rem] tracking-[-0.003em] text-(color:--chatcn-fg) truncate font-medium">
              {connector.name}
            </span>
            <span aria-live="polite" className="inline-flex">
              <ConnectorStatusLabel connector={connector} />
            </span>
          </div>
          {secondary ? (
            <p
              className={cn(
                "text-[0.8125rem]/[1.25rem] min-w-0 truncate",
                status === "error" ? "text-(color:--chatcn-fg-muted)" : "text-(color:--chatcn-fg-subtle)",
              )}
            >
              {secondary}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {status === "available" || status === "connecting" ? (
            <Button
              size="sm"
              variant="outline"
              disabled={status === "connecting" || !onConnect}
              onClick={onConnect}
              aria-label={`Connect ${connector.name}`}
              className="min-w-20 pointer-coarse:h-11"
            >
              {status === "connecting" ? <Spinner /> : null}
              {status === "connecting" ? "Connecting" : "Connect"}
            </Button>
          ) : status === "needs-reauth" ? (
            <Button
              size="sm"
              variant="solid"
              onClick={onReconnect}
              aria-label={`Reconnect ${connector.name}`}
              className="pointer-coarse:h-11"
            >
              Reconnect
            </Button>
          ) : status === "error" ? (
            <Button
              size="sm"
              variant="outline"
              onClick={onConnect}
              aria-label={`Try again to connect ${connector.name}`}
              className="pointer-coarse:h-11"
            >
              <RefreshCwIcon />
              Try again
            </Button>
          ) : null}

          {hasTools ? (
            <Collapsible.Trigger
              render={<Button size="sm" />}
              aria-label={`${tools.length} ${tools.length === 1 ? "tool" : "tools"} for ${connector.name}`}
              className="pointer-coarse:h-11"
            >
              <span className="tabular-nums">
                {tools.length} {tools.length === 1 ? "tool" : "tools"}
              </span>
              <ChevronDownIcon
                aria-hidden="true"
                className="ease-(--chatcn-ease-out) transition-transform duration-200 group-data-[open]/connector:rotate-180 motion-reduce:transition-none"
              />
            </Collapsible.Trigger>
          ) : null}

          {status === "connected" || status === "needs-reauth" ? (
            <Menu>
              <MenuTrigger
                ref={menuTriggerRef}
                render={<Button size="icon-sm" />}
                aria-label={`More for ${connector.name}`}
                className="pointer-coarse:size-11"
              >
                <EllipsisIcon />
              </MenuTrigger>
              <MenuContent align="end">
                {onReconnect ? (
                  <MenuItem onClick={onReconnect}>
                    <RefreshCwIcon />
                    Reconnect
                  </MenuItem>
                ) : null}
                {onReconnect ? <MenuSeparator /> : null}
                <MenuItem onClick={() => setConfirming(true)}>
                  <LogOutIcon />
                  Disconnect…
                </MenuItem>
              </MenuContent>
            </Menu>
          ) : null}
        </div>
      </div>

      {confirming ? (
        <DisconnectConfirm
          name={connector.name}
          toolCount={tools.length}
          onCancel={() => {
            setConfirming(false)
            menuTriggerRef.current?.focus()
          }}
          onConfirm={() => {
            setConfirming(false)
            onDisconnect?.()
          }}
        />
      ) : null}

      {hasTools ? (
        <Collapsible.Panel
          className={cn(
            "h-(--collapsible-panel-height) overflow-hidden",
            "ease-(--chatcn-ease-out) transition-[height,opacity] duration-200 motion-reduce:transition-none",
            "data-[ending-style]:h-0 data-[ending-style]:opacity-0 data-[starting-style]:h-0 data-[starting-style]:opacity-0",
          )}
        >
          <ConnectorTools
            connector={connector}
            all={all}
            onPermissionChange={onPermissionChange}
            onPermissionChangeAll={onPermissionChangeAll}
          />
        </Collapsible.Panel>
      ) : null}
    </Collapsible.Root>
  )
}

/**
 * The connector directory: search, a Connected and Available filter, rows grouped by category,
 * and per-tool permissions for anything connected. Provider marks come in through `icon`.
 */
export function Connectors({
  connectors,
  onConnect,
  onDisconnect,
  onReconnect,
  onPermissionChange,
  onPermissionChangeAll,
  searchable = true,
  filterable = true,
  defaultExpanded,
  action,
  className,
  ...props
}: ConnectorsProps) {
  const [query, setQuery] = React.useState("")
  const [filter, setFilter] = React.useState<ConnectorFilter>("all")
  const [expanded, setExpanded] = React.useState<string | undefined>(defaultExpanded)
  const searchRef = React.useRef<HTMLInputElement>(null)
  const q = query.trim().toLowerCase()

  const isOn = (c: Connector) => c.status === "connected" || c.status === "needs-reauth"
  const counts = {
    all: connectors.length,
    connected: connectors.filter(isOn).length,
    available: connectors.filter((c) => !isOn(c)).length,
  }

  const shown = connectors.filter((c) => {
    if (filter === "connected" && !isOn(c)) return false
    if (filter === "available" && isOn(c)) return false
    if (!q) return true
    const desc = typeof c.description === "string" ? c.description.toLowerCase() : ""
    return (
      c.name.toLowerCase().includes(q) ||
      desc.includes(q) ||
      (c.category?.toLowerCase().includes(q) ?? false)
    )
  })

  const useCategories = shown.some((c) => c.category)
  const groups = useCategories
    ? Array.from(
        shown.reduce((map, c) => {
          const key = c.category ?? "Other"
          map.set(key, [...(map.get(key) ?? []), c])
          return map
        }, new Map<string, Connector[]>()),
        ([title, items]) => ({ title: title as string | undefined, items }),
      )
    : [{ title: undefined as string | undefined, items: shown }]

  return (
    <div
      data-slot="connectors"
      className={cn("text-[0.875rem]/[1.25rem] tracking-[-0.003em] text-(color:--chatcn-fg) flex min-w-0 flex-col gap-4", className)}
      {...props}
    >
      {searchable || filterable || action ? (
        <div className="flex flex-wrap items-center gap-2">
          {searchable ? (
            <div
              className={cn(
                "bg-(color:--chatcn-fill) rounded-(--chatcn-radius-md) relative flex h-8 min-w-44 flex-1 items-center gap-2 ps-2.5 pe-1",
                "has-[input:focus-visible]:shadow-[0_0_0_1px_var(--chatcn-gray-900),0_0_0_4px_var(--chatcn-alpha-300)]",
                "pointer-coarse:h-11",
              )}
            >
              <SearchIcon aria-hidden="true" className="text-(color:--chatcn-fg-subtle) size-4 shrink-0" />
              <input
                ref={searchRef}
                type="search"
                aria-label="Search connectors"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && query) {
                    event.stopPropagation()
                    setQuery("")
                  }
                }}
                placeholder="Search connectors, like “Linear”…"
                className="text-[0.8125rem]/[1.25rem] text-(color:--chatcn-fg) placeholder:text-(color:--chatcn-fg-subtle) h-full min-w-0 flex-1 bg-transparent outline-none [&::-webkit-search-cancel-button]:hidden"
              />
              {query ? (
                <Button
                  size="icon-xs"
                  aria-label="Clear search"
                  onClick={() => {
                    setQuery("")
                    searchRef.current?.focus()
                  }}
                >
                  <XIcon />
                </Button>
              ) : null}
            </div>
          ) : null}
          {filterable ? (
            <SettingsSegmented
              aria-label="Show"
              value={filter}
              onValueChange={(v) => setFilter(v as ConnectorFilter)}
              options={[
                { value: "all", label: "All" },
                {
                  value: "connected",
                  label: (
                    <>
                      Connected{" "}
                      <span className="text-(color:--chatcn-fg-subtle) tabular-nums">{counts.connected}</span>
                    </>
                  ),
                },
                { value: "available", label: "Available" },
              ]}
            />
          ) : null}
          {action}
        </div>
      ) : null}

      {shown.length === 0 ? (
        <div className="flex flex-col items-start gap-1 py-8">
          <p className="text-[0.875rem]/[1.25rem] tracking-[-0.003em] text-(color:--chatcn-fg) font-medium">
            {q
              ? `No connectors match “${query.trim()}”`
              : filter === "connected"
                ? "Nothing connected yet"
                : "No connectors"}
          </p>
          <p className="text-[0.8125rem]/[1.25rem] text-(color:--chatcn-fg-muted) text-pretty">
            {q
              ? "Check the spelling, or search by what it does, like “issues” or “docs”."
              : filter === "connected"
                ? "Connect a tool and the assistant can read from it and act in it, with your permission."
                : "Connectors you can add will show up here."}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          {groups.map((group) => (
            <section key={group.title ?? "all"} aria-label={group.title} className="flex flex-col">
              {group.title ? (
                <h3 className="text-[0.75rem]/[1rem] text-(color:--chatcn-fg-subtle) flex h-7 items-center font-medium">
                  {group.title}
                </h3>
              ) : null}
              <div className="divide-(color:--chatcn-border) border-(color:--chatcn-border) flex flex-col divide-y border-t">
                {group.items.map((connector) => (
                  <ConnectorRow
                    key={connector.id}
                    connector={connector}
                    open={expanded === connector.id}
                    onOpenChange={(open) => setExpanded(open ? connector.id : undefined)}
                    onConnect={onConnect ? () => onConnect(connector.id) : undefined}
                    onDisconnect={onDisconnect ? () => onDisconnect(connector.id) : undefined}
                    onReconnect={onReconnect ? () => onReconnect(connector.id) : undefined}
                    onPermissionChange={(tool, permission) =>
                      onPermissionChange?.(connector.id, tool, permission)
                    }
                    onPermissionChangeAll={
                      onPermissionChangeAll
                        ? (permission) => onPermissionChangeAll(connector.id, permission)
                        : undefined
                    }
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

export default Connectors
