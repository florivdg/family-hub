import { createApp } from "vue";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/manrope";
import "@/assets/styles/main.css";
import App from "./App.vue";
import router from "./router";
createApp(App).use(router).mount("#root");
