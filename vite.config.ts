import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // `npm run dev` serves the interface; `npm run dev:server` answers the API.
  server: { proxy: { "/api": "http://localhost:8787" } },
});
