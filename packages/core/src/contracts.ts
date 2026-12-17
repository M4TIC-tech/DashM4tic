import type { ZodType } from "zod";
import { dataTableContract } from "./components/data-table.js";
import { metricCardContract } from "./components/metric-card.js";
import { chartCardContract } from "./components/chart-card.js";
import { dashboardGridContract } from "./components/dashboard-grid.js";
import { donutChartContract } from "./components/donut-chart.js";
import { leaderboardContract } from "./components/leaderboard.js";
import { progressBarContract } from "./components/progress-bar.js";
import { multiRingDonutContract } from "./components/multi-ring-donut.js";
import { gaugeChartContract } from "./components/gauge-chart.js";
import { radialProgressContract } from "./components/radial-progress.js";
import { radarChartContract } from "./components/radar-chart.js";

export type ComponentContract = {
  name: string;
  tokenBudget: number;
  brandDeps: string[];
  description: string;
  spec: ZodType;
};

export const contracts = [
  dataTableContract,
  metricCardContract,
  chartCardContract,
  dashboardGridContract,
  donutChartContract,
  leaderboardContract,
  progressBarContract,
  multiRingDonutContract,
  gaugeChartContract,
  radialProgressContract,
  radarChartContract,
] satisfies ComponentContract[];
