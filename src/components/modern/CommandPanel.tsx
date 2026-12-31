import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Command } from "cmdk";
import { CornerDownLeft, Search } from "lucide-react";
import { useToolsCatalog, type CatalogTool } from "@/hooks/useToolsCatalog";
import { usePricingMap } from "@/hooks/usePricingMap";
import { useProducts } from "@/instant/useProducts";
import { useAppCountLabel } from "@/lib/appCount";
import { STUDIO_IDS } from "@/data/studios";
import { POPULAR_STUDIO_IDS } from "@/data/studioPicks";
import { categoriesOf } from "@/data/goals";
import { placedIn } from "@/data/placements";
import { CREDIT_PACKS } from "@/data/creditPacks";
import { toDesignLite } from "./designLite";
import { OverlayClose, OverlayTitle, PopModal } from "./Overlay";
import { creditsShort, toolChip } from "./styles";

interface Hit {
  key: string;
  label: string;
  sub: string;
  to: string;
}

/** Name match first, then a name that starts with the search, then the rest. */
const rankBy = (name: string, q: string) => {
  const n = name.toLowerCase();
  return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : 3;
};
const best = <T,>(xs: T[], name: (x: T) => string, q: string, limit: number) =>
  xs
    .map((x, i) => ({ x, i, r: rankBy(name(x), q) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .slice(0, limit)
    .map((v) => v.x);

export default function CommandPanel({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const countLabel = useAppCountLabel();
  const { data: catalog = [] } = useToolsCatalog();
  const { costOf } = usePricingMap();
  const { list } = useProducts();
  const [text, setText] = useState("");
  useEffect(() => {
    if (open) setText("");
  }, [open]);

  const q = text.trim().toLowerCase();
  const signature = list.length;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- useProducts builds a new list on every render
  const designs = useMemo(() => list.map(toDesignLite), [signature]);
  const live = useMemo(() => catalog.filter((t) => t.is_live), [catalog]);
  const studios = live.filter((t) => STUDIO_IDS.has(t.id)).length;
  const sites = designs.filter((d) => d.site).length;

  const pages: Hit[] = [
    { key: "p-home", label: "Home", sub: "Start page", to: "/" },
    { key: "p-tools", label: "Tools", sub: `${countLabel} AI apps and studios`, to: "/ai-apps" },
    { key: "p-studios", label: "Studios", sub: studios ? `${studios} step-by-step studios` : "Step-by-step studios", to: "/studios" },
    { key: "p-websites", label: "Websites", sub: `${sites} website designs`, to: "/websites" },
    { key: "p-cards", label: "Cards & Invites", sub: `${designs.length - sites} wedding, festival and visiting cards`, to: "/cards" },
    { key: "p-credits", label: "Credits", sub: `₹${CREDIT_PACKS[0].inr} = ${CREDIT_PACKS[0].credits} credits`, to: "/credits" },
    { key: "p-creators", label: "For creators", sub: "Earn on every sale you bring", to: "/creators" },
    { key: "p-list", label: "List your app", sub: "Put your web app in our store", to: "/list-your-app" },
    { key: "p-about", label: "About", sub: "Our story and contact", to: "/about" },
  ];

  const toolHit = (t: CatalogTool): Hit => ({ key: t.id, label: t.name, sub: `${toolChip(t)} · ${creditsShort(costOf(t.id))}`, to: `/tool/${t.id}` });
  const hits: Hit[] = q
    ? [
        ...best(
          live.filter((t) => `${t.name} ${t.description} ${categoriesOf(t).join(" ")} ${(t.tool_types ?? []).join(" ")}`.toLowerCase().includes(q)),
          (t) => t.name,
          q,
          8,
        ).map(toolHit),
        ...best(
          designs.filter((d) => `${d.name} ${d.tagline} ${d.categoryName}`.toLowerCase().includes(q)),
          (d) => d.name,
          q,
          6,
        ).map((d) => ({ key: `d-${d.id}`, label: d.name, sub: `${d.site ? "Website" : "Card"} · ${d.categoryName} · ${creditsShort(d.credits)}`, to: `/make/${d.id}` })),
        ...pages.filter((p) => `${p.label} ${p.sub}`.toLowerCase().includes(q)),
      ]
    : [
        ...[...placedIn(live, "home-start"), ...POPULAR_STUDIO_IDS.map((id) => live.find((t) => t.id === id))]
          .filter((t, i, all): t is CatalogTool => !!t && all.findIndex((x) => x?.id === t.id) === i)
          .slice(0, 6)
          .map(toolHit),
        ...pages,
      ];

  const go = (to: string) => {
    onOpenChange(false);
    navigate(to);
  };

  return (
    <PopModal open={open} onOpenChange={onOpenChange} top className="max-w-xl overflow-hidden">
      <OverlayTitle className="sr-only">Search the store</OverlayTitle>
      <Command shouldFilter={false} loop label="Search the store">
        <div className="flex items-center gap-3 border-b border-black/[0.08] px-4 py-3.5 dark:border-white/10">
          <Search className="h-4 w-4 shrink-0 text-black/50 dark:text-white/50" aria-hidden />
          <Command.Input
            value={text}
            onValueChange={setText}
            autoFocus
            placeholder={`Search ${countLabel} apps, studios, websites, or invites…`}
            className="w-full min-w-0 bg-transparent text-base outline-none placeholder:text-black/50 sm:text-sm dark:placeholder:text-white/50"
          />
          <kbd className="hidden shrink-0 rounded-lg bg-black/[0.06] px-2 py-1 font-sans text-xs sm:block dark:bg-white/10">ESC</kbd>
          <OverlayClose className="sm:hidden" />
        </div>
        <Command.List className="max-h-[min(20rem,60dvh)] overflow-y-auto p-2">
          <Command.Empty className="p-6 text-center text-sm text-black/60 dark:text-white/60">No matches found.</Command.Empty>
          {hits.map((h) => (
            <Command.Item
              key={h.key}
              value={h.key}
              onSelect={() => go(h.to)}
              className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left data-[selected=true]:bg-black/[0.05] dark:data-[selected=true]:bg-white/10"
            >
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{h.label}</span>
                <span className="block truncate text-xs text-black/60 dark:text-white/60">{h.sub}</span>
              </span>
              <CornerDownLeft className="h-3.5 w-3.5 shrink-0 opacity-40" aria-hidden />
            </Command.Item>
          ))}
        </Command.List>
      </Command>
    </PopModal>
  );
}
