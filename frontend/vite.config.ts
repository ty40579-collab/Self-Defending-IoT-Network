import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const apiTarget = process.env.VITE_DEV_PROXY_TARGET || "http://127.0.0.1:5000";
const apiProxy = {
  "/api": {
    target: apiTarget,
    changeOrigin: false,
    secure: false,
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  // Development proxy keeps browser API calls same-origin and avoids
  // requiring permissive CORS on the Flask backend.
  server: { proxy: apiProxy },
  preview: { proxy: apiProxy },
});
