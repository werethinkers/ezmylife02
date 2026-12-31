import { memo } from "react";
import { cn } from "@/lib/utils";

/*
 * Hand-drawn doodles around the picture of a catalogue card. ART holds the drawings, SETS says which three go together
 * for a subject, and src/components/modern/cardFacts.ts picks the subject of each app, studio, website and card.
 * To add one: draw it in a 40 x 40 box (ink outline 2.2, round ends, offset fills in the four pastels below), then use its name in a set.
 * "P" stands for paper: white, and a dark sheet in dark mode, so the ink lines on it stay visible.
 */

const LIME = "#C8E967";
const PINK = "#F472D0";
const SUN = "#FDE68A";
const SKY = "#BAE6FD";
const P = "var(--doodle-paper)";
const dot = (x: number, y: number, r = 1.5, fill = "currentColor") => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;

/** The inside of each drawing. All fixed text from this file, nothing from users. */
const ART = {
  // Money and papers
  receipt: `<path d="M8 4H32V36L28 32L24 36L20 32L16 36L12 32L8 36Z" fill="${P}"/><path d="M14 12H26M14 18H26M14 24H21"/>`,
  rupee: `<circle cx="20" cy="20" r="14" fill="${LIME}"/><path d="M14.5 13H25.5M14.5 18H25.5M15.5 13C21 13 22.5 21 15.5 21.5L23 29"/>`,
  pencil: `<path d="M8 32L11 22L26 7L33 14L18 29Z" fill="${SUN}"/><path d="M22 11L29 18M11 22L18 29"/>`,
  calculator: `<rect x="7" y="3" width="26" height="34" rx="5" fill="${SKY}"/><rect x="12" y="8" width="16" height="7" rx="2" fill="${P}"/>${dot(14, 22)}${dot(20, 22)}${dot(26, 22)}${dot(14, 29)}<path d="M19 29H27"/>`,
  rise: `<path d="M4 31L14 20L21 25L35 9"/><path d="M26 9H35V18"/><circle cx="14" cy="20" r="3" fill="${LIME}"/>`,
  percent: `<rect x="4" y="10" width="32" height="20" rx="10" fill="${SUN}"/><path d="M15 25L25 15"/>${dot(15, 16, 1.8)}${dot(25, 24, 1.8)}`,
  piggy: `<path d="M8 21C8 14 14 11 20 11C22 11 25 11.5 27 13L32 11L31 17C33 19 34 20 35 21V26H31C30 28 28 29 27 30V34H22V31H17V34H12V29C9 27 8 24 8 21Z" fill="${PINK}"/><path d="M16 15H22M8 21C5 21 4 19 5 17"/>${dot(28, 19)}`,
  scales: `<path d="M20 6V33M12 34H28M8 12H32"/><path d="M8 12L3 23H13Z" fill="${SUN}"/><path d="M32 12L27 23H37Z" fill="${LIME}"/>`,
  shield: `<path d="M20 4L33 9V19C33 27 27 33 20 36C13 33 7 27 7 19V9Z" fill="${SKY}"/><path d="M14 20L18 24L26 15"/>`,
  clipboard: `<rect x="7" y="7" width="26" height="30" rx="4" fill="${P}"/><rect x="14" y="3" width="12" height="7" rx="2.5" fill="${SUN}"/><path d="M12 18L14 20L17 16M21 18H28M12 27L14 29L17 25M21 27H28"/>`,
  calendar: `<rect x="5" y="8" width="30" height="27" rx="5" fill="${P}"/><path d="M5 16H35" /><path d="M13 4V11M27 4V11"/><rect x="21" y="21" width="8" height="8" rx="2" fill="${PINK}"/>${dot(13, 22)}${dot(13, 28)}`,
  pages: `<path d="M13 4H27L34 11V29H13Z" fill="${SKY}"/><path d="M27 4V11H34"/><path d="M6 11H20V36H6Z" fill="${P}"/><path d="M10 19H16M10 25H16"/>`,
  signature: `<path d="M5 34H35"/><path d="M6 26C10 12 16 8 16 14C16 21 9 28 13 27C18 26 19 17 22 19C24 21 21 26 25 25C28 24 29 21 33 21"/><circle cx="33" cy="9" r="3" fill="${PINK}"/>`,
  // Pictures
  camera: `<rect x="4" y="11" width="32" height="24" rx="5" fill="${SUN}"/><path d="M13 11L16 6H24L27 11" fill="${PINK}"/><circle cx="20" cy="23" r="7" fill="${P}"/><circle cx="20" cy="23" r="3" fill="#141413"/><path d="M33 6L35 2"/>`,
  contrast: `<circle cx="20" cy="20" r="14" fill="${P}"/><path d="M20 6A14 14 0 0 1 20 34Z" fill="#141413"/>`,
  twinkle: `<path d="M20 5L23.5 16.5L35 20L23.5 23.5L20 35L16.5 23.5L5 20L16.5 16.5Z" fill="${PINK}"/>`,
  sparkle: `<path d="M20 5L23.5 16.5L35 20L23.5 23.5L20 35L16.5 23.5L5 20L16.5 16.5Z" fill="${SUN}"/>`,
  softbox: `<path d="M5 9L25 6L29 21L9 24Z" fill="${SUN}"/><path d="M19 23V37M13 37H25M33 10L37 8M34 16L38 17"/>`,
  bag: `<path d="M8 13H32L35 36H5Z" fill="${PINK}"/><path d="M14 18V10C14 4 26 4 26 10V18"/>`,
  orbit: `<path d="M8 21C6 12 33 9 34 19C35 28 15 30 9 25"/><path d="M14 22L8 25L12 31"/>${dot(21, 20, 3, LIME)}`,
  idcard: `<rect x="3" y="8" width="34" height="25" rx="5" fill="${SKY}"/><circle cx="13" cy="18" r="4" fill="${SUN}"/><path d="M7 28C8 23 18 23 19 28M24 16H32M24 22H32"/>`,
  ruler: `<path d="M5 27L27 5L35 13L13 35Z" fill="${SUN}"/><path d="M10 22L13 25M15 17L20 22M20 12L23 15M25 7L30 12"/>`,
  frame: `<rect x="4" y="6" width="32" height="28" rx="4" fill="${SUN}"/><rect x="9" y="11" width="22" height="18" rx="2" fill="${P}"/><path d="M10 27L17 19L21 23L25 18L30 25"/>${dot(24, 15, 1.6)}`,
  palette: `<path d="M20 5C10 5 4 12 4 20C4 29 11 35 19 35C24 35 22 30 22 28C22 25 25 25 29 25C34 25 36 22 36 18C36 10 29 5 20 5Z" fill="${P}"/><circle cx="13" cy="15" r="2.8" fill="${PINK}"/><circle cx="22" cy="11.5" r="2.8" fill="${LIME}"/><circle cx="30" cy="16" r="2.8" fill="${SKY}"/><circle cx="12" cy="24" r="2.8" fill="${SUN}"/>`,
  // Business and work
  rocket: `<path d="M24 5C31 5 35 9 35 16C29 22 21 27 14 27L13 26C13 19 18 11 24 5Z" fill="${PINK}"/><circle cx="25" cy="15" r="3" fill="${P}"/><path d="M13 20L7 22L11 26M20 27L18 33L14 29" fill="${SUN}"/><path d="M6 34L10 30"/>`,
  target: `<circle cx="20" cy="20" r="14" fill="${P}"/><circle cx="20" cy="20" r="8.5" fill="${PINK}"/><circle cx="20" cy="20" r="3" fill="${LIME}"/>`,
  bars: `<rect x="5" y="5" width="30" height="30" rx="5" fill="${P}"/><path d="M13 28V21M20 28V14M27 28V18" stroke-width="3.2"/>`,
  megaphone: `<path d="M6 16H13L30 7V31L13 23H6Z" fill="${PINK}"/><path d="M11 23L14 34H19L17 25M34 14L38 11M35 20H39M34 26L38 28"/>`,
  chat: `<path d="M5 8H35V28H18L10 35V28H5Z" fill="${LIME}"/>${dot(14, 18, 1.8)}${dot(20, 18, 1.8)}${dot(26, 18, 1.8)}`,
  people: `<circle cx="14" cy="13" r="5.5" fill="${SUN}"/><circle cx="28" cy="15" r="4.5" fill="${SKY}"/><path d="M4 33C4 23 24 23 24 33Z" fill="${PINK}"/><path d="M25 24C31 22 36 26 36 33H28"/>`,
  box: `<path d="M20 4L35 11V28L20 36L5 28V11Z" fill="${SUN}"/><path d="M5 11L20 18L35 11M20 18V36M12 7.5L27 14.5"/>`,
  truck: `<path d="M3 11H23V28H3Z" fill="${SKY}"/><path d="M23 17H31L37 23V28H23Z" fill="${SUN}"/><circle cx="11" cy="29" r="4" fill="${P}"/><circle cx="29" cy="29" r="4" fill="${P}"/>`,
  factory: `<path d="M4 35V19L13 13V19L22 13V19L31 13V35Z" fill="${SKY}"/><path d="M29 13V5H34V35H31M11 27H14M20 27H23"/>`,
  gear: `<path d="M17 4H23L24 9L28 11L33 8L36 14L32 18V22L36 26L33 32L28 29L24 31L23 36H17L16 31L12 29L7 32L4 26L8 22V18L4 14L7 8L12 11L16 9Z" fill="${LIME}"/><circle cx="20" cy="20" r="5" fill="${P}"/>`,
  spanner: `<path d="M34 9L29 14L25 13L24 10L29 5C23 3 17 8 19 15L6 28C3 32 9 37 12 34L25 21C32 23 36 16 34 9Z" fill="${SKY}"/>${dot(10, 30)}`,
  bolt: `<path d="M23 3L8 22H18L15 37L32 16H21Z" fill="${SUN}"/>`,
  storefront: `<path d="M7 18V35H33V18" fill="${P}"/><path d="M8 5H32L37 15C37 20 29 20 28.5 15C28 20 20.5 20 20 15C19.5 20 12 20 11.5 15C11 20 3 20 3 15Z" fill="${PINK}"/><path d="M13 35V25H21V35M25 25H29V29H25Z"/>`,
  laptop: `<rect x="7" y="7" width="26" height="19" rx="3" fill="${SKY}"/><path d="M3 32H37L33 26H7Z" fill="${P}"/><path d="M17 13L13 16.5L17 20M23 13L27 16.5L23 20"/>`,
  robot: `<rect x="6" y="12" width="28" height="22" rx="7" fill="${SKY}"/><path d="M20 12V6M15 28H25M3 21V26M37 21V26"/>${dot(20, 5, 2.4, PINK)}${dot(14, 21, 2)}${dot(26, 21, 2)}`,
  magnifier: `<circle cx="17" cy="17" r="11" fill="${SKY}"/><path d="M25 25L35 35" stroke-width="3.6"/><path d="M11 16C12 12 15 11 18 11"/>`,
  // Learning and writing
  cv: `<rect x="6" y="3" width="28" height="34" rx="4" fill="${P}"/><circle cx="15" cy="13" r="4" fill="${LIME}"/><path d="M23 11H29M23 16H28M12 24H28M12 30H23"/>`,
  gradcap: `<path d="M2 16L20 8L38 16L20 24Z" fill="${SUN}"/><path d="M10 20V28C14 31.5 26 31.5 30 28V20" fill="${SKY}"/><path d="M35 18V28"/>`,
  star: `<path d="M20 4L24.5 14.5L36 15.5L27.5 23L30 34L20 28.5L10 34L12.5 23L4 15.5L15.5 14.5Z" fill="${LIME}"/>`,
  book: `<path d="M20 11C15 6 8 6 4 8V31C9 29 15 30 20 34C25 30 31 29 36 31V8C32 6 25 6 20 11Z" fill="${SKY}"/><path d="M20 11V34M9 14C12 13.5 14 14 16 15.5M9 21C12 20.5 14 21 16 22.5M24 15.5C26 14 28 13.5 31 14"/>`,
  bulb: `<path d="M20 4C12 4 8 10 8 16C8 22 14 24 14 29H26C26 24 32 22 32 16C32 10 28 4 20 4Z" fill="${SUN}"/><path d="M15 33H25M17 37H23M17 18L20 21L23 18M20 21V29"/>`,
  notebook: `<rect x="9" y="4" width="25" height="32" rx="4" fill="${LIME}"/><path d="M5 11H12M5 20H12M5 29H12M18 13H28M18 19H28M18 25H24"/>`,
  // Media
  mic: `<rect x="14" y="3" width="12" height="20" rx="6" fill="${PINK}"/><path d="M8 18C8 34 32 34 32 18M20 30V36M14 36H26M18 9H22M18 14H22"/>`,
  clapper: `<rect x="5" y="16" width="30" height="19" rx="3" fill="${P}"/><path d="M4 10L33 4L35 11L5 16Z" fill="${SUN}"/><path d="M12 8.5L16 13.5M21 6.5L25 11.5"/><path d="M17 21V30L25 25.5Z" fill="${PINK}"/>`,
  hashtag: `<rect x="5" y="5" width="30" height="30" rx="9" fill="${SKY}"/><path d="M17 11L14 29M26 11L23 29M11 17H29M10 24H28"/>`,
  phone: `<rect x="7" y="7" width="18" height="29" rx="4" fill="${SKY}"/><path d="M14 31H18M27 9Q32 9 32 14M27 4Q37 4 37 14"/>`,
  qr: `<rect x="4" y="4" width="32" height="32" rx="5" fill="${P}"/><rect x="9" y="9" width="9" height="9" rx="1.5" fill="${LIME}"/><rect x="22" y="9" width="9" height="9" rx="1.5" fill="${PINK}"/><rect x="9" y="22" width="9" height="9" rx="1.5" fill="${SKY}"/><path d="M22 22H26V26M31 22V31H22"/>`,
  notes: `<path d="M14 29V10L31 6V25"/><path d="M14 15L31 11"/><circle cx="10.5" cy="29" r="4" fill="${LIME}"/><circle cx="27.5" cy="25" r="4" fill="${PINK}"/>`,
  ticket: `<path d="M4 11H36V17C32 17 32 24 36 24V30H4V24C8 24 8 17 4 17Z" fill="${SUN}"/><path d="M25 11V15M25 19V22M25 26V30M11 18H19M11 23H17"/>`,
  padlock: `<rect x="7" y="17" width="26" height="19" rx="5" fill="${SUN}"/><path d="M12 17V12C12 1 28 1 28 12V17M20 24V29"/>${dot(20, 24, 2)}`,
  // Body and beauty
  dumbbell: `<rect x="3" y="12" width="6" height="16" rx="2" fill="${LIME}"/><rect x="31" y="12" width="6" height="16" rx="2" fill="${LIME}"/><rect x="9" y="15" width="4" height="10" rx="1" fill="${SUN}"/><rect x="27" y="15" width="4" height="10" rx="1" fill="${SUN}"/><path d="M13 20H27" stroke-width="3"/>`,
  stopwatch: `<circle cx="20" cy="23" r="13" fill="${P}"/><path d="M16 4H24M20 4V10M20 23L26 18"/>`,
  flame: `<path d="M20 4C27 12 32 17 32 24C32 31 27 36 20 36C13 36 8 31 8 24C8 18 13 14 15 10C15 15 18 16 20 4Z" fill="#FB923C"/><path d="M20 36C16 33 16 28 20 24C24 28 24 33 20 36Z" fill="${SUN}"/>`,
  scissors: `<circle cx="10" cy="28" r="5" fill="${PINK}"/><circle cx="23" cy="33" r="4.5" fill="${PINK}"/><path d="M14 24L33 5M20 29L31 13"/>`,
  comb: `<rect x="9" y="3" width="10" height="34" rx="4" fill="${SUN}"/><path d="M19 9H30M19 14H30M19 19H30M19 24H30M19 29H30"/>`,
  mirror: `<ellipse cx="20" cy="15" rx="10" ry="12" fill="${SKY}"/><path d="M20 27V37M16 11L22 17M22 9L25 12"/>`,
  stethoscope: `<path d="M9 4H6V14C6 23 21 23 21 14V4H18M13.5 21V26C13.5 37 30 37 30 27V21"/><circle cx="30" cy="17" r="4" fill="${LIME}"/>`,
  pulse: `<path d="M20 34C8 26 4 20 4 14C4 5 16 3 20 11C24 3 36 5 36 14C36 20 32 26 20 34Z" fill="${PINK}"/><path d="M8 19H15L18 13L22 24L25 19H32"/>`,
  pill: `<path d="M7 24L24 7C32 0 41 9 33 16L16 33C8 40 0 31 7 24Z" fill="${SUN}"/><path d="M16 15L25 24L33 16C41 9 32 0 24 7Z" fill="${SKY}"/>`,
  // Food
  cupcake: `<path d="M9 21H31L27 35H13Z" fill="${SUN}"/><path d="M6 21C6 14 13 10 20 10C27 10 34 14 34 21Z" fill="${PINK}"/><circle cx="20" cy="7" r="3.5" fill="#EF4444"/><path d="M20 3.5Q23 0 26 2M16 25L17 31M24 25L23 31"/>`,
  whisk: `<path d="M20 24V37" stroke-width="3"/><ellipse cx="20" cy="14" rx="9" ry="11" fill="${P}"/><ellipse cx="20" cy="14" rx="4" ry="11"/>`,
  bowl: `<path d="M4 19H36C36 29 29 34 20 34C11 34 4 29 4 19Z" fill="${SUN}"/><path d="M13 14C11 11 15 9 13 5M21 14C19 11 23 9 21 5M29 14C27 11 31 9 29 5M14 37H26"/>`,
  cup: `<path d="M6 14H28V26C28 32 24 35 17 35C10 35 6 32 6 26Z" fill="${PINK}"/><path d="M28 18C38 16 38 29 28 28M13 9C11 7 15 5 13 2M21 9C19 7 23 5 21 2"/>`,
  // Home, travel and outdoors
  house: `<path d="M8 18V35H32V18" fill="${P}"/><path d="M3 20L20 5L37 20Z" fill="${PINK}"/><path d="M16 35V26H24V35" fill="${LIME}"/>`,
  key: `<circle cx="12" cy="14" r="8.5" fill="${SUN}"/><circle cx="11" cy="13" r="2.2" fill="${P}"/><path d="M18 20L34 35M28 29L32 25M32 33L36 29"/>`,
  roller: `<rect x="4" y="5" width="25" height="11" rx="3" fill="${SKY}"/><path d="M29 10H35V20H18V26"/><rect x="15" y="26" width="6" height="11" rx="2" fill="${PINK}"/>`,
  sprout: `<path d="M20 36V18"/><path d="M20 22C8 22 5 14 5 7C15 7 20 12 20 22Z" fill="${LIME}"/><path d="M20 18C20 10 26 6 35 6C35 15 30 19 20 18Z" fill="${LIME}"/><path d="M12 36H28"/>`,
  sun: `<circle cx="20" cy="20" r="8" fill="${SUN}"/><path d="M20 3V7M20 33V37M3 20H7M33 20H37M8 8L11 11M29 29L32 32M32 8L29 11M11 29L8 32"/>`,
  drop: `<path d="M20 4C27 13 32 18 32 25C32 32 27 36 20 36C13 36 8 32 8 25C8 18 13 13 20 4Z" fill="${SKY}"/><path d="M14 25C14 29 16 31 19 31"/>`,
  pin: `<path d="M20 36C20 36 32 25 32 16C32 9 27 4 20 4C13 4 8 9 8 16C8 25 20 36 20 36Z" fill="${SUN}"/><circle cx="20" cy="16" r="4" fill="${P}"/>`,
  suitcase: `<rect x="5" y="12" width="30" height="22" rx="4" fill="${SUN}"/><path d="M14 12V6H26V12M12 12V34M28 12V34M10 37V34M30 37V34"/>`,
  plane: `<path d="M4 18L36 5L27 34L18 24Z" fill="${SKY}"/><path d="M36 5L18 24V33L23 29"/>`,
  car: `<path d="M4 20L9 11C10 9 11 9 13 9H25C27 9 28 9 29 11L34 19C37 20 37 21 37 23V29H3V23C3 21 3 20 4 20Z" fill="${PINK}"/><path d="M11 19L13 13H19V19ZM23 13H26L30 19H23Z" fill="${SKY}"/><circle cx="11" cy="30" r="4" fill="${P}"/><circle cx="29" cy="30" r="4" fill="${P}"/>`,
  paw: `<path d="M20 19C13 19 8 27 11 32C14 36 17 33 20 33C23 33 26 36 29 32C32 27 27 19 20 19Z" fill="${PINK}"/><ellipse cx="7" cy="18" rx="3.2" ry="4.5" fill="${SUN}"/><ellipse cx="15" cy="9.5" rx="3.4" ry="5" fill="${SUN}"/><ellipse cx="25" cy="9.5" rx="3.4" ry="5" fill="${SUN}"/><ellipse cx="33" cy="18" rx="3.2" ry="4.5" fill="${SUN}"/>`,
  bone: `<path d="M10 24L24 10C22 4 30 2 31 8C38 9 36 17 30 16L16 30C18 36 10 38 9 32C2 31 4 23 10 24Z" fill="${P}"/>`,
  trophy: `<path d="M11 5H29V15C29 28 11 28 11 15Z" fill="${SUN}"/><path d="M11 9H4C4 16 7 19 12 19M29 9H36C36 16 33 19 28 19M20 25V31M12 36H28C28 32 25 31 20 31C15 31 12 32 12 36Z"/>`,
  ball: `<circle cx="20" cy="20" r="15" fill="${LIME}"/><path d="M9 10C17 15 17 25 9 30M31 10C23 15 23 25 31 30"/>`,
  // Style and making
  hanger: `<path d="M20 15V12C25 11 24 4 19 4C16 4 15 6 15 8"/><path d="M20 15L37 29C38 31 37 32 35 32H5C3 32 2 31 3 29Z" fill="${PINK}"/>`,
  needle: `<rect x="6" y="6" width="18" height="6" rx="2" fill="${SUN}"/><rect x="8" y="12" width="14" height="14" fill="${PINK}"/><rect x="6" y="26" width="18" height="6" rx="2" fill="${SUN}"/><path d="M8 17H22M8 21H22M22 24C34 26 26 36 35 34M35 6L30 27"/>`,
  gem: `<path d="M11 6H29L37 16L20 35L3 16Z" fill="${SKY}"/><path d="M3 16H37M11 6L15 16L20 35L25 16L29 6M15 16L20 6L25 16"/>`,
  gift: `<rect x="6" y="17" width="28" height="19" rx="2" fill="${LIME}"/><rect x="4" y="11" width="32" height="7" rx="2" fill="${PINK}"/><path d="M20 11V36M20 11C8 11 10 1 20 11C30 1 32 11 20 11"/>`,
  // Celebrations
  cake: `<rect x="5" y="19" width="30" height="16" rx="4" fill="${PINK}"/><path d="M5 25Q12.5 30 20 25T35 25" fill="${P}"/><path d="M13 19V12M20 19V11M27 19V12"/>${dot(13, 8, 2, "#FDE047")}${dot(20, 7, 2, "#FDE047")}${dot(27, 8, 2, "#FDE047")}`,
  balloon: `<ellipse cx="20" cy="14" rx="10" ry="12" fill="${LIME}"/><path d="M18 26H22L20 28.5Z" fill="currentColor"/><path d="M20 28.5Q15 33 22 38M15 11C15.5 8 17 7 19 6.5"/>`,
  confetti: `<path d="M4 31Q12 13 19 22T35 10"/><circle cx="10" cy="11" r="2.4" fill="${PINK}"/><circle cx="29" cy="27" r="2.4" fill="${LIME}"/><path d="M20 6L23 9M33 20L36 22M12 36L15 33"/>`,
  rings: `<circle cx="14" cy="23" r="10" fill="${SUN}" fill-opacity=".7"/><circle cx="27" cy="23" r="10" fill="${PINK}" fill-opacity=".55"/><path d="M14 5L18 9L14 13L10 9Z" fill="${P}"/>`,
  envelope: `<rect x="3" y="9" width="34" height="23" rx="3.5" fill="${P}"/><path d="M3 11L20 23L37 11"/><circle cx="20" cy="23" r="4" fill="#EA580C"/>`,
  heart: `<path d="M20 35C8 27 4 20 4 14C4 5 16 3 20 11C24 3 36 5 36 14C36 20 32 27 20 35Z" fill="${PINK}"/><path d="M10 13C10 11 11 10 13 9.5"/>`,
  diya: `<path d="M3 22H37C36 31 29 35 20 35C11 35 4 31 3 22Z" fill="#FB923C"/><path d="M20 4C25 10 27 13 25 17C23 21 17 21 15 17C13 13 16 10 20 4Z" fill="${SUN}"/>${dot(12, 28)}${dot(20, 29)}${dot(28, 28)}`,
  flower: `<path d="M20 13C16 3 27 3 24 13C32 7 37 16 27 19C37 23 31 32 24 25C27 36 15 36 18 25C10 32 4 23 14 19C4 16 9 7 20 13Z" fill="${SUN}"/><circle cx="20.5" cy="19" r="4" fill="#FB923C"/>`,
  firework: `<path d="M20 3V11M20 29V37M3 20H11M29 20H37M8 8L13.5 13.5M26.5 26.5L32 32M32 8L26.5 13.5M13.5 26.5L8 32"/><circle cx="20" cy="20" r="3.5" fill="${PINK}"/>${dot(20, 3, 1.8, SUN)}${dot(37, 20, 1.8, LIME)}${dot(3, 20, 1.8, SKY)}`,
  candle: `<rect x="12" y="17" width="16" height="19" rx="2.5" fill="${P}"/><path d="M20 17V13M7 36H33M12 22C15 22 14 27 17 27"/><path d="M20 3C23.5 7 24 11 20 13C16 11 16.5 7 20 3Z" fill="${SUN}"/>`,
  rattle: `<circle cx="14" cy="14" r="10.5" fill="${SKY}"/><path d="M4.5 13Q14 19 24 11M22 22L30 30"/><circle cx="32" cy="32" r="4" fill="${PINK}"/>${dot(12, 9)}`,
  flag: `<path d="M8 4V37"/><path d="M8 5H34V12H8Z" fill="#FB923C"/><path d="M8 12H34V19H8Z" fill="${P}"/><path d="M8 19H34V26H8Z" fill="#86EFAC"/><circle cx="21" cy="15.5" r="2"/>`,
  tree: `<path d="M20 4L30 16H25L34 30H6L15 16H10Z" fill="#86EFAC"/><path d="M17 30V36H23V30"/>${dot(18, 14, 1.8, PINK)}${dot(23, 22, 1.8, SUN)}${dot(14, 25, 1.8, PINK)}`,
  moon: `<path d="M25 4C13 5 6 13 8 23C10 34 24 39 34 30C22 32 14 17 25 4Z" fill="${SUN}"/><path d="M31 10L32.5 14L36 15L32.5 16.5L31 20L29.5 16.5L26 15L29.5 14Z" fill="${LIME}"/>`,
  kite: `<path d="M22 3L35 17L20 29L8 14Z" fill="${PINK}"/><path d="M22 3L20 29M8 14L35 17M20 29C14 32 22 35 14 38"/>`,
} as const;

export type Doodle = keyof typeof ART;

/** Top left, top right, bottom left. The bottom right corner belongs to the card's badge. */
const SETS = {
  // Papers and money
  invoice: ["receipt", "rupee", "pencil"],
  calc: ["calculator", "rise", "percent"],
  money: ["piggy", "rupee", "rise"],
  legal: ["scales", "shield", "pencil"],
  letter: ["envelope", "signature", "pencil"],
  // Photos and files
  photo: ["camera", "contrast", "twinkle"],
  product: ["softbox", "bag", "orbit"],
  idphoto: ["idcard", "ruler", "camera"],
  resize: ["frame", "ruler", "orbit"],
  signature: ["signature", "idcard", "pencil"],
  privacy: ["padlock", "contrast", "shield"],
  files: ["pages", "orbit", "magnifier"],
  // Business
  strategy: ["rocket", "target", "bars"],
  marketing: ["megaphone", "chat", "rise"],
  support: ["chat", "star", "clipboard"],
  team: ["people", "calendar", "clipboard"],
  stock: ["box", "clipboard", "truck"],
  shop: ["storefront", "bag", "percent"],
  factory: ["factory", "gear", "box"],
  office: ["idcard", "clipboard", "pencil"],
  tech: ["laptop", "robot", "bolt"],
  data: ["bars", "magnifier", "bulb"],
  // Learning, writing and media
  career: ["cv", "gradcap", "star"],
  learning: ["book", "gradcap", "bulb"],
  writing: ["notebook", "bulb", "pencil"],
  speaking: ["mic", "chat", "star"],
  video: ["clapper", "mic", "bolt"],
  social: ["phone", "hashtag", "heart"],
  story: ["book", "frame", "heart"],
  music: ["notes", "mic", "star"],
  art: ["palette", "pencil", "twinkle"],
  visiting: ["qr", "phone", "pin"],
  // Health, beauty, sport
  health: ["stethoscope", "pulse", "pill"],
  fitness: ["dumbbell", "stopwatch", "flame"],
  calm: ["flower", "sun", "drop"],
  sport: ["trophy", "ball", "stopwatch"],
  beauty: ["scissors", "comb", "mirror"],
  fashion: ["hanger", "needle", "bag"],
  jewellery: ["gem", "mirror", "gift"],
  // Food, home, travel
  bakery: ["cupcake", "whisk", "sparkle"],
  food: ["bowl", "cup", "flame"],
  drinks: ["cup", "drop", "sprout"],
  home: ["house", "roller", "sprout"],
  repair: ["spanner", "bolt", "house"],
  property: ["house", "key", "ruler"],
  vehicle: ["car", "spanner", "pin"],
  transport: ["truck", "box", "pin"],
  travel: ["suitcase", "plane", "sun"],
  stay: ["house", "suitcase", "key"],
  farm: ["sprout", "sun", "drop"],
  pets: ["paw", "bone", "heart"],
  kids: ["balloon", "book", "star"],
  craft: ["needle", "palette", "gift"],
  // Occasions
  birthday: ["cake", "balloon", "confetti"],
  wedding: ["rings", "envelope", "notes"],
  love: ["heart", "envelope", "gift"],
  thanks: ["flower", "envelope", "heart"],
  milestone: ["gradcap", "trophy", "confetti"],
  baby: ["rattle", "balloon", "heart"],
  memorial: ["candle", "flower", "book"],
  event: ["ticket", "mic", "confetti"],
  community: ["people", "heart", "flower"],
  worship: ["diya", "flower", "notes"],
  diwali: ["diya", "firework", "flower"],
  holi: ["palette", "drop", "confetti"],
  rakhi: ["flower", "gift", "heart"],
  christmas: ["tree", "gift", "star"],
  newyear: ["firework", "balloon", "confetti"],
  eid: ["moon", "envelope", "sparkle"],
  national: ["flag", "star", "kite"],
  kite: ["kite", "sun", "confetti"],
} satisfies Record<string, readonly [Doodle, Doodle, Doodle]>;

export type DoodleSet = keyof typeof SETS;

const INK = "doodle-el absolute text-[#141413] dark:text-[#F7F6F2]";

function Drawing({ name, className }: { name: Doodle; className: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn(INK, className)}
      dangerouslySetInnerHTML={{ __html: ART[name] }}
    />
  );
}

/** The doodles of one subject, for a `card-stage` (positioned, with the picture in the middle at z-10). Decoration only. */
export const CardDoodles = memo(function CardDoodles({ set }: { set: DoodleSet }) {
  const [topLeft, topRight, bottomLeft] = SETS[set];
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      <Drawing name={topLeft} className="d-tl left-2 top-14 h-11 w-11" />
      <Drawing name={topRight} className="d-tr right-2 top-14 h-10 w-10" />
      <Drawing name={bottomLeft} className="d-bl bottom-6 left-2.5 h-9 w-9" />
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={cn(INK, "d-mid bottom-2.5 left-7 h-5 w-5")}>
        <path d="M12 2 L13.8 9.2 L21 11 L13.8 12.8 L12 20 L10.2 12.8 L3 11 L10.2 9.2 Z" fill={LIME} />
      </svg>
      <svg viewBox="0 0 32 20" fill="none" stroke="currentColor" strokeWidth={1.8} strokeDasharray="3 3" strokeLinecap="round" className={cn(INK, "d-mid right-10 top-12 h-5 w-7 opacity-75")}>
        <path d="M2 16 Q14 2 28 10" />
      </svg>
    </span>
  );
});
