import { useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Copy, FileText, FileType2, Loader2, MessageCircle, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { clientPatch, staleClientFields, usePrefill, useWriteBack, type WorkClient } from "@/apps/lib/context";
import { ContextBanner } from "@/apps/shell/ContextBanner";
import { NextApps } from "@/apps/shell/NextApps";
import { useWorkspace } from "@/apps/lib/workspace";
import { docFromInvoice } from "@/apps/output/buildDoc";
import { saveFile } from "@/apps/output/save";
import { downloadWord } from "@/apps/lib/files";
import { blocksToMarkdown } from "@/apps/output/fromElement";
import { usePreparedPdf } from "@/apps/output/usePreparedPdf";
import { CONTROL, LABEL } from "@/apps/flagship/softInputs";
import { AppShell } from "@/apps/shell/AppShell";
import { EDIT_COL, EXAMPLE_BTN, FormHead, FormSection, MAIN_CTA, PREVIEW_COL, PREVIEW_STICKY, PreviewFrame, SPLIT, TEXT_BTN, exportBtn } from "@/apps/shell/Workspace";

/*
 * Invoice Generator's own screen for /tool/tool-1: three form sections on the left, the invoice as it will print on
 * the right. The separate "invoice-generator"/"ai-invoice-generator" catalogue ids use InvoiceGenerator.tsx.
 * It is a plain native tool, not an engine app; UsageGate charges it per use. The document it builds comes from
 * docFromInvoice.
 */

const TOOL_ID = "tool-1";

interface InvoiceItem {
  id: number;
  description: string;
  quantity: number;
  rate: number;
  gstRate: number;
}

const money = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDate = (d: string) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");

const plain = (md: string) =>
  md
    .replace(/^#+\s*/gm, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/^\|.*\|$/gm, (l) => (/^\|\s*-/.test(l) ? "" : l.replace(/^\|\s*|\s*\|$/g, "").replace(/\s*\|\s*/g, " · ")))
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const INPUT = cn("mt-1 block h-10 w-full px-3 text-sm font-normal outline-none", CONTROL);
const AREA = cn("mt-1 block w-full px-3 py-2 text-sm font-normal outline-none", CONTROL);

const EXAMPLE_INPUT = [
  "Your Business: Bright Web Studio, GSTIN 27AABCU9603R1ZV",
  "Client: Meridian Textiles Pvt Ltd",
  "Item 1: Website Design — ₹25,000, 18% GST",
  "Item 2: 1 year hosting — ₹3,000, 18% GST",
].join("\n");

const EXAMPLE_OUTPUT = [
  `**Taxable value:** ${money(28000)}`,
  `**GST (18%):** ${money(5040)}`,
  `**Invoice total:** ${money(33040)}`,
].join("\n");

export const InvoiceGeneratorRefined = () => {
  const { profile } = useWorkspace();
  const [companyName, setCompanyName] = useState("");
  const [companyAddress, setCompanyAddress] = useState("");
  const [companyGST, setCompanyGST] = useState("");
  const [clientName, setClientName] = useState("");
  const [clientAddress, setClientAddress] = useState("");
  const [clientGST, setClientGST] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState(`INV-${Date.now().toString().slice(-6)}`);
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split("T")[0]);
  const [dueDate, setDueDate] = useState("");
  const [items, setItems] = useState<InvoiceItem[]>([{ id: 1, description: "", quantity: 1, rate: 0, gstRate: 18 }]);
  const [notes, setNotes] = useState("");
  const [showExample, setShowExample] = useState(false);
  const [copied, setCopied] = useState(false);
  /** Which part of the form is open (0: none). */
  const [open, setOpen] = useState(1);

  // Workspace: your business details and the current client fill in automatically, and the
  // client + invoice totals flow on to Expense Tracker, Tax Estimator, Profit Calculator and
  // the Contract Drafter.
  const filled = useRef<WorkClient | null>(null);
  usePrefill((ctx, p) => {
    filled.current = ctx.client ?? null;
    setCompanyName((v) => v || p.businessName || "");
    setCompanyAddress((v) => v || [p.address, p.city].filter(Boolean).join(", "));
    setCompanyGST((v) => v || p.gstin || "");
    setClientName((v) => v || ctx.client?.name || "");
    setClientAddress((v) => v || ctx.client?.address || "");
    setClientGST((v) => v || ctx.client?.gstin || "");
    if (ctx.engagement?.service && ctx.engagement.fee)
      setItems((it) => (it.length === 1 && !it[0].description ? [{ ...it[0], description: ctx.engagement!.service!, rate: parseFloat(ctx.engagement!.fee!) || 0 }] : it));
  });
  useWriteBack({ clientName, clientAddress, clientGST, invoiceNumber, items }, (v) => {
    const subtotal = v.items.reduce((s, i) => s + i.quantity * i.rate, 0);
    const gst = v.items.reduce((s, i) => s + (i.quantity * i.rate * i.gstRate) / 100, 0);
    return {
      ...(v.clientName ? { client: clientPatch(filled.current, { name: v.clientName, address: v.clientAddress, gstin: v.clientGST }) } : {}),
      ...(subtotal > 0
        ? { lastInvoice: { number: v.invoiceNumber, subtotal, gst, total: subtotal + gst, items: v.items.filter((i) => i.description).map((i) => ({ description: i.description, quantity: i.quantity, rate: i.rate })) } }
        : {}),
    };
  });

  /** Another client's name was typed: the address and GSTIN filled in for the earlier client are theirs. */
  const clearEarlierClient = () => {
    const before = filled.current;
    const stale = staleClientFields(before, clientName, { address: clientAddress, gstin: clientGST });
    if (stale.includes("address")) setClientAddress("");
    if (stale.includes("gstin")) setClientGST("");
    if (stale.length) {
      filled.current = null;
      toast.info(`New client: cleared the ${stale.map((k) => (k === "gstin" ? "GSTIN" : k)).join(" and ")} filled in for ${before?.name}.`);
    }
  };

  const addItem = () => setItems((it) => [...it, { id: Date.now(), description: "", quantity: 1, rate: 0, gstRate: 18 }]);
  const removeItem = (id: number) => setItems((it) => (it.length > 1 ? it.filter((item) => item.id !== id) : it));
  const updateItem = (id: number, field: keyof InvoiceItem, value: string | number) =>
    setItems((it) => it.map((item) => (item.id === id ? { ...item, [field]: value } : item)));

  const subtotal = items.reduce((sum, item) => sum + item.quantity * item.rate, 0);
  const totalGst = items.reduce((sum, item) => sum + (item.quantity * item.rate * item.gstRate) / 100, 0);
  const total = subtotal + totalGst;

  const clear = () => {
    setCompanyName("");
    setCompanyAddress("");
    setCompanyGST("");
    setClientName("");
    setClientAddress("");
    setClientGST("");
    setInvoiceNumber(`INV-${Date.now().toString().slice(-6)}`);
    setInvoiceDate(new Date().toISOString().split("T")[0]);
    setDueDate("");
    setItems([{ id: Date.now(), description: "", quantity: 1, rate: 0, gstRate: 18 }]);
    setNotes("");
  };

  const fillExample = () => {
    setCompanyName("Bright Web Studio");
    setCompanyAddress("MG Road, Bengaluru");
    setCompanyGST("29AABCU9603R1ZV");
    setClientName("Meridian Textiles Pvt Ltd");
    setClientAddress("Andheri East, Mumbai");
    setClientGST("27AABCU9603R1ZV");
    setItems([
      { id: 1, description: "Website design", quantity: 1, rate: 25000, gstRate: 18 },
      { id: 2, description: "1 year hosting", quantity: 1, rate: 3000, gstRate: 18 },
    ]);
  };

  const ready = !!companyName && !!clientName && items.every((item) => item.description && item.rate > 0);
  const invoiceDoc = useMemo(
    () => (ready ? docFromInvoice({ companyName, companyAddress, companyGST, clientName, clientAddress, clientGST, invoiceNumber, invoiceDate, dueDate, items, notes, profile }) : null),
    [ready, companyName, companyAddress, companyGST, clientName, clientAddress, clientGST, invoiceNumber, invoiceDate, dueDate, items, notes, profile],
  );
  const preparedPdf = usePreparedPdf(invoiceDoc, { wait: 1200 });
  const markdown = invoiceDoc ? blocksToMarkdown(invoiceDoc.title, invoiceDoc.blocks) : "";

  const needFirst = () => toast.error("Please fill in your business name, the customer and every item's description and rate");

  const savePdf = () => {
    if (!invoiceDoc) return needFirst();
    if (preparedPdf.state === "ready") void saveFile(preparedPdf.pdf.blob, `${invoiceDoc.fileName}.pdf`, `Invoice ${invoiceNumber}`);
    else if (preparedPdf.state === "error") toast.error("The PDF could not be made on this device.");
    else toast.info("Your PDF is nearly ready — try again in a moment.");
  };
  const saveWord = () => {
    if (!invoiceDoc) return needFirst();
    downloadWord(markdown, invoiceDoc.fileName, `Invoice ${invoiceNumber}`);
  };
  const whatsapp = () => {
    if (!invoiceDoc) return needFirst();
    window.open(`https://wa.me/?text=${encodeURIComponent(plain(markdown).slice(0, 3500))}`, "_blank", "noopener,noreferrer");
  };
  const copy = async () => {
    if (!invoiceDoc) return needFirst();
    try {
      await navigator.clipboard.writeText(plain(markdown));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Copy was blocked by the browser.");
    }
  };

  const toggle = (n: number) => setOpen((o) => (o === n ? 0 : n));
  const grid = "grid grid-cols-1 gap-3 sm:grid-cols-2";
  const pdfBusy = preparedPdf.state === "making" && !preparedPdf.previous;

  return (
    <AppShell toolId={TOOL_ID} intro="Create professional GST-compliant invoices." syncState="local">
      <ContextBanner show={["client"]} tone="soft" />

      <div className={cn(SPLIT, "mt-4")}>
        <div className={EDIT_COL} data-pane="edit">
          <FormHead title="Invoice details">
            <button type="button" onClick={fillExample} className={EXAMPLE_BTN}>
              Fill an example
            </button>
            <button type="button" onClick={clear} className={TEXT_BTN}>
              Clear
            </button>
          </FormHead>

          <FormSection id="invoice-people" n={1} title="Business and client details" done={!!companyName && !!clientName} open={open === 1} onToggle={() => toggle(1)}>
            <div className="space-y-5">
              <div className={grid}>
                <label className={LABEL}>
                  Your business name *
                  <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Your company name" className={INPUT} />
                </label>
                <label className={LABEL}>
                  GSTIN
                  <input value={companyGST} onChange={(e) => setCompanyGST(e.target.value)} placeholder="22AAAAA0000A1Z5" className={INPUT} />
                </label>
                <label className={cn(LABEL, "sm:col-span-2")}>
                  Address
                  <textarea value={companyAddress} onChange={(e) => setCompanyAddress(e.target.value)} placeholder="Company address" rows={2} className={AREA} />
                </label>
              </div>
              <div className={cn(grid, "border-t border-black/[0.06] pt-4 dark:border-white/10")}>
                <label className={LABEL}>
                  Bill to (client) *
                  <input value={clientName} onChange={(e) => setClientName(e.target.value)} onBlur={clearEarlierClient} placeholder="Client/company name" className={INPUT} />
                </label>
                <label className={LABEL}>
                  Client GSTIN
                  <input value={clientGST} onChange={(e) => setClientGST(e.target.value)} placeholder="22AAAAA0000A1Z5" className={INPUT} />
                </label>
                <label className={cn(LABEL, "sm:col-span-2")}>
                  Client address
                  <textarea value={clientAddress} onChange={(e) => setClientAddress(e.target.value)} placeholder="Client address" rows={2} className={AREA} />
                </label>
              </div>
            </div>
          </FormSection>

          <FormSection id="invoice-items" n={2} title="Items and GST rate" done={items.every((item) => item.description && item.rate > 0)} open={open === 2} onToggle={() => toggle(2)}>
            <div className="space-y-3">
              {items.map((item) => (
                <div key={item.id} className="space-y-3 border-b border-black/[0.06] pb-3 dark:border-white/10">
                  <label className={LABEL}>
                    Item or service *
                    <input value={item.description} onChange={(e) => updateItem(item.id, "description", e.target.value)} placeholder="Description" className={INPUT} />
                  </label>
                  <div className="grid grid-cols-3 gap-2.5">
                    <label className={LABEL}>
                      Qty
                      <input
                        type="number"
                        min={1}
                        value={item.quantity}
                        onChange={(e) => updateItem(item.id, "quantity", parseInt(e.target.value, 10) || 1)}
                        onWheel={(e) => e.currentTarget.blur()}
                        placeholder="Qty"
                        className={INPUT}
                      />
                    </label>
                    <label className={LABEL}>
                      Rate (₹)
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={item.rate}
                        onChange={(e) => updateItem(item.id, "rate", parseFloat(e.target.value) || 0)}
                        onWheel={(e) => e.currentTarget.blur()}
                        placeholder="Rate (₹)"
                        className={INPUT}
                      />
                    </label>
                    <label className={LABEL}>
                      GST (%)
                      <input
                        type="number"
                        min={0}
                        max={28}
                        value={item.gstRate}
                        onChange={(e) => updateItem(item.id, "gstRate", parseInt(e.target.value, 10) || 0)}
                        onWheel={(e) => e.currentTarget.blur()}
                        placeholder="GST %"
                        className={INPUT}
                      />
                    </label>
                  </div>
                  <div className="flex min-h-8 items-center justify-between gap-2 text-sm">
                    <span className="font-semibold tabular-nums">{money(item.quantity * item.rate)}</span>
                    {items.length > 1 && (
                      <button type="button" onClick={() => removeItem(item.id)} aria-label={`Remove ${item.description || "item"}`} className={TEXT_BTN}>
                        <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove
                      </button>
                    )}
                  </div>
                </div>
              ))}
              <button type="button" onClick={addItem} className={exportBtn()}>
                <Plus className="h-3.5 w-3.5" aria-hidden /> Add item
              </button>
            </div>
          </FormSection>

          <FormSection id="invoice-terms" n={3} title="Dates and notes" done={!!invoiceNumber && !!invoiceDate} open={open === 3} onToggle={() => toggle(3)}>
            <div className={grid}>
                <label className={cn(LABEL, "sm:col-span-2")}>
                  Invoice number
                  <input value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} className={INPUT} />
                </label>
                <label className={LABEL}>
                  Invoice date
                  <input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} className={INPUT} />
                </label>
                <label className={LABEL}>
                  Due date
                  <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className={INPUT} />
                </label>
                <label className={cn(LABEL, "sm:col-span-2")}>
                  Notes / terms
                  <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Payment terms, bank details, or any additional notes…" rows={3} className={AREA} />
                </label>
            </div>
          </FormSection>

          <div data-export="">
            <button type="button" onClick={savePdf} className={MAIN_CTA}>
              {pdfBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <FileText className="h-4 w-4" aria-hidden />}
              Download invoice PDF · {money(total)}
            </button>
          </div>
        </div>

        <div className={cn(PREVIEW_COL, PREVIEW_STICKY)} data-pane="preview" data-output-ready={ready || undefined}>
          <PreviewFrame
            actions={
              <div className="flex flex-wrap items-center gap-1.5" data-export="">
                <button type="button" className={exportBtn()} onClick={() => void copy()}>
                  {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />} {copied ? "Copied" : "Copy"}
                </button>
                <button type="button" className={exportBtn()} onClick={savePdf}>
                  {pdfBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <FileText className="h-3.5 w-3.5" aria-hidden />} PDF
                </button>
                <button type="button" className={exportBtn()} onClick={saveWord}>
                  <FileType2 className="h-3.5 w-3.5" aria-hidden /> Word
                </button>
                <button type="button" className={exportBtn(true)} onClick={whatsapp}>
                  <MessageCircle className="h-3.5 w-3.5" aria-hidden /> WhatsApp
                </button>
              </div>
            }
          >
            <div className="max-h-[70vh] space-y-5 overflow-y-auto rounded-2xl border border-black/10 bg-white p-5 text-sm text-neutral-900 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-display text-lg font-bold leading-tight">
                  {companyName || <span className="text-neutral-500">Your Company Name</span>}
                </p>
                {companyAddress && <p className="mt-0.5 text-xs text-neutral-600">{companyAddress}</p>}
                {companyGST && <p className="mt-0.5 text-xs text-neutral-600">GSTIN {companyGST}</p>}
              </div>
              <div className="shrink-0 text-right text-xs text-neutral-600">
                <span className="inline-flex rounded-full bg-limePill px-2.5 py-1 text-[11px] font-bold uppercase text-black">Tax invoice</span>
                <p className="mt-1.5 font-semibold text-neutral-900">{invoiceNumber || "—"}</p>
                <p className="mt-0.5">{fmtDate(invoiceDate)}</p>
                {dueDate && <p className="mt-0.5">Due {fmtDate(dueDate)}</p>}
              </div>
            </div>

            <div className="rounded-xl bg-[#FAF7F2] p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Bill to</p>
              <p className="mt-1 font-semibold text-[#111111]">
                {clientName || <span className="font-normal text-neutral-500">Client Name</span>}
              </p>
              {clientAddress && <p className="mt-0.5 text-xs text-neutral-600">{clientAddress}</p>}
              {clientGST && <p className="mt-0.5 text-xs text-neutral-600">GSTIN {clientGST}</p>}
            </div>

            <div>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-black/[0.08] text-left text-neutral-500">
                    <th className="pb-1.5 font-semibold">Item</th>
                    <th className="pb-1.5 text-right font-semibold">Qty</th>
                    <th className="pb-1.5 text-right font-semibold">Rate</th>
                    <th className="pb-1.5 text-right font-semibold">GST</th>
                    <th className="pb-1.5 text-right font-semibold">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06]">
                  {items.some((i) => i.description) ? (
                    items
                      .filter((i) => i.description)
                      .map((i) => (
                        <tr key={i.id} className="text-[#111111]">
                          <td className="py-1.5 pr-2">{i.description}</td>
                          <td className="py-1.5 text-right tabular-nums">{i.quantity}</td>
                          <td className="py-1.5 text-right tabular-nums">{money(i.rate)}</td>
                          <td className="py-1.5 text-right tabular-nums">{i.gstRate}%</td>
                          <td className="py-1.5 text-right tabular-nums">{money(i.quantity * i.rate)}</td>
                        </tr>
                      ))
                  ) : (
                    <tr className="text-neutral-500">
                      <td className="py-1.5" colSpan={5}>
                        Add an item to see it here
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end">
              <div className="w-full max-w-[220px] space-y-1.5">
                <div className="flex items-center justify-between text-xs text-neutral-600">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{money(subtotal)}</span>
                </div>
                <div className="flex items-center justify-between text-xs text-neutral-600">
                  <span>GST</span>
                  <span className="tabular-nums">{money(totalGst)}</span>
                </div>
                <div className="flex items-center justify-between border-t border-black/[0.08] pt-1.5 font-bold text-[#111111]">
                  <span>Grand total</span>
                  <span className="tabular-nums">
                    {money(total)}
                  </span>
                </div>
              </div>
            </div>

            {notes.trim() && (
              <div className="border-t border-black/[0.06] pt-4">
                <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Notes / terms</p>
                <p className="mt-1 whitespace-pre-wrap text-xs text-black/60">{notes}</p>
              </div>
            )}
            </div>
          </PreviewFrame>
        </div>
      </div>

      <section className="panel-surface mt-6 overflow-hidden rounded-3xl">
        <button type="button" onClick={() => setShowExample((v) => !v)} className="flex w-full items-center justify-between gap-3 p-5" aria-expanded={showExample}>
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#C8E967]">
              <Sparkles className="h-4 w-4 text-[#111111]" />
            </div>
            <div className="text-left">
              <p className="text-sm font-semibold text-[#111111] dark:text-white">See an example</p>
              <p className="text-xs text-black/50 dark:text-white/50">{showExample ? "Hide example" : "A GST invoice worked out for you"}</p>
            </div>
          </div>
          <ChevronDown className={cn("h-4 w-4 text-black/40 transition-transform dark:text-white/40", showExample && "rotate-180")} />
        </button>
        {showExample && (
          <div className="grid gap-4 p-5 pt-0 md:grid-cols-2">
            <div className="rounded-2xl border border-black/[0.08] bg-[#FAF7F2] p-4 dark:border-white/10 dark:bg-white/[0.03]">
              <p className="text-[10px] font-bold uppercase tracking-wider text-black/45 dark:text-white/45">If you enter</p>
              <div className="mt-2 whitespace-pre-wrap font-mono text-sm leading-relaxed text-[#111111]/90 dark:text-white/85">{EXAMPLE_INPUT}</div>
            </div>
            <div className="rounded-2xl border border-black/15 bg-[#C8E967]/15 p-4 dark:border-white/15">
              <p className="text-[10px] font-bold uppercase tracking-wider text-black/55 dark:text-white/60">You'll get</p>
              <div className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#111111]/90 dark:text-white/85">{EXAMPLE_OUTPUT}</div>
            </div>
          </div>
        )}
        {showExample && <p className="px-5 pb-5 text-center text-[11px] text-black/45 dark:text-white/40">Example only — your actual invoice is worked out from what you enter above.</p>}
      </section>

      <NextApps toolId={TOOL_ID} variant="refined" pinned={["auto-text-extractor", "tool-12", "tool-2", "tool-19"]} />
    </AppShell>
  );
};

export default InvoiceGeneratorRefined;
