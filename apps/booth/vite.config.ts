import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // The local print service (print-service/server.mjs) listens on 4545.
    proxy: { "/api": "http://127.0.0.1:4545" },
  },
  build: { target: "es2022", chunkSizeWarningLimit: 2000 },
});
