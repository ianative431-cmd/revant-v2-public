import "server-only";
import type { DisplayMode } from "@/content/theme/display-mode";

// Follow the OS preference via CSS, ignoring legacy manual theme cookies.
export async function getDisplayMode(): Promise<DisplayMode> {
  return "system";
}
