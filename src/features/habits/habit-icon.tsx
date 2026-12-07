import { Apple, Check, Droplet, Footprints, Moon, Pill } from "lucide-react";

const icons = new Map([
  ["nutrition", <Apple size={22} />],
  ["hydration", <Droplet size={22} />],
  ["recovery", <Moon size={22} />],
  ["supplements", <Pill size={22} />],
  ["lifestyle", <Footprints size={22} />],
]);

export function HabitIcon({ category }: { category?: string | null }) {
  const kind = category?.trim().toLowerCase() ?? "";
  return (
    <span className="fancy-habit-icon" data-category={kind} aria-hidden="true">
      {icons.get(kind) ?? <Check size={22} />}
    </span>
  );
}
