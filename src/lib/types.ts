import type { LatencyConfig, LatencyPercentiles } from "./distributions";

export interface TimeSlice {
  timestamp: number;
  buckets: number[];
  percentiles: LatencyPercentiles;
  samples?: number[]; // Raw samples for aggregate computation
}

export interface DataSource {
  id: string;
  name: string;
  config: LatencyConfig;
  data: TimeSlice[];
  isRunning: boolean;
}

export type DataSourceCreate = Omit<DataSource, "id" | "data" | "isRunning">;
export type DataSourceUpdate = Partial<Omit<DataSource, "id" | "data">>;
