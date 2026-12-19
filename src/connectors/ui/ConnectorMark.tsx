import { SiDropbox, SiFacebook, SiGmail, SiGooglecalendar, SiGoogledrive, SiGooglephotos, SiHubspot, SiInstagram, SiNotion, SiShopify, SiWhatsapp, SiZoho } from "react-icons/si";
import { FaLinkedin } from "react-icons/fa6";
import { TbBrandOnedrive } from "react-icons/tb";
import { RiContactsBook2Fill } from "react-icons/ri";
import type { IconType } from "react-icons";
import { cn } from "@/lib/utils";
import { connectorById } from "../catalog";

const ICONS: Record<string, IconType> = {
  "google-photos": SiGooglephotos, "google-drive": SiGoogledrive, gmail: SiGmail, "google-calendar": SiGooglecalendar, "google-contacts": RiContactsBook2Fill,
  instagram: SiInstagram, facebook: SiFacebook, linkedin: FaLinkedin, dropbox: SiDropbox, onedrive: TbBrandOnedrive, notion: SiNotion,
  whatsapp: SiWhatsapp, "whatsapp-business": SiWhatsapp, zoho: SiZoho, hubspot: SiHubspot, shopify: SiShopify,
};

/** The app's logo on a soft tile in its brand colour. */
export function ConnectorMark({ id, size = 40, className }: { id: string; size?: number; className?: string }) {
  const c = connectorById(id);
  const Icon = ICONS[id];
  return (
    <span className={cn("grid shrink-0 place-items-center rounded-xl", className)} style={{ width: size, height: size, background: `${c?.brand ?? "#888"}1A`, color: c?.brand }} aria-hidden="true">
      {Icon ? <Icon style={{ width: size * 0.55, height: size * 0.55 }} /> : null}
    </span>
  );
}
