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
  onBatchSave?: (prefix: string, count: number, config: LatencyConfig) => void;
  onDelete?: () => void;
  initialName?: string;
  initialConfig?: LatencyConfig;
  mode: "create" | "edit";
}

export function DataSourceModal({
  open,
  onOpenChange,
  onSave,
  onBatchSave,
  onDelete,
  initialName = "",
  initialConfig,
  mode,
}: DataSourceModalProps) {
  const [name, setName] = useState(initialName);
  const [config, setConfig] = useState<LatencyConfig>(
    initialConfig ?? createDefaultConfig()
  );
  const [batchMode, setBatchMode] = useState(false);
  const [batchPrefix, setBatchPrefix] = useState("");
  const [batchCountInput, setBatchCountInput] = useState("5");
  const batchCount = Math.max(1, Math.min(100, parseInt(batchCountInput) || 1));

  // Reset form when modal opens
  useEffect(() => {
    if (open) {
      /* eslint-disable react-hooks/set-state-in-effect */
      setName(initialName);
      setConfig(initialConfig ?? createDefaultConfig());
      setBatchMode(false);
      setBatchPrefix("");
      setBatchCountInput("5");
      /* eslint-enable react-hooks/set-state-in-effect */
    }
  }, [open, initialName, initialConfig]);

  // Generate preview of batch names
  const batchPreviewNames = batchMode && batchPrefix.trim()
    ? Array.from({ length: Math.min(batchCount, 5) }, (_, i) =>
        `${batchPrefix.trim()}-${String(i + 1).padStart(2, "0")}`
      )
    : [];

  const updateConfig = (partial: Partial<LatencyConfig>) => {
    setConfig(prev => ({ ...prev, ...partial }));
  };

  const handleSave = () => {
    if (batchMode) {
      if (!batchPrefix.trim() || batchCount < 1 || !onBatchSave) return;
      onBatchSave(batchPrefix.trim(), batchCount, config);
    } else {
      if (!name.trim()) return;
      onSave(name.trim(), config);
    }
    onOpenChange(false);
  };

  const canSave = batchMode
    ? batchPrefix.trim() && batchCount >= 1 && batchCount <= 100 && onBatchSave
    : name.trim();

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
          {/* Batch Mode Toggle (only in create mode) */}
          {mode === "create" && onBatchSave && (
            <div className="flex items-center gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={batchMode}
                onClick={() => setBatchMode(!batchMode)}
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                  batchMode ? "bg-primary" : "bg-muted"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    batchMode ? "translate-x-4" : "translate-x-1"
                  }`}
                />
              </button>
              <Label className="cursor-pointer" onClick={() => setBatchMode(!batchMode)}>
                Batch Mode
              </Label>
            </div>
          )}

          {/* Single Name Input */}
          {!batchMode && (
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
          )}

          {/* Batch Mode Fields */}
          {batchMode && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="batch-prefix">Prefix</Label>
                <Input
                  id="batch-prefix"
                  value={batchPrefix}
                  onChange={(e) => setBatchPrefix(e.target.value)}
                  placeholder="e.g., service, api, cache"
                  autoComplete="off"
                  data-1p-ignore
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="batch-count">Count</Label>
                  <span className="text-sm font-mono text-muted-foreground">
                    {batchCount} source{batchCount !== 1 ? "s" : ""}
                  </span>
                </div>
                <Input
                  id="batch-count"
                  type="number"
                  min={1}
                  max={100}
                  value={batchCountInput}
                  onChange={(e) => setBatchCountInput(e.target.value)}
                  onBlur={() => setBatchCountInput(String(batchCount))}
                  autoComplete="off"
                />
              </div>
              {batchPreviewNames.length > 0 && (
                <div className="text-xs text-muted-foreground">
                  <span className="font-medium">Preview: </span>
                  {batchPreviewNames.join(", ")}
                  {batchCount > 5 && `, ... (${batchCount} total)`}
                </div>
              )}
            </div>
          )}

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
          <Button onClick={handleSave} disabled={!canSave}>
            {mode === "create"
              ? batchMode
                ? `Add ${batchCount} Source${batchCount !== 1 ? "s" : ""}`
                : "Add"
              : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
