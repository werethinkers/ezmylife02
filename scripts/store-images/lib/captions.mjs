// Short, plain captions for each picture. Wording follows docs/design.md: say what people get, sentence case.
const pick = (arr, id, salt = 0) => { let h = salt; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return arr[h % arr.length]; };
const clean = (s) => (s || "").replace(/^[•\-\s]+/, "").replace(/\s+/g, " ").trim();
export function shortSub(s, max = 86) {
  s = clean(s).replace(/\.$/, "");
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const at = Math.max(cut.lastIndexOf(", "), cut.lastIndexOf(": "), cut.lastIndexOf(" with "), cut.lastIndexOf(" and "));
  return (at > 40 ? cut.slice(0, at) : cut.slice(0, cut.lastIndexOf(" "))).replace(/[,:]$/, "");
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export function appCaptions(item, got) {
  const studio = item.category === "studios";
  const give = clean(got.give), get = clean(got.get);
  const c = {};
  c.hero = { h: item.name, s: shortSub(item.summary) };
  c.work = studio
    ? { h: pick(["Answer a few questions", "Tell it about your work", "Start with plain questions"], item.id), s: "Speak or type. The studio asks only what it needs." }
    : got.example
      ? { h: pick(["Start from a ready example", "Fill it in, or try an example", "Your details, filled in fast"], item.id), s: give ? `You give: ${give}` : "Type your details once and reuse them" }
      : { h: pick(["Add your details", "Fill in a few details", "Just the details it needs"], item.id), s: give ? `You give: ${give}` : "Type your details once and reuse them" };
  if (got.work === "promo") c.work = { h: pick(["See what it does", "Everything it does, explained"], item.id), s: shortSub(item.summary) };
  c.result = got.result === "app"
    ? { h: pick(["Your result, right here", "See the answer instantly", "Ready to use in seconds"], item.id, 2), s: get ? `You get ${get}` : shortSub(item.summary) }
    : { h: studio ? "Take the finished result" : pick(["See what you get", "A finished result, not a draft", "Know what comes out"], item.id, 2), s: get ? `You get ${get}` : shortSub(item.summary) };
  c.controls = got.controls === "step2"
    ? { h: "Step by step, in order", s: "Each part is built in turn so nothing is missed" }
    : { h: pick(["Set it up your way", "Every option in one place", "Change any detail in a tap"], item.id, 3), s: got.controls === "options" ? "Pick styles, sizes and settings that suit you" : "Add rows, edit fields and fine-tune the details" };
  c.more = { h: pick(["Everything in one place", "More of what it does"], item.id, 6), s: shortSub(item.summary) };
  c.how = { h: pick(["Three simple steps", "Simple from start to finish"], item.id, 4), s: "Open it, fill it in and get your result" };
  c.desk = { h: pick(["Works on phone and laptop", "Same app on every screen", "Use it anywhere"], item.id, 5), s: "Opens in your browser. Nothing to install." };
  for (const k in c) c[k].h = cap(c[k].h);
  return c;
}

// Websites and cards. `got` comes from capture-site.mjs.
export function siteCaptions(item, got) {
  const card = item.category === "cards-invites";
  const n = got.themes || 0;
  const steps = (got.steps || []).slice(0, 3).map((s) => s.toLowerCase());
  const c = {};
  c.hero = { h: item.name, s: shortSub(item.summary || got.tagline) };
  c.result = card
    ? got.result === "opened"
      ? { h: pick(["A surprise they open", "Made to be opened", "They tap, it opens"], item.id, 2), s: "Send the link on WhatsApp and they open it on their phone" }
      : { h: pick(["Made to be shared", "Every detail in one place", "Ready to send"], item.id, 2), s: "Send the link on WhatsApp and they open it on their phone" }
    : { h: pick(["Everything customers look for", "A full page, ready to share", "Your business, all in one link"], item.id, 2), s: shortSub(item.summary || got.tagline) };
  c.pair = { h: n > 1 ? `${n} designs to choose from` : "Pick the look you like", s: "Same details, a new look in one tap" };
  c.make = { h: pick(["Pick a design, add details", "Made in a few steps", "Fill in a short form"], item.id, 3), s: steps.length ? `Steps: ${steps.join(", ")}` : "Your details go in once. The page is built for you." };
  c.desk = card
    ? { h: pick(["Opens on any screen", "Phone, tablet or laptop"], item.id, 5), s: "They open it from the link. Nothing to install." }
    : { h: pick(["Looks right on every screen", "Phone, tablet or laptop"], item.id, 5), s: "One link for your customers. Nothing to install." };
  for (const k in c) c[k].h = cap(c[k].h);
  return c;
}
