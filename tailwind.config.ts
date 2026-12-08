import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // tokens do tema (variáveis em src/index.css; claro por padrão, .dark na área do cliente)
        canvas: "rgb(var(--c-bg) / <alpha-value>)",
        surface: "rgb(var(--c-card) / <alpha-value>)",
        subtle: "rgb(var(--c-subtle) / <alpha-value>)",
        fg: "rgb(var(--c-fg) / <alpha-value>)",
        muted: "rgb(var(--c-muted) / <alpha-value>)",
        line: "rgb(var(--c-line) / <alpha-value>)",
        accent: "rgb(var(--c-accent) / <alpha-value>)",
        ok: "rgb(var(--c-ok) / <alpha-value>)",
        bad: "rgb(var(--c-bad) / <alpha-value>)",
        head: "rgb(var(--c-head) / <alpha-value>)",
        navy: "#1F2A44",
        brand: {
          50: "#FFF4EA", 100: "#FFE4CC", 200: "#FFC999", 300: "#FFA95C", 400: "#FF8F2E",
          500: "#FF7A00", 600: "#E06A00", 700: "#B85600", 800: "#8F4300", 900: "#6B3200"
        },
        ink: {
          50: "#F2F4F8", 100: "#E3E7EF", 200: "#C5CCDA", 300: "#97A2B8", 400: "#6A7792",
          500: "#4B5670", 600: "#36415C", 700: "#2A3450", 800: "#1F2A44", 900: "#151D31", 950: "#0D1322"
        }
      },
      fontFamily: {
        display: ["Sora", "system-ui", "sans-serif"],
        sans: ["Inter", "system-ui", "sans-serif"]
      },
      boxShadow: {
        ticket: "0 10px 30px -12px rgba(31,42,68,.25)",
        glow: "0 12px 30px -10px rgba(255,122,0,.55)"
      },
      keyframes: {
        scan: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(calc(var(--h) - 4px))" } },
        pop: { "0%": { transform: "scale(.6)", opacity: "0" }, "60%": { transform: "scale(1.08)" }, "100%": { transform: "scale(1)", opacity: "1" } }
      },
      animation: { scan: "scan 2.2s ease-in-out infinite", pop: "pop .45s cubic-bezier(.2,1.4,.4,1) both" }
    }
  },
  plugins: []
} satisfies Config;
