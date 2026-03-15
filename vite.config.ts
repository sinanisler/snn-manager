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
    // Force pre-bundle react-is together with recharts so the import resolves correctly.
    // Also pre-bundle rungen so @wordpress/data can import { create } as a named ESM export.
    // clipboard and mousetrap are CJS-only deps of @wordpress/compose — they are excluded
    // from pre-bundling because their parent packages are excluded, so we must force them
    // explicitly here to prevent "does not provide an export named 'default'" errors.
    include: ["react-is", "recharts", "rungen", "clipboard", "mousetrap"],
    // Exclude @wordpress/* from pre-bundling — they have deep circular deps that
    // cause Vite's optimizer to crash with "Unexpected end of JSON input"
    exclude: [
      "@wordpress/block-editor",
      "@wordpress/blocks",
      "@wordpress/block-library",
      "@wordpress/components",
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
