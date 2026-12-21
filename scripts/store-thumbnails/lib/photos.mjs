// Photos kept in the repo that the thumbnails use, with where the faces sit, so effects land on them.
// Stage boxes are about 372 × 226 CSS px (the photo area of the editor window).
import { pub, asset } from "./common.mjs";

export const PH = {
  couple: pub("sample-photos/engagement.jpg"),
  doctor: pub("business-types/clinic.webp"),
  salon: pub("sample-photos/salon.jpg"),
  gym: pub("sample-photos/gym-website.jpg"),
  yoga: pub("sample-photos/yoga-studio.jpg"),
  baker: pub("sample-photos/home-baker.jpg"),
  wedding: pub("sample-photos/wedding.jpg"),
  party: pub("sample-photos/birthday-party.jpg"),
  surprise: pub("sample-photos/birthday-surprise.jpg"),
  baby: pub("sample-photos/baby-shower.jpg"),
  cafe: pub("business-types/cafe.webp"),
  bakery: pub("business-types/bakery.webp"),
  boutique: pub("business-types/boutique.webp"),
  kirana: pub("business-types/kirana-store.webp"),
  electrician: pub("business-types/electrician.webp"),
  tutor: pub("business-types/home-tutor.webp"),
  tiffin: pub("business-types/tiffin-service.webp"),
  sabzi: pub("business-types/sabzi-thela.webp"),
  mobile: pub("business-types/mobile-repair-shop.webp"),
  salonShop: pub("business-types/salon.webp"),
  startup: pub("business-types/app-startup.webp"),
  sofa: pub("furniture-samples/sofa-photo.jpg"),
  sofaCut: asset("sofa-cutout.png"),
};

/** The couple photo placed so the two faces sit at known spots in a 372 × 226 stage. */
export const COUPLE = { bg: `background-image:url('${PH.couple}');background-size:372px auto;background-position:0 -60px`, her: { x: 122, y: 50, w: 70, h: 90 }, him: { x: 198, y: 28, w: 74, h: 92 } };
/** The doctor photo placed with her face in the middle of the stage. */
export const DOCTOR = { bg: `background-image:url('${PH.doctor}');background-size:520px auto;background-position:-100px -40px`, face: { x: 143, y: 46, w: 88, h: 108 } };

/** A hand-signed name, drawn as one stroke. */
export const SIGNATURE = (color = "#1E3A8A", w = 2.4) => `<svg viewBox="0 0 300 100" style="width:100%;height:100%" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">
<path d="M14,66 C24,30 44,14 46,30 C48,46 30,74 26,80 C40,52 58,34 66,40 C72,45 60,64 70,64 C80,64 84,44 92,46 C98,48 94,62 102,62 C112,62 116,40 126,42 C134,44 126,64 138,62 C150,60 154,30 164,22 C170,18 168,40 162,58 C158,70 170,64 178,56 C186,48 194,46 196,54 C198,62 206,62 214,52 C222,42 230,44 228,56 C226,66 240,62 250,50 C258,40 270,40 284,44"/>
<path d="M40,84 C110,76 190,74 276,80" stroke-width="${w * 0.8}"/></svg>`;

// Small copies for the pixel effects, made by make.mjs before rendering (see makeTiny).
import { join } from "node:path";
import { WORK } from "./paths.mjs";
import { fileUrl } from "./common.mjs";
export const TINY = { couple: fileUrl(join(WORK, "tiny-couple.png")), doctor: fileUrl(join(WORK, "tiny-doctor.png")), yoga: fileUrl(join(WORK, "tiny-yoga.png")) };
export async function makeTiny(sharp, repo) {
  const { mkdirSync } = await import("node:fs");
  mkdirSync(WORK, { recursive: true });
  await sharp(join(repo, "public/sample-photos/engagement.jpg")).resize(44).png().toFile(join(WORK, "tiny-couple.png"));
  await sharp(join(repo, "public/business-types/clinic.webp")).resize(60).png().toFile(join(WORK, "tiny-doctor.png"));
  await sharp(join(repo, "public/sample-photos/yoga-studio.jpg")).resize(40).png().toFile(join(WORK, "tiny-yoga.png"));
}
