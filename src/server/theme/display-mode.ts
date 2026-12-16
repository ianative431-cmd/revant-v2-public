import "server-only";
import { cookies } from "next/headers";
import { DEFAULT_DISPLAY_MODE, DISPLAY_MODE_COOKIE, isDisplayMode, type DisplayMode } from "@/content/theme/display-mode";

export async function getDisplayMode(): Promise<DisplayMode> {
  const value = (await cookies()).get(DISPLAY_MODE_COOKIE)?.value;
  return isDisplayMode(value) ? value : DEFAULT_DISPLAY_MODE;
}
