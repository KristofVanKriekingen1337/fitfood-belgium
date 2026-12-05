import {
  Award,
  BookOpen,
  ChartNoAxesCombined,
  CookingPot,
  Dumbbell,
  History,
  ListChecks,
  Target,
  UsersRound,
  Utensils,
  Workflow,
} from "lucide-react";

export const optionalMenuItems = [
  { id: "diary", icon: BookOpen, label: "nutrition.title" },
  { id: "foods", icon: Utensils, label: "food.title" },
  { id: "meals", icon: CookingPot, label: "nutrition.meals" },
  { id: "habits", icon: ListChecks, label: "habits.title" },
  { id: "programs", icon: Workflow, label: "training.programs" },
  { id: "workouts", icon: History, label: "training.workouts" },
  { id: "exercises", icon: Dumbbell, label: "training.exercises" },
  { id: "progress", icon: ChartNoAxesCombined, label: "reporting.title" },
  { id: "goals", icon: Target, label: "engagement.goals" },
  { id: "achievements", icon: Award, label: "engagement.achievements" },
  { id: "coaching", icon: UsersRound, label: "coaching.title" },
] as const;

export type OptionalMenuItem = (typeof optionalMenuItems)[number]["id"];
