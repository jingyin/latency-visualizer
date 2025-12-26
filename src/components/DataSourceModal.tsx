"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { LatencyConfig, createDefaultConfig } from "@/lib/distributions";

// Wrapper component that adds wheel support to Slider
function WheelSlider({
  value,
  onValueChange,
  min,
  max,
  step,
}: {
  value: number[];
  onValueChange: (value: number[]) => void;
  min: number;
  max: number;
  step: number;
}) {
  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -step : step;
      const newValue = Math.min(max, Math.max(min, value[0] + delta));
      onValueChange([newValue]);
    },
    [value, onValueChange, min, max, step]
  );

  return (
    <div onWheel={handleWheel}>
      <Slider
        value={value}
        onValueChange={onValueChange}
        min={min}
        max={max}
        step={step}
      />
    </div>
  );
}

interface DataSourceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (name: string, config: LatencyConfig) => void;
  onDelete?: () => void;
  initialName?: string;
  initialConfig?: LatencyConfig;
  mode: "create" | "edit";
}

export function DataSourceModal({
  open,
  onOpenChange,
  onSave,
  onDelete,
  initialName = "",
  initialConfig,
  mode,
}: DataSourceModalProps) {
  const [name, setName] = useState(initialName);
  const [config, setConfig] = useState<LatencyConfig>(
    initialConfig ?? createDefaultConfig()
  );

  // Reset form when modal opens
  useEffect(() => {
    if (open) {
      setName(initialName);
      setConfig(initialConfig ?? createDefaultConfig());
    }
  }, [open, initialName, initialConfig]);

  const updateConfig = (partial: Partial<LatencyConfig>) => {
    setConfig(prev => ({ ...prev, ...partial }));
  };

  const handleSave = () => {
    if (!name.trim()) return;
    onSave(name.trim(), config);
    onOpenChange(false);
  };

  const handleDelete = () => {
    if (onDelete) {
      onDelete();
      onOpenChange(false);
    }
  };

  const fastPathMedianMs = Math.round(Math.exp(config.fastPathMu));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "Add Data Source" : "Edit Data Source"}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5 py-4">
          {/* Name */}
          <div className="space-y-2">
            <Label htmlFor="source-name">Name</Label>
            <Input
              id="source-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && name.trim()) {
                  handleSave();
                }
              }}
              placeholder="e.g., API Gateway, Database, Cache"
              autoComplete="off"
              data-1p-ignore
            />
          </div>

          {/* Fast Path Proportion */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-sm">Fast Path Proportion</Label>
              <span className="text-sm font-mono text-muted-foreground">
                {Math.round(config.fastPathProportion * 100)}%
              </span>
            </div>
            <WheelSlider
              value={[config.fastPathProportion * 100]}
              onValueChange={([value]) =>
                updateConfig({ fastPathProportion: value / 100 })
              }
              min={50}
              max={95}
              step={1}
            />
          </div>

          {/* Fast Path Median */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-sm">Fast Path Median</Label>
              <span className="text-sm font-mono text-muted-foreground">
                {fastPathMedianMs}ms
              </span>
            </div>
            <WheelSlider
              value={[fastPathMedianMs]}
              onValueChange={([value]) =>
                updateConfig({ fastPathMu: Math.log(value) })
              }
              min={5}
              max={config.slowPathXm - 10}
              step={1}
            />
          </div>

          {/* Fast Path Spread */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-sm">Fast Path Spread</Label>
              <span className="text-sm font-mono text-muted-foreground">
                {config.fastPathSigma.toFixed(2)}
              </span>
            </div>
            <WheelSlider
              value={[config.fastPathSigma * 100]}
              onValueChange={([value]) =>
                updateConfig({ fastPathSigma: value / 100 })
              }
              min={10}
              max={100}
              step={1}
            />
          </div>

          {/* Slow Path Median */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-sm">Slow Path Median</Label>
              <span className="text-sm font-mono text-muted-foreground">
                {config.slowPathXm}ms
              </span>
            </div>
            <WheelSlider
              value={[config.slowPathXm]}
              onValueChange={([value]) => updateConfig({ slowPathXm: value })}
              min={fastPathMedianMs + 10}
              max={1000}
              step={10}
            />
          </div>

          {/* Tail Heaviness */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-sm">Tail Heaviness</Label>
              <span className="text-sm font-mono text-muted-foreground">
                α = {config.slowPathAlpha.toFixed(1)}
              </span>
            </div>
            <WheelSlider
              value={[config.slowPathAlpha * 10]}
              onValueChange={([value]) =>
                updateConfig({ slowPathAlpha: value / 10 })
              }
              min={10}
              max={40}
              step={1}
            />
            <p className="text-xs text-muted-foreground">
              Lower = heavier tail
            </p>
          </div>

          {/* Max Latency */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-sm">Max Latency</Label>
              <span className="text-sm font-mono text-muted-foreground">
                {config.maxLatency >= 1000
                  ? `${(config.maxLatency / 1000).toFixed(1)}s`
                  : `${config.maxLatency}ms`}
              </span>
            </div>
            <WheelSlider
              value={[config.maxLatency]}
              onValueChange={([value]) => updateConfig({ maxLatency: value })}
              min={1000}
              max={10000}
              step={500}
            />
          </div>
        </div>

        <DialogFooter className="flex gap-2">
          {mode === "edit" && onDelete && (
            <Button
              variant="destructive"
              onClick={handleDelete}
              className="mr-auto"
            >
              Delete
            </Button>
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={!name.trim()}>
            {mode === "create" ? "Add" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
