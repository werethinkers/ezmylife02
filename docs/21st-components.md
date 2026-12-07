# 21st.dev components on the site

The site's look (December 2026 redesign on the `abhijay` branch) is built from these 21st.dev
components. Their code was fetched from 21st.dev and adapted to our own fonts, colours and tokens
(ink, cream, sun, pink, teal, sky; Unbounded and Hind). Each file names its source at the top.

| Component | 21st.dev page | Our file | Where it shows |
|---|---|---|---|
| Animated Beam (Magic UI) | https://21st.dev/@dillionverma/components/animated-beam | `src/components/ui/fx/animated-beam.tsx` | Home: the problem router's beams |
| Orbiting Circles (Magic UI) | https://21st.dev/@dillionverma/components/orbiting-circles | `src/components/ui/fx/orbiting-circles.tsx` | Home: apps circling the router's hub |
| Dot Pattern (Magic UI) | https://21st.dev/@dillionverma/components/dot-pattern | `src/components/ui/fx/dot-pattern.tsx` | Top of every page (`ModernPage`), the router, the footer, dark bands |
| Glowing Effect (Aceternity UI) | https://21st.dev/@manuarora700/components/glowing-effect | `src/components/ui/fx/glowing-effect.tsx` | Home: router and "What do you want to do today?" cards; every `CtaBand` |
| Shimmer Button (Magic UI) | https://21st.dev/@dillionverma/components/shimmer-button | `src/components/ui/fx/shimmer-button.tsx` | Header "Sign up free", home main button |
| Text Shimmer (Motion Primitives) | https://21st.dev/@ibelick/components/text-shimmer | `src/components/ui/fx/text-shimmer.tsx` | Every section and page eyebrow (`SectionHead`, `PageHeader`) |
| Floating Glassmorphic Navbar with Morphing Pill Indicator | https://21st.dev/@themeocean/components/floating-glassmorphic-navbar-with-morphing-pill-indicator | `src/components/Navbar.tsx` | Site header on every page |
| Navbar 1 (HextaUI) | https://21st.dev/@preetsuthar17/components/navbar-1 | `src/components/Navbar.tsx` | Header entrance and logo motion |
| Footer with Big Wordmark | https://21st.dev/@vilqor/components/wordmark-footer | `src/components/SEOFooter.tsx` | Site footer on every page |

## The problem router (home page)

`src/components/modern/home/ProblemRouter.tsx`. The search box is the first node of a live wiring
diagram: type a problem in your own words (English or Hinglish) and beams carry it through the EZ hub
to the three apps that solve it, re-routing on every key press. While nobody types, it types and
routes example problems by itself. Matching (`problemMatch.ts`) runs in the browser on the live
catalogue, with a small word list that widens everyday words ("bill", "udhaar", "dukaan", "shaadi")
to the words app names use. No AI call, no cost. Enter opens `/ai-apps?q=…` with the same words.

## Rules

- Keep heavy pointer effects (Glowing Effect) to a handful of big cards per page; each one listens to
  the pointer. They switch off on touch screens and for reduced motion.
- Beams, orbits and shimmer stop for people who ask for reduced motion.
