import { createApp } from "vue";
import { createPinia } from "pinia";
import { PiniaColada } from "@pinia/colada";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/manrope";
import "@/assets/styles/main.css";
import App from "./App.vue";
import router from "./router";
createApp(App).use(createPinia()).use(PiniaColada).use(router).mount("#root");
