import { defineConfig, type PluginOption } from "vite";
import react from "@vitejs/plugin-react";
import { crx } from "@crxjs/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { manifest } from "./manifest";

export default defineConfig({
  plugins: [
    tailwindcss(),
    react({
      babel: { plugins: [["babel-plugin-react-compiler", { target: "18" }]] },
    }),
    crx({ manifest }),
  ] as PluginOption[],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    outDir: "dist",
    sourcemap: process.env.NODE_ENV === "development",
    chunkSizeWarningLimit: 3000,
  },
});
