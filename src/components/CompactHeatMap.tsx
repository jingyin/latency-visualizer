"use client";

import { useRef, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { LatencyPercentiles } from "@/lib/distributions";
import type { TimeSlice } from "@/lib/types";

interface CompactHeatMapProps {
  name: string;
  data: TimeSlice[];
  bucketCount: number;
  minLatency: number;
  maxLatency: number;
  maxTimeSlices: number;
  isRunning: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

const PERCENTILE_COLORS: Record<string, string> = {
  p50: "#22c55e",
  p75: "#eab308",
  p90: "#f97316",
  p95: "#ef4444",
  p99: "#dc2626",
};

export function CompactHeatMap({
  name,
  data,
  bucketCount,
  minLatency,
  maxLatency,
  maxTimeSlices,
  isRunning,
  onEdit,
  onDelete,
}: CompactHeatMapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Draw heat map on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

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
      ctx.fillStyle = "#94a3b8";
      ctx.font = "12px system-ui";
      ctx.textAlign = "center";
      ctx.fillText("No data", width / 2, height / 2);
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
        const color = getHeatColor(intensity);
        ctx.fillStyle = color;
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
      ctx.lineWidth = 1.5;
      if (dashed) {
        ctx.setLineDash([3, 3]);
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

    drawPercentileLine("p50", PERCENTILE_COLORS.p50);
    drawPercentileLine("p90", PERCENTILE_COLORS.p90);
    drawPercentileLine("p99", PERCENTILE_COLORS.p99, true);

  }, [data, bucketCount, minLatency, maxLatency, maxTimeSlices]);

  const latestPercentiles = data.length > 0 ? data[data.length - 1].percentiles : null;

  return (
    <Card className="w-full h-full flex flex-col">
      <CardHeader className="pb-2 pt-3 px-3 flex-shrink-0">
        <CardTitle className="flex items-center justify-between text-sm">
          <button
            onClick={onEdit}
            className="hover:underline text-left truncate flex-1"
            title={name}
          >
            {name}
          </button>
          <div className="flex items-center gap-1 flex-shrink-0">
            {isRunning && (
              <span className="text-xs text-green-500">
                ● Live
              </span>
            )}
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              className="ml-2 text-muted-foreground hover:text-destructive transition-colors p-1 rounded hover:bg-destructive/10"
              title="Delete source"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex-1 pb-2 px-3 flex flex-col min-h-0">
        {/* Heat map canvas */}
        <div ref={containerRef} className="flex-1 relative min-h-[120px]">
          <canvas
            ref={canvasRef}
            className="absolute inset-0 rounded"
          />
        </div>

        {/* Compact percentile display */}
        {latestPercentiles && (
          <div className="flex justify-between mt-2 text-xs flex-shrink-0">
            <span style={{ color: PERCENTILE_COLORS.p50 }}>
              p50: {formatLatency(latestPercentiles.p50)}
            </span>
            <span style={{ color: PERCENTILE_COLORS.p90 }}>
              p90: {formatLatency(latestPercentiles.p90)}
            </span>
            <span style={{ color: PERCENTILE_COLORS.p99 }}>
              p99: {formatLatency(latestPercentiles.p99)}
            </span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function getHeatColor(intensity: number): string {
  const stops = [
    { pos: 0, r: 248, g: 250, b: 252 },
    { pos: 0.1, r: 219, g: 234, b: 254 },
    { pos: 0.3, r: 147, g: 197, b: 253 },
    { pos: 0.5, r: 59, g: 130, b: 246 },
    { pos: 0.7, r: 139, g: 92, b: 246 },
    { pos: 0.85, r: 239, g: 68, b: 68 },
    { pos: 1.0, r: 127, g: 29, b: 29 },
  ];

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
    return `${(ms / 1000).toFixed(1)}s`;
  }
  return `${ms.toFixed(0)}ms`;
}
