/**
 * Credits for the "Popular to start with" photos on /business (Wikimedia Commons originals,
 * re-encoded to .webp). CC BY and CC BY-SA need a visible credit reachable from the page; CC0 does
 * not, but is listed too. Source notes: public/business-types/CREDITS.md.
 */
export const LICENCES: Record<string, string> = {
  CC0: "https://creativecommons.org/publicdomain/zero/1.0/",
  "CC BY 2.0": "https://creativecommons.org/licenses/by/2.0/",
  "CC BY-SA 3.0": "https://creativecommons.org/licenses/by-sa/3.0/",
  "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
};

export const PHOTO_CREDITS: { what: string; title: string; author: string; licence: keyof typeof LICENCES }[] = [
  { what: "Bakery", title: "Cake display cases with cakes and pastries in Brastads Bageri 1.jpg", author: "W.carter", licence: "CC BY-SA 4.0" },
  { what: "Kirana store", title: "DFC 2489 convenience store at night", author: "PattayaPatrol", licence: "CC BY-SA 4.0" },
  { what: "Sabzi thela", title: "India - Koyambedu Market - Faces 01 (3983959747).jpg", author: "McKay Savage", licence: "CC BY 2.0" },
  { what: "Salon", title: "Beauty salon In Mashhad.jpg", author: "Mostafameraji", licence: "CC0" },
  { what: "Tiffin service", title: "Lady's finger Sambar for lunch.jpg", author: "Dprabhakar4190", licence: "CC BY-SA 4.0" },
  { what: "Clinic", title: "Middle-aged female doctor working on a laptop at home", author: "Shixart1985", licence: "CC BY 2.0" },
  { what: "Mobile repair shop", title: "Ancienne boucherie, rue Cail et rue Perdonnet 01.jpg", author: "Coyau", licence: "CC BY-SA 3.0" },
  { what: "Home tutor", title: "Tutoring Chemistry.jpg", author: "Preply.com Images", licence: "CC BY 2.0" },
  { what: "Boutique", title: "ArtAmbient boutique interior Arta.jpg", author: "Steffen Mokosch", licence: "CC BY-SA 4.0" },
  { what: "Electrician", title: "Electrician - Flickr - garryknight.jpg", author: "Garry Knight", licence: "CC BY 2.0" },
  { what: "Cafe", title: "Coffee shop 2 - Wellington, New Zealand.jpg", author: "Daderot", licence: "CC0" },
  { what: "App or startup", title: "Helloquence-61189.jpg", author: "helloquence", licence: "CC0" },
];

export const commonsSearch = (title: string) =>
  `https://commons.wikimedia.org/w/index.php?search=${encodeURIComponent(title.replace(/\.jpg$/i, ""))}`;
