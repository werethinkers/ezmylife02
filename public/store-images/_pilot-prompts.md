# ezyourlife store images — design and pilot prompts

## The look (applies to every image)

- **Screenshots:** portrait 9:16 (1080×1920), like a Google Play phone screenshot.
- **Top third:** a short bold caption (2 to 5 words) in white, heavy rounded sans-serif, with one smaller subline. No logos.
- **Below the caption:** a modern Android phone (thin black bezel, punch-hole camera), upright and slightly overlapping the bottom edge. Its screen shows the real app screen for that item.
- **Background:** a smooth two-tone gradient with soft blurred shapes. Each type gets its own colour:
  - Tools: deep indigo to electric blue
  - Studios: deep violet to magenta
  - Cards: coral to warm pink
  - Invites: maroon to gold
  - Websites: teal to sky blue
- **Screen content:** clean, modern, light-mode UI with rounded cards. Use Indian context (₹, Indian names and cities), with readable, correctly spelt text. Never show placeholder lorem ipsum.
- **Icon:** 1:1 square (1024×1024) app icon with rounded corners, the type's gradient, and one bold white glyph. No text, and no phone.

## Shot list per type

| Type | Images |
|---|---|
| Tool (5) | 1 hero/what it does · 2 the input form · 3 the result · 4 a key feature up close · 5 share/download (PDF, WhatsApp) |
| Studio (6) | 1 hero · 2 step 1 · 3 step 2 · 4 the full output · 5 one section in depth · 6 export/share |
| Card (4) | 1 the opening screen · 2 the interactive moment · 3 the letter and photos · 4 sending on WhatsApp |
| Invite (4) | 1 the cover · 2 event details and map · 3 RSVP on WhatsApp · 4 countdown/gallery |
| Website (5) | 1 home page hero · 2 services and prices · 3 gallery/team · 4 enquiry form/WhatsApp · 5 laptop and phone together |

Plus one icon per item.

## Prompt template

> Google Play Store screenshot, portrait 9:16. {GRADIENT} gradient background with soft blurred shapes. At the top, bold white rounded sans-serif caption "{CAPTION}" with a smaller subline "{SUBLINE}". Below, a modern Android phone with a thin black bezel and punch-hole camera shows {SCREEN}. Clean, modern light-mode app UI, rounded cards, crisp readable correctly spelt text, Indian context (₹). Professional app-store marketing style, high detail, no watermark, no extra logos.

Icon template:

> App icon, 1:1, rounded square, {GRADIENT} gradient, a single bold white {GLYPH} glyph in the centre, subtle depth and soft shadow, flat modern style, no text.

## Pilot items (10 items, 50 screenshots + 10 icons)

### 1. Invoice Generator (`tool-1`) — Tool. Icon glyph: receipt with ₹
1. "GST Invoices in Seconds" / "Tax-ready bills for your business" — a finished invoice for "Sharma Traders" with GST lines and total ₹23,600
2. "Just Fill the Details" / "Customer, items, GST rate" — a form with customer name, items, quantity, price and a GST 18% dropdown
3. "CGST & SGST Worked Out" / "No more manual maths" — a summary card: subtotal ₹20,000, CGST ₹1,800, SGST ₹1,800, total ₹23,600
4. "Your Logo, Your Brand" / "Professional bills every time" — invoice header with business logo, GSTIN and bank details
5. "Share as PDF on WhatsApp" / "Get paid faster" — a share sheet with PDF and WhatsApp options over the invoice

### 2. EMI Calculator (`emi-calculator`) — Tool. Icon glyph: calculator with a house
1. "Know Your EMI Instantly" / "Home, car or personal loans" — a big result "₹21,494 / month" for a ₹25 lakh home loan
2. "Loan, Rate, Tenure" / "Three sliders, that's it" — sliders: ₹25,00,000, 8.5% interest, 20 years
3. "See Total Interest" / "Principal vs interest" — a donut chart: principal ₹25L, interest ₹26.6L
4. "Year-by-Year Table" / "Track every rupee" — a repayment table showing year, principal, interest and balance
5. "Compare & Share" / "Send it to family on WhatsApp" — two loan options side by side, with a share button

### 3. AI Photo Enhancer (`ai-photo-enhancer`) — Tool. Icon glyph: sparkle over a photo
1. "Blurry to Brilliant" / "AI photo enhancement" — a before/after split slider of an old family portrait
2. "Upload Any Photo" / "From gallery or camera" — an upload screen with photo thumbnails
3. "Sharper Faces, Better Colour" / "In one tap" — a close-up comparison of a face, before and after
4. "Restore Old Memories" / "Scratches and fade fixed" — a restored vintage wedding photo
5. "Download in HD" / "Share anywhere" — a download button with an HD badge and share options

### 4. Business Plan Studio (`business-plan-studio`) — Studio. Icon glyph: document with a rising bar chart
1. "Bank-Ready Business Plan" / "From a few guided answers" — a cover page of "Chai Point Express — Business Plan"
2. "Step 1: Describe Your Business" / "Name, city, idea" — a form with "Chai Point Express", "Indore, Madhya Pradesh" and an idea text box
3. "Step 2: Customers & Money" / "Stage, funding, pricing" — a form with a stage dropdown "Building / pre-launch" and funding fields
4. "Your Full Plan, Ready" / "Every section written" — a table of contents: Summary, Market, Operations, Financials, Funding
5. "Numbers Worked Out" / "Projections in tables" — a 3-year projection table with revenue and profit rows, and a bar chart
6. "Export to PDF & Word" / "Take it to your bank" — export buttons for PDF and DOCX over a plan preview

### 5. Mail Brain (`mail-brain`) — Studio. Icon glyph: envelope with a small brain
1. "Your Inbox, Read for You" / "Summaries, tasks, replies" — an inbox list where each mail has a one-line AI summary
2. "Connect Gmail Safely" / "See the price first" — a connect-Gmail screen with "0.08 credits a mail"
3. "Every Mail Summarised" / "Know what matters" — one mail opened with a summary card and key points
4. "Tasks & Reminders Pulled Out" / "Nothing slips" — a task list extracted from mails, with due dates
5. "Reply Drafts Ready" / "Edit and send" — a drafted reply under an original mail
6. "Daily Digest" / "One look each morning" — a morning digest card with counts of urgent, tasks and FYI

### 6. Birthday Surprise (`birthday-surprise`) — Card. Icon glyph: gift box with a candle
1. "A Gift They Tap Open" / "Birthday surprise page" — a wrapped gift screen with "Rahul sent you a birthday surprise" and "Tap to open your surprise"
2. "Blow Out the Candles" / "Make a wish" — a cake with 25 candles and the hint "Tap the cake to blow out the candles"
3. "Your Letter & Photos" / "Memories they'll keep" — a letter to Priya above a swipeable photo strip (Goa beach, Manali hills)
4. "Send on WhatsApp" / "Ready in 2 minutes" — a WhatsApp chat showing the shared surprise link and a happy reply

### 7. Wedding Invitation (`wedding`) — Invite. Icon glyph: two rings with a marigold
1. "Your Wedding, One Link" / "Beautiful digital invite" — an elegant maroon-and-gold cover: "Aarav weds Ananya"
2. "Every Function, Every Venue" / "Haldi, Mehendi, Sangeet, Shaadi" — an event timeline with dates and a venue map pin
3. "RSVPs on WhatsApp" / "Know who's coming" — an RSVP list with guest counts and WhatsApp replies
4. "Countdown to the Big Day" / "Share the excitement" — a countdown timer (12 days 06 hrs) with couple photos

### 8. Gym Website (`gym-website`) — Website. Icon glyph: dumbbell
1. "Your Gym, Online Today" / "Website ready in minutes" — a gym home page "Apex Fitness" with a "Join" button
2. "Plans & Prices" / "Monthly, quarterly, yearly" — membership plan cards at ₹1,499, ₹3,999 and ₹12,999
3. "Show Trainers & Facilities" / "Build trust" — trainer profiles and facility chips (Cardio deck, Steam & showers)
4. "Free-Trial Leads" / "Straight to WhatsApp" — a "Claim free 1-day pass" form, with the WhatsApp enquiry arriving
5. "Looks Great Everywhere" / "Phone and laptop" — a laptop and phone showing the same gym site (no phone frame needed at the top)

### 9. Pharmacy / Medical Store (`pharmacy`) — Website. Icon glyph: medicine cross with a pill
1. "Your Medical Store, Online" / "Orders on WhatsApp" — a pharmacy home page "Shree Medicals" with timings
2. "Send Prescription on WhatsApp" / "One tap" — a prescription photo upload button that opens WhatsApp
3. "Home Delivery" / "Nearby customers order easily" — a delivery-area section with a map and delivery hours
4. "Health Products & Offers" / "Show what you stock" — product category cards (Baby care, Diabetes, Ayurveda)
5. "Looks Great Everywhere" / "Phone and laptop" — a laptop and phone showing the site

### 10. Pure Ghee Brand (`ghee-brand`) — Website. Icon glyph: ghee jar with a drop
1. "Sell Your Ghee Online" / "A brand website in minutes" — a home page "Gau Amrit A2 Ghee" with a golden jar hero
2. "Products & Prices" / "500 ml, 1 L, gift packs" — product cards with ₹ prices and "Order on WhatsApp"
3. "Your Story, Your Farm" / "Bilona method, desi cows" — a story section with farm photos
4. "Orders on WhatsApp" / "No app needed" — a WhatsApp order message arriving
5. "Looks Great Everywhere" / "Phone and laptop" — a laptop and phone showing the site

## Output

Saved to `ezmylife02\public\store-images\<item-id>\` as `icon.webp` and `1.webp` … `6.webp`.
