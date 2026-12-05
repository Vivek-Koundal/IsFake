import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/three/")) return "three-vendor";
        },
      },
    },
  },
  server: {
    watch: {
      ignored: ["**/public/login-background.mp4"],
    },
    proxy: {
      "/api": "http://localhost:8000",
    },
  },
});
