import { storeImagesFor } from "@/data/storeImages";

/*
 * The store pictures of one item, ready for HeroShowcaseCarousel (the tall preview beside a landing page's hero).
 *
 * Every picture is a 1080x1920 poster: a headline at the top and one of three device layouts under it. The layout
 * decides how the carousel frames it, because a crop that suits one phone cuts the sides off two phones.
 *  - "phone":  one upright phone in the middle
 *  - "pair":   two tilted phones, edge to edge (websites and cards only)
 *  - "laptop": a laptop with a phone in front of it, bottom right
 * Which slide has which layout was measured on all 5,180 pictures (1,040 items, no exceptions): the last one is
 * always the laptop, and on websites and cards the third from last is the pair. Check this again if the pictures
 * are ever redrawn.
 */
export type ShotLayout = "phone" | "pair" | "laptop";
export type HeroShot = { src: string; layout: ShotLayout };

// The headline on these two runs down beside the phone, so no crop can hide it.
const TEXT_BESIDE_PHONE = new Set(["/store-images/speech-therapy_1.webp", "/store-images/full-time-employment-contract_1.webp"]);

export function heroShotsFor(id: string | undefined, kind: "app" | "design"): HeroShot[] {
  const pictures = (id && storeImagesFor(id)?.screenshots) || [];
  return pictures
    .map((src, i): HeroShot => {
      const fromEnd = pictures.length - 1 - i;
      return { src, layout: fromEnd === 0 && i > 0 ? "laptop" : kind === "design" && fromEnd === 2 ? "pair" : "phone" };
    })
    .filter((s) => !TEXT_BESIDE_PHONE.has(s.src));
}
