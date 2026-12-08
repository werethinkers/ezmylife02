import { useParams, useSearchParams } from "react-router-dom";
import { getProduct } from "@/instant/catalog";
import { ProductRenderer } from "@/instant/renderers";

/** Dev only (not in production builds): one design drawn full screen, for making its preview picture. */
export default function DesignShot() {
  const { id } = useParams();
  const [q] = useSearchParams();
  const p = getProduct(id);
  if (!p) return <p>Unknown design</p>;
  const theme = p.themes.find((t) => t.id === q.get("theme")) ?? p.themes[0];
  return (
    <div id="shot" style={{ background: theme.c.bg, minHeight: "100vh" }}>
      <ProductRenderer product={p} theme={theme} content={p.sample} mode="preview" pageUrl="https://ezyourlife.com/p/your-page" />
    </div>
  );
}
