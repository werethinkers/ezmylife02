import { ModernFooter } from "@/components/modern/ModernFooter";
import { useInLegacyShell } from "@/components/modern/LegacyShell";

/** The site footer for pages that are not wrapped in <ModernPage>. */
const SEOFooter = () => {
  if (useInLegacyShell()) return null; // the footer is already on the page
  return (
    <div className="ez-modern contents">
      <ModernFooter />
    </div>
  );
};

export default SEOFooter;
