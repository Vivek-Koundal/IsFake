/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#0f172a",
        panel: "#111c30",
        amber: "#f59e0b",
        coral: "#f97316",
        teal: "#0ea5e9",
      },
    },
  },
  plugins: [],
};
