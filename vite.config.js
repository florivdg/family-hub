import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import templateCompilerOptions from "@tresjs/core/template-compiler-options";
import { fileURLToPath, URL } from "node:url";

// Keep Vite's file server away from the local databases and credentials.
const devFiles = { allow: ["src", "node_modules", "index.html"] };
function localApp(port, origin) {
  const url = new URL(origin);
  const backend = { target: "http://127.0.0.1:" + port, changeOrigin: false };
  return {
    name: "kinly-local",
    apply: "serve",
    config() {
      return {
        server: {
          cors: false,
          ws: { clientPort: Number(url.port || (url.protocol === "https:" ? 443 : 80)) },
          proxy: {
            "/api/": backend,
            "/healthz": backend,
            "^/\\d+\\.jpg(?:\\?|$)": backend,
          },
        },
      };
    },
    transformIndexHtml(html) {
      return html.replace("<html ", '<html data-calendar="local" ');
    },
  };
}

export default defineConfig({
  server: { fs: devFiles },
  plugins: [
    process.env.KINLY_DEV_API_PORT &&
      localApp(process.env.KINLY_DEV_API_PORT, process.env.KINLY_DEV_ORIGIN),
    vue(templateCompilerOptions),
    {
      // Tres registers every export of Three as a component by default.
      // Limit only its catalogue; other Three imports use normal tree shaking.
      name: "pip-three-catalogue",
      apply: "build",
      enforce: "pre",
      resolveId(source, importer) {
        if (source === "three" && importer?.includes("/@tresjs/core/")) {
          return fileURLToPath(
            new URL("./src/components/chat/pip/catalogue.js", import.meta.url),
          );
        }
      },
    },
  ],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
});
