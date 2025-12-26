"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Button } from "@/components/ui/button";
import { LatencyConfig } from "@/lib/distributions";

interface ConfigPanelProps {
  config: LatencyConfig;
  onConfigChange: (config: LatencyConfig) => void;
  isRunning: boolean;
  onToggleRunning: () => void;
  onReset: () => void;
}

export function ConfigPanel({
  config,
  onConfigChange,
  isRunning,
  onToggleRunning,
  onReset,
}: ConfigPanelProps) {
  const updateConfig = (partial: Partial<LatencyConfig>) => {
    onConfigChange({ ...config, ...partial });
  };

  // Convert log-space mu to milliseconds for display
  const fastPathMedianMs = Math.round(Math.exp(config.fastPathMu));

  return (
    <Card className="w-full">
      <CardHeader className="pb-4">
        <CardTitle className="flex items-center justify-between">
          <span>Data Source Configuration</span>
          <div className="flex gap-2">
            <Button
              variant={isRunning ? "destructive" : "default"}
              size="sm"
              onClick={onToggleRunning}
            >
              {isRunning ? "Stop" : "Start"}
            </Button>
            <Button variant="outline" size="sm" onClick={onReset}>
              Reset
            </Button>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Fast Path Proportion */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label className="text-sm font-medium">Fast Path Proportion</Label>
            <span className="text-sm font-mono text-muted-foreground">
              {Math.round(config.fastPathProportion * 100)}%
            </span>
          </div>
          <Slider
            value={[config.fastPathProportion * 100]}
            onValueChange={([value]) =>
              updateConfig({ fastPathProportion: value / 100 })
            }
            min={50}
            max={95}
            step={1}
            className="w-full"
          />
          <p className="text-xs text-muted-foreground">
            Percentage of requests that take the fast path (log-normal distribution)
          </p>
        </div>

        {/* Fast Path Median */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label className="text-sm font-medium">Fast Path Median</Label>
            <span className="text-sm font-mono text-muted-foreground">
              {fastPathMedianMs}ms
            </span>
          </div>
          <Slider
            value={[fastPathMedianMs]}
            onValueChange={([value]) =>
              updateConfig({ fastPathMu: Math.log(value) })
            }
            min={5}
            max={200}
            step={1}
            className="w-full"
          />
          <p className="text-xs text-muted-foreground">
            Median latency for fast path requests
          </p>
        </div>

        {/* Fast Path Spread */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label className="text-sm font-medium">Fast Path Spread</Label>
            <span className="text-sm font-mono text-muted-foreground">
              {config.fastPathSigma.toFixed(2)}
            </span>
          </div>
          <Slider
            value={[config.fastPathSigma * 100]}
            onValueChange={([value]) =>
              updateConfig({ fastPathSigma: value / 100 })
            }
            min={10}
            max={100}
            step={1}
            className="w-full"
          />
          <p className="text-xs text-muted-foreground">
            Variability of fast path latencies (higher = wider spread)
          </p>
        </div>

        {/* Slow Path Median */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label className="text-sm font-medium">Slow Path Median</Label>
            <span className="text-sm font-mono text-muted-foreground">
              {config.slowPathXm}ms
            </span>
          </div>
          <Slider
            value={[config.slowPathXm]}
            onValueChange={([value]) => updateConfig({ slowPathXm: value })}
            min={50}
            max={1000}
            step={10}
            className="w-full"
          />
          <p className="text-xs text-muted-foreground">
            Median latency for slow path requests
          </p>
        </div>

        {/* Slow Path Alpha (Tail Heaviness) */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label className="text-sm font-medium">Tail Heaviness</Label>
            <span className="text-sm font-mono text-muted-foreground">
              α = {config.slowPathAlpha.toFixed(1)}
            </span>
          </div>
          <Slider
            value={[config.slowPathAlpha * 10]}
            onValueChange={([value]) =>
              updateConfig({ slowPathAlpha: value / 10 })
            }
            min={10}
            max={40}
            step={1}
            className="w-full"
          />
          <p className="text-xs text-muted-foreground">
            Lower values = heavier tail (more extreme outliers)
          </p>
        </div>

        {/* Max Latency Cap */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label className="text-sm font-medium">Max Latency</Label>
            <span className="text-sm font-mono text-muted-foreground">
              {config.maxLatency >= 1000
                ? `${(config.maxLatency / 1000).toFixed(1)}s`
                : `${config.maxLatency}ms`}
            </span>
          </div>
          <Slider
            value={[config.maxLatency]}
            onValueChange={([value]) => updateConfig({ maxLatency: value })}
            min={1000}
            max={10000}
            step={500}
            className="w-full"
          />
          <p className="text-xs text-muted-foreground">
            Maximum latency cap (requests are capped at this value)
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
