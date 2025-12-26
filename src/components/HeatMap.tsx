"use client";

import { useRef, useEffect, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { LatencyPercentiles } from "@/lib/distributions";

interface TimeSlice {
  timestamp: number;
  buckets: number[];
  percentiles: LatencyPercentiles;
}

interface HeatMapProps {
  data: TimeSlice[];
  bucketCount: number;
  minLatency: number;
  maxLatency: number;
  maxTimeSlices: number;
}

const PERCENTILE_COLORS: Record<string, string> = {
  p50: "#22c55e", // green
  p75: "#eab308", // yellow
  p90: "#f97316", // orange
  p95: "#ef4444", // red
  p99: "#dc2626", // dark red
};

export function HeatMap({
  data,
  bucketCount,
  minLatency,
  maxLatency,
  maxTimeSlices,
}: HeatMapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Generate Y-axis labels (logarithmic scale)
  const yAxisLabels = useMemo(() => {
    const labels: { value: number; position: number }[] = [];
    const logMin = Math.log10(Math.max(1, minLatency));
    const logMax = Math.log10(maxLatency);

    // Generate nice logarithmic tick marks
    const tickValues = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
    for (const tick of tickValues) {
      if (tick >= minLatency && tick <= maxLatency) {
        const logTick = Math.log10(tick);
        const position = 1 - (logTick - logMin) / (logMax - logMin);
        labels.push({ value: tick, position });
      }
    }
    return labels;
  }, [minLatency, maxLatency]);

  // Draw heat map on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Set canvas size based on container
    const rect = container.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = rect.width;
    const height = rect.height;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.scale(dpr, dpr);

    // Clear canvas with light background
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, width, height);

    if (data.length === 0) {
      ctx.fillStyle = "#666";
      ctx.font = "14px system-ui";
      ctx.textAlign = "center";
      ctx.fillText("Click 'Start' to begin simulation", width / 2, height / 2);
      return;
    }

    const cellWidth = width / maxTimeSlices;
    const cellHeight = height / bucketCount;

    // Find max bucket count for color normalization
    let maxCount = 0;
    for (const slice of data) {
      for (const count of slice.buckets) {
        maxCount = Math.max(maxCount, count);
      }
    }

    // Draw heat map cells - from right to left (most recent on right)
    const startIndex = Math.max(0, data.length - maxTimeSlices);
    const numSlices = data.length - startIndex;
    for (let i = startIndex; i < data.length; i++) {
      const slice = data[i];
      // Position from right: most recent slice at rightmost position
      const sliceIndex = i - startIndex;
      const x = width - (numSlices - sliceIndex) * cellWidth;

      for (let j = 0; j < bucketCount; j++) {
        const count = slice.buckets[j];
        const intensity = maxCount > 0 ? count / maxCount : 0;

        // Color gradient from dark blue to bright yellow/white
        const color = getHeatColor(intensity);
        ctx.fillStyle = color;

        // Y is inverted (0 at bottom = low latency)
        const y = (bucketCount - 1 - j) * cellHeight;
        ctx.fillRect(x, y, cellWidth + 1, cellHeight + 1);
      }
    }

    // Draw percentile lines
    const logMin = Math.log10(Math.max(1, minLatency));
    const logMax = Math.log10(maxLatency);
    const logRange = logMax - logMin;

    const drawPercentileLine = (
      key: keyof LatencyPercentiles,
      color: string,
      dashed: boolean = false
    ) => {
      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      if (dashed) {
        ctx.setLineDash([4, 4]);
      } else {
        ctx.setLineDash([]);
      }

      let started = false;
      for (let i = startIndex; i < data.length; i++) {
        const slice = data[i];
        const value = slice.percentiles[key] as number;
        const logValue = Math.log10(Math.max(1, value));
        const normalizedY = (logValue - logMin) / logRange;
        // Position from right: most recent slice at rightmost position
        const sliceIndex = i - startIndex;
        const x = width - (numSlices - sliceIndex) * cellWidth + cellWidth / 2;
        const y = height - normalizedY * height;

        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    };

    // Draw percentile lines (from bottom to top)
    drawPercentileLine("p50", PERCENTILE_COLORS.p50);
    drawPercentileLine("p75", PERCENTILE_COLORS.p75);
    drawPercentileLine("p90", PERCENTILE_COLORS.p90);
    drawPercentileLine("p95", PERCENTILE_COLORS.p95, true);
    drawPercentileLine("p99", PERCENTILE_COLORS.p99, true);

  }, [data, bucketCount, minLatency, maxLatency, maxTimeSlices]);

  // Get latest percentiles for display
  const latestPercentiles = data.length > 0 ? data[data.length - 1].percentiles : null;

  return (
    <Card className="w-full h-full flex flex-col">
      <CardHeader className="pb-2 flex-shrink-0">
        <CardTitle className="flex items-center justify-between">
          <span>Aggregate Latency (max over sources)</span>
          <div className="flex items-center gap-4 text-xs font-normal">
            {Object.entries(PERCENTILE_COLORS).map(([key, color]) => (
              <div key={key} className="flex items-center gap-1">
                <div
                  className="w-3 h-0.5"
                  style={{
                    backgroundColor: color,
                    borderStyle: key === "p95" || key === "p99" ? "dashed" : "solid",
                  }}
                />
                <span className="text-muted-foreground">{key}</span>
              </div>
            ))}
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 pb-4 flex flex-col min-h-0">
        <div className="flex flex-1 min-h-0">
          {/* Y-axis labels */}
          <div className="relative w-12 h-full flex-shrink-0">
            {yAxisLabels.map(({ value, position }) => (
              <div
                key={value}
                className="absolute text-xs text-muted-foreground text-right w-full pr-2 -translate-y-1/2"
                style={{
                  top: `${position * 100}%`,
                }}
              >
                {value >= 1000 ? `${value / 1000}s` : `${value}ms`}
              </div>
            ))}
          </div>

          {/* Heat map canvas */}
          <div ref={containerRef} className="flex-1 h-full relative">
            <canvas
              ref={canvasRef}
              className="absolute inset-0 rounded"
            />
          </div>
        </div>

        {/* Current percentile values */}
        {latestPercentiles && (
          <div className="flex justify-center gap-6 mt-3 text-sm flex-shrink-0">
            {(["p50", "p75", "p90", "p95", "p99"] as const).map((key) => (
              <div key={key} className="flex items-center gap-2">
                <span
                  className="font-medium"
                  style={{ color: PERCENTILE_COLORS[key] }}
                >
                  {key}:
                </span>
                <span className="font-mono">
                  {formatLatency(latestPercentiles[key])}
                </span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function getHeatColor(intensity: number): string {
  // Light color scheme: light gray -> light blue -> blue -> purple -> red -> dark red
  const stops = [
    { pos: 0, r: 248, g: 250, b: 252 },    // slate-50 (matches background)
    { pos: 0.1, r: 219, g: 234, b: 254 },  // blue-100
    { pos: 0.3, r: 147, g: 197, b: 253 },  // blue-300
    { pos: 0.5, r: 59, g: 130, b: 246 },   // blue-500
    { pos: 0.7, r: 139, g: 92, b: 246 },   // violet-500
    { pos: 0.85, r: 239, g: 68, b: 68 },   // red-500
    { pos: 1.0, r: 127, g: 29, b: 29 },    // red-900
  ];

  // Find the two stops we're between
  let lower = stops[0];
  let upper = stops[stops.length - 1];

  for (let i = 0; i < stops.length - 1; i++) {
    if (intensity >= stops[i].pos && intensity <= stops[i + 1].pos) {
      lower = stops[i];
      upper = stops[i + 1];
      break;
    }
  }

  const range = upper.pos - lower.pos;
  const t = range > 0 ? (intensity - lower.pos) / range : 0;

  const r = Math.round(lower.r + (upper.r - lower.r) * t);
  const g = Math.round(lower.g + (upper.g - lower.g) * t);
  const b = Math.round(lower.b + (upper.b - lower.b) * t);

  return `rgb(${r}, ${g}, ${b})`;
}

function formatLatency(ms: number): string {
  if (ms >= 1000) {
    return `${(ms / 1000).toFixed(2)}s`;
  }
  return `${ms.toFixed(1)}ms`;
}
