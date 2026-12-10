# 21st.dev components on the site

The home page's problem router (December 2026, `abhijay` branch) is built from these 21st.dev
components. Their code was fetched from 21st.dev and adapted to the site's purple and black look
(`--primary`, `--ember`, `bg-card`, `border-border`). Each file names its source at the top. The rest of
the site keeps main's own purple and black design.

| Component | 21st.dev page | Our file | Where it shows |
|---|---|---|---|
| Animated Beam (Magic UI) | https://21st.dev/@dillionverma/components/animated-beam | `src/components/ui/fx/animated-beam.tsx` | Home: the problem router's beams |
| Orbiting Circles (Magic UI) | https://21st.dev/@dillionverma/components/orbiting-circles | `src/components/ui/fx/orbiting-circles.tsx` | Home: apps circling the router's hub |
| Dot Pattern (Magic UI) | https://21st.dev/@dillionverma/components/dot-pattern | `src/components/ui/fx/dot-pattern.tsx` | Home: behind the router |
| Glowing Effect (Aceternity UI) | https://21st.dev/@manuarora700/components/glowing-effect | `src/components/ui/fx/glowing-effect.tsx` | Home: the router's frame |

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
