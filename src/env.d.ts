import "vue";
declare global {
  interface Navigator {
    standalone?: boolean;
    connection?: { saveData?: boolean };
  }
  interface WindowEventMap {
    beforeinstallprompt: Event & { prompt(): Promise<unknown> };
  }
}
declare module "vue" {
  interface HTMLAttributes {
    popover?: boolean | "manual" | "auto";
    onToggle?: (event: ToggleEvent) => void;
  }
  interface ButtonHTMLAttributes {
    popovertarget?: string;
  }
}
