import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// El proxy hace que /api sea del mismo origen que el frontend: la cookie de
// sesión (httpOnly, SameSite=Lax) siempre viaja y nunca se comparte entre sitios.
export default defineConfig({
  plugins: [
    react({
      babel: {
        plugins: [["babel-plugin-react-compiler"]],
      },
    }),
  ],
  server: {
    proxy: {
      "/api": { target: process.env.VITE_API_TARGET || "http://localhost:3000", changeOrigin: false },
    },
  },
});
