import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      // Read from the CSS variables in index.css: Unbounded for headings, Hind for everything else.
      fontFamily: {
        display: ["var(--font-display)"],
        body: ["var(--font-body)"],
        serif: ["var(--font-serif, Georgia)", "serif"],
        sans: ["var(--font-body)"],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
        ink: "hsl(var(--ink))",
        cream: "hsl(var(--cream))",
        sand: "hsl(var(--sand))",
        pink: "hsl(var(--pink))",
        "pink-hover": "hsl(var(--pink-hover))",
        sun: "hsl(var(--sun))",
        teal: "hsl(var(--teal))",
        sky: "hsl(var(--sky))",
        lime: "hsl(var(--lime))",
        coral: "hsl(var(--coral))",
        "accent-yellow": "hsl(var(--accent-yellow))",
        "accent-lime": "hsl(var(--accent-lime))",
        ember: "hsl(var(--ember, 317 85.5% 70.2%))",
        gold: {
          DEFAULT: "hsl(45 100% 50%)",
          light: "hsl(45 100% 65%)",
          dark: "hsl(35 100% 45%)",
        },
        // The editorial look's named colours (docs/design.md). orange-* and amber-* are Tailwind's own scales.
        creamDark: "#111110",
        surfaceDark: "#1A1A18",
        limePill: "#C8E967",
        pinkCta: "#F472D0",
        orangeCta: "#EA580C",
      },
      // border-ink and border-foreground were thick black outlines. They are now soft lines of the same colour, and
      // border-ink/30 stays fainter than border-ink, so a chosen option still stands out from the rest.
      borderColor: {
        ink: "hsl(var(--ink) / calc(<alpha-value> * 0.24))",
        foreground: "hsl(var(--foreground) / calc(<alpha-value> * 0.24))",
      },
      boxShadow: {
        // Soft, low shadows everywhere. The block-* and soft-* names are older; they read theme-aware variables.
        sm: "0 1px 3px rgba(17, 17, 17, 0.07)",
        DEFAULT: "0 2px 8px -2px rgba(17, 17, 17, 0.1)",
        md: "0 6px 18px -8px rgba(17, 17, 17, 0.14)",
        lg: "0 12px 30px -12px rgba(17, 17, 17, 0.18)",
        xl: "0 18px 42px -14px rgba(17, 17, 17, 0.22)",
        "2xl": "0 28px 60px -18px rgba(17, 17, 17, 0.32)",
        soft: "0 10px 30px -12px rgba(17, 17, 17, 0.08)",
        softHover: "0 18px 40px -14px rgba(17, 17, 17, 0.14)",
        "block-sm": "var(--shadow-block-sm)",
        block: "var(--shadow-block)",
        "block-lg": "var(--shadow-block-lg)",
        "soft-sm": "var(--shadow-block-sm)",
        "soft-md": "var(--shadow-block)",
        "soft-lg": "var(--shadow-block)",
        "soft-xl": "var(--shadow-block-lg)",
        "soft-2xl": "var(--shadow-block-lg)",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        marquee: {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(-50%)" },
        },
        "ep-bob": {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-8px)" },
        },
        "float-slow": {
          "0%, 100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-4px)" },
        },
        "hero-gold-sweep": {
          "0%": { backgroundPosition: "100% 50%" },
          "100%": { backgroundPosition: "0% 50%" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        shimmer: "shimmer 3s ease-in-out infinite",
        marquee: "marquee 70s linear infinite",
        "ep-bob": "ep-bob 3.4s ease-in-out infinite",
        "float-slow": "float-slow 4.5s ease-in-out infinite",
        "hero-gold-sweep": "hero-gold-sweep 3.6s ease-in-out infinite",
      },
    },
  },
  plugins: [require("tailwindcss-animate"), require("@tailwindcss/typography")],
} satisfies Config;