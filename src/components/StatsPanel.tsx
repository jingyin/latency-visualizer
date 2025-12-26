"use client";

import { Card, CardContent } from "@/components/ui/card";
import { LatencyPercentiles } from "@/lib/distributions";

interface StatsPanelProps {
  percentiles: LatencyPercentiles | null;
  samplesPerSecond: number;
  isRunning: boolean;
}

export function StatsPanel({
  percentiles,
  samplesPerSecond,
  isRunning,
}: StatsPanelProps) {
  return (
    <Card className="w-full">
      <CardContent className="pt-4">
        <div className="grid grid-cols-4 gap-4">
          <StatItem
            label="Status"
            value={isRunning ? "Running" : "Stopped"}
            valueClassName={isRunning ? "text-green-500" : "text-muted-foreground"}
          />
          <StatItem
            label="Sample Rate"
            value={`${samplesPerSecond.toLocaleString()}/s`}
          />
          <StatItem
            label="Min Latency"
            value={percentiles ? formatLatency(percentiles.min) : "—"}
          />
          <StatItem
            label="Max Latency"
            value={percentiles ? formatLatency(percentiles.max) : "—"}
          />
        </div>
      </CardContent>
    </Card>
  );
}

interface StatItemProps {
  label: string;
  value: string;
  valueClassName?: string;
}

function StatItem({ label, value, valueClassName }: StatItemProps) {
  return (
    <div className="text-center">
      <div className="text-xs text-muted-foreground uppercase tracking-wide mb-1">
        {label}
      </div>
      <div className={`text-lg font-mono font-medium ${valueClassName ?? ""}`}>
        {value}
      </div>
    </div>
  );
}

function formatLatency(ms: number): string {
  if (ms >= 1000) {
    return `${(ms / 1000).toFixed(2)}s`;
  }
  return `${ms.toFixed(1)}ms`;
}
