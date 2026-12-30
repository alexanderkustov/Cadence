export type Theme = "light" | "dark" | "system";
export interface Category {
  id: string;
  name: string;
  color: string;
  hidden: boolean;
}
export interface PlanEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  category: string;
  color: string | null;
  notes: string;
}
export interface Plan {
  events: PlanEvent[];
  categories: Category[];
  theme: Theme;
}
export interface Snapshot {
  revision: number;
  plan: Plan;
}
export type Point = { x: number; y: number };
export const palette = [
  "#668BC2",
  "#729C81",
  "#C78C56",
  "#C57474",
  "#9A82BA",
  "#B29F4D",
];
