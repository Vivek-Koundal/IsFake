/** @type {import('tailwindcss').Config} */
const monochrome = {
  50: "#fafafa",
  100: "#f5f5f5",
  200: "#e5e5e5",
  300: "#d4d4d4",
  400: "#a3a3a3",
  500: "#737373",
  600: "#525252",
  700: "#404040",
  800: "#262626",
  900: "#171717",
  950: "#0a0a0a",
};

export default {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#050505",
        panel: "#111111",
        amber: { DEFAULT: "#e5e5e5", ...monochrome },
        coral: "#a3a3a3",
        teal: "#f5f5f5",
        slate: monochrome,
        sky: monochrome,
        orange: monochrome,
        violet: monochrome,
      },
    },
  },
  plugins: [],
};
