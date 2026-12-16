// Volar still loads the JavaScript compiler API. Keep the native TS 7
// compiler for the server and use the latest compatible compiler for SFCs.
require("vue-tsc").run(require.resolve("typescript-vue/lib/tsc"));
