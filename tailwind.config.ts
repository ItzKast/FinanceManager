import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "media",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          "SF Pro Display",
          "SF Pro Text",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
      },
      colors: {
        ios: {
          bg: "#F2F2F7",
          bgDark: "#000000",
          card: "#FFFFFF",
          cardDark: "#1C1C1E",
          secondary: "#E5E5EA",
          secondaryDark: "#2C2C2E",
          blue: "#007AFF",
          blueDark: "#0A84FF",
          green: "#34C759",
          greenDark: "#30D158",
          red: "#FF3B30",
          redDark: "#FF453A",
          orange: "#FF9500",
          indigo: "#5856D6",
        },
      },
    },
  },
  plugins: [],
};

export default config;
