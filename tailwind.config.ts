import type { Config } from "tailwindcss";

/**
 * Warm Linen + Teal palette
 *   canvas  #FAF7F2  page background
 *   surface #FFFFFF  cards, tables
 *   subtle  #F3EEE4  subtle fill / hover
 *   line    #E6DFD1  borders
 *   ink     #26221D  primary text
 *   muted   #6B6459  secondary text
 *   accent  #2F6F6B  primary / buttons   (hover #255A57)
 * Status colours are kept deliberately distinct from the teal accent.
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
        subtle: "#F3EEE4",
        line: "#E6DFD1",
        ink: "#26221D",
        muted: "#6B6459",
        accent: {
          DEFAULT: "#2F6F6B",
          hover: "#255A57",
          soft: "#E3EEEC",
        },
        ok: { DEFAULT: "#2F7A4B", soft: "#E3F1E7" },
        warn: { DEFAULT: "#9A6200", soft: "#FBEFD2", bar: "#C08A3E" },
        danger: { DEFAULT: "#B4412F", soft: "#F8E3DD" },
      },
    },
  },
  plugins: [],
};

export default config;
