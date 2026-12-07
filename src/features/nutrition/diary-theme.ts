import { z } from "zod";

export const diaryTheme = z.enum(["basic", "fancy"]);
export type DiaryTheme = z.infer<typeof diaryTheme>;
