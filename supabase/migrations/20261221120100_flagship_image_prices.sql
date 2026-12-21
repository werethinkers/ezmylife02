-- AI picture apps on the flagship-app function (the studio apps and "Make slide visuals") were priced
-- without is_image, so free credits paid for any number of their pictures instead of the free-image
-- limit. flagship-app now passes isImage when it creates a price row; this marks the rows that exist.
-- (Dev-site bug report T6, 21 Dec 2026.)
UPDATE public.tool_pricing SET is_image = true
WHERE tool_id IN (
  'flagship-image',
  'ai-headshot-studio', 'book-cover-designer', 'car-listing-studio', 'catalogue-photo-studio', 'comic-maker',
  'food-menu-photo-studio', 'home-interior-designer', 'jewellery-shot-studio', 'lifestyle-scene-generator',
  'merchandise-mockup-studio', 'old-photo-restoration', 'packaging-design-studio', 'poster-and-flyer-studio',
  'property-photo-enhancer', 'virtual-model-try-on'
) AND NOT is_image;
