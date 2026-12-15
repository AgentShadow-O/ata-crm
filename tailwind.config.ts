import type { Config } from "tailwindcss";

/**
 * Warm Linen + Teal. Teal is reserved for primary actions and active state;
 * status colours are deliberately distinct from it.
 */
const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: "#FAF7F2",
        surface: "#FFFFFF",
        subtle: "#F4F0E8",
        line: { DEFAULT: "#E8E2D6", strong: "#D5CCBC" },
        ink: "#1E1B17",
        muted: "#655F55",
        faint: "#8C8578",
        accent: { DEFAULT: "#2F6F6B", hover: "#255A57", soft: "#E6EFED" },
        sidebar: { DEFAULT: "#132B29", hover: "#1C3B38", text: "#A9BFBB" },
        ok: { DEFAULT: "#2F7A4B", soft: "#E6F1E9" },
        warn: { DEFAULT: "#8F5B00", soft: "#FAEFD6", bar: "#C08A3E" },
        danger: { DEFAULT: "#A93B2A", soft: "#F7E5E0" },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      fontSize: {
        xs: ["12px", "16px"],
        sm: ["13px", "20px"],
        base: ["15px", "22px"],
        xl: ["22px", { lineHeight: "28px", letterSpacing: "-0.015em" }],
        "3xl": ["30px", { lineHeight: "36px", letterSpacing: "-0.025em" }],
      },
      boxShadow: {
        pop: "0 16px 48px -12px rgba(30, 27, 23, 0.22)",
      },
      keyframes: {
        "count-pop": {
          "0%": { transform: "scale(1.5)", color: "#2F6F6B" },
          "100%": { transform: "scale(1)" },
        },
      },
      animation: {
        "count-pop": "count-pop 420ms cubic-bezier(0.22, 1, 0.36, 1)",
      },
    },
  },
  plugins: [],
};

export default config;
