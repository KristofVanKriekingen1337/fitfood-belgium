import { z } from "zod";

export const appearanceTheme = z.enum(["basic", "fancy"]);
export type AppearanceTheme = z.infer<typeof appearanceTheme>;
