// Play Store-style pictures for each item: an icon and 4-6 portrait screenshots.
// Files live in public/store-images/<id>/ (icon.png, 1.png, 2.png ...).
// Listed by hand from that folder: add one line per item when its images are added.
export type StoreImages = { icon?: string; screenshots: string[] };
export const STORE_IMAGES: Readonly<Record<string, StoreImages>> = {
  "ai-photo-enhancer": { icon: "/store-images/ai-photo-enhancer/icon.png", screenshots: ["/store-images/ai-photo-enhancer/1.png", "/store-images/ai-photo-enhancer/2.png", "/store-images/ai-photo-enhancer/3.png", "/store-images/ai-photo-enhancer/4.png", "/store-images/ai-photo-enhancer/5.png"] },
  "birthday-surprise": { icon: "/store-images/birthday-surprise/icon.png", screenshots: ["/store-images/birthday-surprise/1.png", "/store-images/birthday-surprise/2.png", "/store-images/birthday-surprise/3.png", "/store-images/birthday-surprise/4.png"] },
  "business-plan-studio": { icon: "/store-images/business-plan-studio/icon.png", screenshots: ["/store-images/business-plan-studio/1.png", "/store-images/business-plan-studio/2.png", "/store-images/business-plan-studio/3.png", "/store-images/business-plan-studio/4.png", "/store-images/business-plan-studio/5.png", "/store-images/business-plan-studio/6.png"] },
  "emi-calculator": { icon: "/store-images/emi-calculator/icon.png", screenshots: ["/store-images/emi-calculator/1.png", "/store-images/emi-calculator/2.png", "/store-images/emi-calculator/3.png", "/store-images/emi-calculator/4.png", "/store-images/emi-calculator/5.png"] },
  "ghee-brand": { icon: "/store-images/ghee-brand/icon.png", screenshots: ["/store-images/ghee-brand/1.png", "/store-images/ghee-brand/2.png", "/store-images/ghee-brand/3.png", "/store-images/ghee-brand/4.png", "/store-images/ghee-brand/5.png"] },
  "gym-website": { icon: "/store-images/gym-website/icon.png", screenshots: ["/store-images/gym-website/1.png", "/store-images/gym-website/2.png", "/store-images/gym-website/3.png", "/store-images/gym-website/4.png", "/store-images/gym-website/5.png"] },
  "mail-brain": { icon: "/store-images/mail-brain/icon.png", screenshots: ["/store-images/mail-brain/1.png", "/store-images/mail-brain/2.png", "/store-images/mail-brain/3.png", "/store-images/mail-brain/4.png", "/store-images/mail-brain/5.png", "/store-images/mail-brain/6.png"] },
  "pharmacy": { icon: "/store-images/pharmacy/icon.png", screenshots: ["/store-images/pharmacy/1.png", "/store-images/pharmacy/2.png", "/store-images/pharmacy/3.png", "/store-images/pharmacy/4.png", "/store-images/pharmacy/5.png"] },
  "tool-1": { icon: "/store-images/tool-1/icon.png", screenshots: ["/store-images/tool-1/1.png", "/store-images/tool-1/2.png", "/store-images/tool-1/3.png", "/store-images/tool-1/4.png", "/store-images/tool-1/5.png"] },
  "wedding": { icon: "/store-images/wedding/icon.png", screenshots: ["/store-images/wedding/1.png", "/store-images/wedding/2.png", "/store-images/wedding/3.png", "/store-images/wedding/4.png"] },
};

export const storeImagesFor = (id: string): StoreImages | undefined => STORE_IMAGES[id];
