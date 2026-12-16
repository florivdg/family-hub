import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import templateCompilerOptions from "@tresjs/core/template-compiler-options";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  plugins: [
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
