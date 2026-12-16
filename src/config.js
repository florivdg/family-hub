const calendar = document.documentElement.dataset.calendar ?? "";
export const serverMode = ["google", "local"].includes(calendar);
export const localCalendar = calendar === "local";
