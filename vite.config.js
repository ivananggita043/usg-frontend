import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // /api/auth/login di frontend diteruskan ke http://localhost:8080/auth/login
      "/api": {
        target: "https://usg-dress2-qc.duckdns.org",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
    },
  },
});