import type { SectionId } from "@/components/brand/nav";
import { ModernHeader } from "@/components/modern/ModernHeader";
import { useInLegacyShell } from "@/components/modern/LegacyShell";

/**
 * The site header for pages that are not wrapped in <ModernPage>. They have no dark version, so the header stays light.
 * Pages that belong to a section the URL can't tell (a website or card design page) pass `section`.
 */
export const Navbar = ({ section }: { section?: SectionId | null }) => {
  if (useInLegacyShell()) return null; // the header is already on the page
  return (
    // `contents`: the header sticks to the whole page, not to this wrapper.
    <div className="ez-modern contents">
      <ModernHeader section={section} themed={false} />
    </div>
  );
};
