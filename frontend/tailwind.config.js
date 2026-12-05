/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans"', "system-ui", "-apple-system", "sans-serif"],
        mono: [
          '"IBM Plex Mono"',
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Monaco",
          "Consolas",
          "monospace",
        ],
      },
      colors: {
        bench: {
          rail: "#0f0f10",
          canvas: "#141415",
          surface: "#19191b",
          raised: "#232325",
          ink: "#ededed",
          secondary: "#a1a1a6",
          muted: "#85858b",
          positive: "#4cc38a",
          negative: "#e5484d",
          warning: "#e5a93c",
          signal: "#38bdf8",
        },
      },
      transitionTimingFunction: {
        bench: "cubic-bezier(0.22, 1, 0.36, 1)",
      },
    },
  },
  plugins: [],
};
