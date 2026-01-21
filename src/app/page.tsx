"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CompactHeatMap } from "@/components/CompactHeatMap";
import { DataSourceModal } from "@/components/DataSourceModal";
import { HeatMap } from "@/components/HeatMap";
import { useMultiSourceSimulation } from "@/hooks/useMultiSourceSimulation";
import type { LatencyConfig } from "@/lib/distributions";

const SAMPLES_PER_SECOND = 2000;

export default function Home() {
  const {
    sources,
    aggregateData,
    aggregateMaxLatency,
    globalRunning,
    addSource,
    updateSource,
    deleteSource,
    toggleAll,
    bucketCount,
    maxTimeSlices,
    minLatency,
    samplesPerSecond,
  } = useMultiSourceSimulation({
    samplesPerSecond: SAMPLES_PER_SECOND,
    bucketCount: 50,
    maxTimeSlices: 60,
  });

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSourceId, setEditingSourceId] = useState<string | null>(null);

  const editingSource = editingSourceId
    ? sources.find((s) => s.id === editingSourceId)
    : null;

  const handleAddSource = () => {
    setEditingSourceId(null);
    setModalOpen(true);
  };

  const handleEditSource = (id: string) => {
    setEditingSourceId(id);
    setModalOpen(true);
  };

  const handleSaveSource = (name: string, config: LatencyConfig) => {
    if (editingSourceId) {
      updateSource(editingSourceId, { name, config });
    } else {
      addSource(name, config);
    }
  };

  const handleBatchSaveSource = (prefix: string, count: number, config: LatencyConfig) => {
    for (let i = 1; i <= count; i++) {
      const name = `${prefix}-${String(i).padStart(2, "0")}`;
      addSource(name, config);
    }
  };

  const handleDeleteSource = () => {
    if (editingSourceId) {
      deleteSource(editingSourceId);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground dark">
      <div className="container mx-auto px-4 py-6 max-w-7xl">
        {/* Header */}
        <header className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              Latency Visualizer
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Real-time latency distribution simulation with multiple data sources
            </p>
          </div>
          {sources.length > 0 && (
            <Button
              variant={globalRunning ? "destructive" : "default"}
              onClick={toggleAll}
            >
              {globalRunning ? "Stop" : "Start"}
            </Button>
          )}
        </header>

        {/* Aggregate View - always show at top */}
        <div className="mb-6">
          <div className="mb-3 flex items-center gap-4">
            <span className="text-sm text-muted-foreground">
              Aggregate (max across all sources)
            </span>
            <div className="flex-1 border-t border-border" />
          </div>
          <div className="h-[300px]">
            <HeatMap
              data={aggregateData}
              bucketCount={bucketCount}
              minLatency={minLatency}
              maxLatency={aggregateMaxLatency}
              maxTimeSlices={maxTimeSlices}
            />
          </div>
        </div>

        {/* Data Sources Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {sources.map((source) => (
            <div key={source.id} className="h-[280px]">
              <CompactHeatMap
                name={source.name}
                data={source.data}
                bucketCount={bucketCount}
                minLatency={minLatency}
                maxLatency={source.config.maxLatency}
                maxTimeSlices={maxTimeSlices}
                isRunning={source.isRunning}
                onEdit={() => handleEditSource(source.id)}
                onDelete={() => deleteSource(source.id)}
              />
            </div>
          ))}

          {/* Add Source Card */}
          <Card
            className="h-[280px] flex items-center justify-center border-dashed cursor-pointer hover:border-primary/50 transition-colors"
            onClick={handleAddSource}
          >
            <div className="text-center text-muted-foreground">
              <div className="text-3xl mb-2">+</div>
              <div className="text-sm">Add Source</div>
            </div>
          </Card>
        </div>

        {/* Footer */}
        <footer className="mt-6 text-center text-xs text-muted-foreground">
          <p>
            Sampling {samplesPerSecond.toLocaleString()} requests per second per source •
            Showing last {maxTimeSlices} seconds of data
          </p>
        </footer>
      </div>

      {/* Data Source Modal */}
      <DataSourceModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        onSave={handleSaveSource}
        onBatchSave={handleBatchSaveSource}
        onDelete={editingSourceId ? handleDeleteSource : undefined}
        initialName={editingSource?.name ?? ""}
        initialConfig={editingSource?.config}
        mode={editingSourceId ? "edit" : "create"}
      />
    </div>
  );
}
