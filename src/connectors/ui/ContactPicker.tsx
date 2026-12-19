// Pick a client from Google Contacts, HubSpot or Zoho CRM. Contacts are read while the sheet is open, never stored.
import { useState } from "react";
import { Users } from "lucide-react";
import { CommandPalette, type CommandItem } from "@/components/21st/command-palette-2";
import { EmptyState } from "@/components/21st/empty-state";
import { SkeletonSwap } from "@/components/21st/skeleton-swap";
import { Badge } from "@/components/21st/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/21st/dialog";
import Safe from "@/components/21st/_ui/Safe";
import { toast } from "sonner";
import { contactsFrom, type Contact } from "../actions";
import { useConnectors } from "../useConnectors";
import { useConnectFlow } from "./useConnectFlow";
import { ConnectorMark } from "./ConnectorMark";

export function ContactPicker({ onPick, label = "Pick a client" }: { onPick: (c: Contact) => void; label?: string }) {
  const { list } = useConnectors();
  const { connect, hint } = useConnectFlow();
  const [open, setOpen] = useState(false);
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const [source, setSource] = useState<string>("");
  const sources = list.filter((c) => c.capabilities.includes("contacts") && c.state !== "soon");

  const load = async (id: string) => {
    setSource(id);
    setContacts(null);
    const c = sources.find((s) => s.id === id);
    if (c && c.state !== "connected" && c.auth === "server" && !(await connect(id))) return;
    try {
      setContacts(await contactsFrom(id, hint));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't read contacts.");
      setContacts([]);
    }
  };

  const items: CommandItem[] = (contacts ?? []).map((c, i) => ({ id: String(i), label: c.name, hint: [c.company, c.phone ?? c.email].filter(Boolean).join(" · "), keywords: `${c.email ?? ""} ${c.phone ?? ""} ${c.company ?? ""}` }));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button type="button" disabled={!sources.length} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border px-3 text-sm font-semibold hover:bg-muted disabled:opacity-50">
          <Users className="h-4 w-4" /> {label}
        </button>
      </DialogTrigger>
      <DialogContent className="ez-modern max-w-lg">
        <DialogHeader>
          <DialogTitle>Pick from your contacts</DialogTitle>
          <DialogDescription>Choose where your clients are. We only read them while this is open.</DialogDescription>
        </DialogHeader>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {sources.map((s) => (
            <button key={s.id} type="button" onClick={() => load(s.id)} className={`flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-semibold ${source === s.id ? "border-primary" : "border-border"}`}>
              <ConnectorMark id={s.id} size={22} /> {s.name}
              {s.state === "connected" && <Safe><Badge variant="secondary">On</Badge></Safe>}
            </button>
          ))}
        </div>
        {!source ? (
          <Safe><EmptyState title="Choose an app above" description="Google Contacts, HubSpot or Zoho CRM." icons={[Users]} /></Safe>
        ) : (
          <Safe>
            <SkeletonSwap ready={contacts !== null} lines={5}>
              {contacts && contacts.length === 0 ? (
                <EmptyState title="No contacts found" description="Add a phone number or email to your contacts and try again." icons={[Users]} />
              ) : (
                <CommandPalette open items={items} placeholder="Search by name, phone or company" emptyLabel="No one matches" onSelect={(it: CommandItem) => { const c = contacts?.[Number(it.id)]; if (c) { onPick(c); setOpen(false); } }} />
              )}
            </SkeletonSwap>
          </Safe>
        )}
      </DialogContent>
    </Dialog>
  );
}
export default ContactPicker;
