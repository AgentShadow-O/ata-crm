import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        space: {
          canvas: "#060813",
          rail: "#090D1C",
          card: "#0E1426",
          hover: "#141D36",
          blue: "#3B6EFF",
          glow: "#60A5FA",
          deep: "#162447",
        },
      },
    },
  },
  plugins: [],
};

export default config;
