import type { Example } from "./chart";

export type Stage = "Foundations" | "Zones" | "Context" | "Entry models" | "Exit models";

export interface Quiz {
  q: string;
  options: string[];
  answer: number;
  explain: string;
}

export interface ModelCard {
  idea: string;
  rules: { label: string; text: string }[];
  /** The worked trade on the chart; exits share the position (shares sum to 1). */
  trade: { direction: "long" | "short"; entry: number; stop: number; exits: { label: string; price: number; share: number }[] };
  checklist: string[];
  /** This exact model backtested (src/backtest/ictModelsRun.ts), per market, after costs. */
  tested: { rows: { market: string; trades: number; winPct: number; pf: number; totalR: number }[]; verdict: string };
  /** Coded strategies that trade this model (src/guides keys), or null when none is coded yet. */
  coded: { key: string; note: string }[] | null;
}

export interface Lesson {
  id: string;
  stage: Stage;
  name: string;
  tag: string;
  bullets: string[];
  howToSpot: string[];
  mistake: string;
  why: string;
  examples: Example[];
  quiz?: Quiz;
  /** A panel shown under the chart. */
  extra?: "killzones" | "exits";
  model?: ModelCard;
}
