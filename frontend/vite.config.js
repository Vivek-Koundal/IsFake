import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    watch: {
      ignored: ["**/public/login-background.mp4"],
    },
    proxy: {
      "/api": "http://localhost:8000",
    },
  },
});
