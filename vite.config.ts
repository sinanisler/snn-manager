import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

// @ts-expect-error process is a nodejs global
const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(async () => ({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  clearScreen: false,
  optimizeDeps: {
    // Pre-bundle all @wordpress/* packages together so esbuild handles everything —
    // including their CJS-only transitive deps (clipboard, mousetrap, use-sync-external-store)
    // — in a single pass. esbuild handles circular deps fine when bundling explicitly
    // included packages. Previously these were in "exclude" which caused whack-a-mole
    // "does not provide an export named 'default'" crashes for every CJS transitive dep.
    include: [
      "react-is",
      "recharts",
      "rungen",
      "@wordpress/block-editor",
      "@wordpress/blocks",
      "@wordpress/block-library",
      "@wordpress/components",
      "@wordpress/compose",
      "@wordpress/data",
      "@wordpress/element",
      "@wordpress/i18n",
      "@wordpress/keyboard-shortcuts",
    ],
  },
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
}));
