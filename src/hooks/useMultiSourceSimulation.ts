"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  LatencyConfig,
  sampleBatch,
  calculatePercentiles,
  bucketSamples,
  createDefaultConfig,
} from "@/lib/distributions";
import type { DataSource, TimeSlice } from "@/lib/types";

interface UseMultiSourceSimulationOptions {
  samplesPerSecond?: number;
  bucketCount?: number;
  maxTimeSlices?: number;
  minLatency?: number;
}

let sourceIdCounter = 0;

function generateId(): string {
  return `source-${++sourceIdCounter}-${Date.now()}`;
}

export function useMultiSourceSimulation(options: UseMultiSourceSimulationOptions = {}) {
  const {
    samplesPerSecond = 2000,
    bucketCount = 50,
    maxTimeSlices = 60,
    minLatency = 1,
  } = options;

  const [sources, setSources] = useState<DataSource[]>([]);
  const [aggregateData, setAggregateData] = useState<TimeSlice[]>([]);
  const [globalRunning, setGlobalRunning] = useState(false);
  const intervalsRef = useRef<Map<string, NodeJS.Timeout>>(new Map());
  const aggregateIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Generate a new time slice for a given config
  const generateSlice = useCallback((config: LatencyConfig): TimeSlice => {
    const samples = sampleBatch(config, samplesPerSecond);
    const percentiles = calculatePercentiles(samples);
    const buckets = bucketSamples(samples, minLatency, config.maxLatency, bucketCount);

    return {
      timestamp: Date.now(),
      buckets,
      percentiles,
    };
  }, [samplesPerSecond, bucketCount, minLatency]);

  // Generate aggregate slice by taking max across all sources
  const generateAggregateSlice = useCallback((configs: LatencyConfig[]): TimeSlice => {
    if (configs.length === 0) {
      return {
        timestamp: Date.now(),
        buckets: new Array(bucketCount).fill(0),
        percentiles: { p50: 0, p75: 0, p90: 0, p95: 0, p99: 0, min: 0, max: 0 },
      };
    }

    // Sample from each source and take max per sample
    const maxLatency = Math.max(...configs.map(c => c.maxLatency));
    const maxSamples: number[] = new Array(samplesPerSecond);

    for (let i = 0; i < samplesPerSecond; i++) {
      let maxVal = 0;
      for (const config of configs) {
        const sample = sampleBatch(config, 1)[0];
        maxVal = Math.max(maxVal, sample);
      }
      maxSamples[i] = maxVal;
    }

    const percentiles = calculatePercentiles(maxSamples);
    const buckets = bucketSamples(maxSamples, minLatency, maxLatency, bucketCount);

    return {
      timestamp: Date.now(),
      buckets,
      percentiles,
    };
  }, [samplesPerSecond, bucketCount, minLatency]);

  // Add a new data source
  const addSource = useCallback((name: string, config?: LatencyConfig): string => {
    const id = generateId();
    const sourceConfig = config ?? createDefaultConfig();
    const newSource: DataSource = {
      id,
      name,
      config: sourceConfig,
      data: [],
      isRunning: false,
    };
    setSources(prev => [...prev, newSource]);

    // If simulation is running, start this source immediately
    if (globalRunning) {
      // Use setTimeout to ensure the source is added first
      setTimeout(() => {
        // Generate initial slice
        setSources(prev => prev.map(s => {
          if (s.id !== id) return s;
          const slice = generateSlice(s.config);
          return {
            ...s,
            isRunning: true,
            data: [slice],
          };
        }));

        // Start interval for this source
        const interval = setInterval(() => {
          setSources(prev => prev.map(s => {
            if (s.id !== id) return s;
            const slice = generateSlice(s.config);
            return {
              ...s,
              data: [...s.data.slice(-(maxTimeSlices - 1)), slice],
            };
          }));
        }, 1000);

        intervalsRef.current.set(id, interval);

        // Start or restart aggregate interval to include the new source
        setSources(currentSources => {
          if (currentSources.length > 1) {
            if (aggregateIntervalRef.current) {
              clearInterval(aggregateIntervalRef.current);
            }
            // Generate immediate aggregate slice
            const currentConfigs = currentSources.map(s => s.config);
            const newSlice = generateAggregateSlice(currentConfigs);
            setAggregateData(prev => [...prev.slice(-(maxTimeSlices - 1)), newSlice]);

            aggregateIntervalRef.current = setInterval(() => {
              setSources(sources => {
                if (sources.length > 1) {
                  const configs = sources.map(s => s.config);
                  const slice = generateAggregateSlice(configs);
                  setAggregateData(prev => [...prev.slice(-(maxTimeSlices - 1)), slice]);
                }
                return sources;
              });
            }, 1000);
          }
          return currentSources;
        });
      }, 0);
    }

    return id;
  }, [globalRunning, generateSlice, generateAggregateSlice, maxTimeSlices]);

  // Update a data source
  const updateSource = useCallback((id: string, updates: { name?: string; config?: LatencyConfig }) => {
    setSources(prev => prev.map(source =>
      source.id === id
        ? { ...source, ...updates }
        : source
    ));
  }, []);

  // Delete a data source
  const deleteSource = useCallback((id: string) => {
    // Stop the interval if running
    const interval = intervalsRef.current.get(id);
    if (interval) {
      clearInterval(interval);
      intervalsRef.current.delete(id);
    }
    setSources(prev => prev.filter(source => source.id !== id));
  }, []);

  // Start a specific source
  const startSource = useCallback((id: string) => {
    const source = sources.find(s => s.id === id);
    if (!source || intervalsRef.current.has(id)) return;

    // Generate initial slice
    setSources(prev => prev.map(s => {
      if (s.id !== id) return s;
      const slice = generateSlice(s.config);
      return {
        ...s,
        isRunning: true,
        data: [...s.data.slice(-(maxTimeSlices - 1)), slice],
      };
    }));

    // Start interval
    const interval = setInterval(() => {
      setSources(prev => prev.map(s => {
        if (s.id !== id) return s;
        const slice = generateSlice(s.config);
        return {
          ...s,
          data: [...s.data.slice(-(maxTimeSlices - 1)), slice],
        };
      }));
    }, 1000);

    intervalsRef.current.set(id, interval);
  }, [sources, generateSlice, maxTimeSlices]);

  // Stop a specific source
  const stopSource = useCallback((id: string) => {
    const interval = intervalsRef.current.get(id);
    if (interval) {
      clearInterval(interval);
      intervalsRef.current.delete(id);
    }
    setSources(prev => prev.map(source =>
      source.id === id ? { ...source, isRunning: false } : source
    ));
  }, []);

  // Toggle a specific source
  const toggleSource = useCallback((id: string) => {
    const source = sources.find(s => s.id === id);
    if (!source) return;
    if (source.isRunning) {
      stopSource(id);
    } else {
      startSource(id);
    }
  }, [sources, startSource, stopSource]);

  // Start all sources
  const startAll = useCallback(() => {
    setGlobalRunning(true);
    sources.forEach(source => {
      if (!source.isRunning) {
        startSource(source.id);
      }
    });

    // Start aggregate if multiple sources
    if (sources.length > 1 && !aggregateIntervalRef.current) {
      const configs = sources.map(s => s.config);
      // Generate initial aggregate slice
      const slice = generateAggregateSlice(configs);
      setAggregateData(prev => [...prev.slice(-(maxTimeSlices - 1)), slice]);

      aggregateIntervalRef.current = setInterval(() => {
        setSources(currentSources => {
          const currentConfigs = currentSources.map(s => s.config);
          const newSlice = generateAggregateSlice(currentConfigs);
          setAggregateData(prev => [...prev.slice(-(maxTimeSlices - 1)), newSlice]);
          return currentSources;
        });
      }, 1000);
    }
  }, [sources, startSource, generateAggregateSlice, maxTimeSlices]);

  // Stop all sources
  const stopAll = useCallback(() => {
    setGlobalRunning(false);
    sources.forEach(source => {
      if (source.isRunning) {
        stopSource(source.id);
      }
    });

    // Stop aggregate
    if (aggregateIntervalRef.current) {
      clearInterval(aggregateIntervalRef.current);
      aggregateIntervalRef.current = null;
    }
  }, [sources, stopSource]);

  // Toggle all sources
  const toggleAll = useCallback(() => {
    if (globalRunning) {
      stopAll();
    } else {
      startAll();
    }
  }, [globalRunning, startAll, stopAll]);

  // Clear data for a source
  const clearSourceData = useCallback((id: string) => {
    setSources(prev => prev.map(source =>
      source.id === id ? { ...source, data: [] } : source
    ));
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      intervalsRef.current.forEach(interval => clearInterval(interval));
      intervalsRef.current.clear();
      if (aggregateIntervalRef.current) {
        clearInterval(aggregateIntervalRef.current);
      }
    };
  }, []);

  // Update intervals when configs change
  useEffect(() => {
    sources.forEach(source => {
      if (source.isRunning && intervalsRef.current.has(source.id)) {
        // Restart interval with new config
        const oldInterval = intervalsRef.current.get(source.id);
        if (oldInterval) {
          clearInterval(oldInterval);
        }

        const interval = setInterval(() => {
          setSources(prev => prev.map(s => {
            if (s.id !== source.id) return s;
            const slice = generateSlice(s.config);
            return {
              ...s,
              data: [...s.data.slice(-(maxTimeSlices - 1)), slice],
            };
          }));
        }, 1000);

        intervalsRef.current.set(source.id, interval);
      }
    });
  }, [sources.map(s => JSON.stringify(s.config)).join(",")]);

  // Compute max latency across all sources for aggregate view
  const aggregateMaxLatency = sources.length > 0
    ? Math.max(...sources.map(s => s.config.maxLatency))
    : 5000;

  return {
    sources,
    aggregateData,
    aggregateMaxLatency,
    globalRunning,
    addSource,
    updateSource,
    deleteSource,
    startSource,
    stopSource,
    toggleSource,
    startAll,
    stopAll,
    toggleAll,
    clearSourceData,
    bucketCount,
    maxTimeSlices,
    minLatency,
    samplesPerSecond,
  };
}
