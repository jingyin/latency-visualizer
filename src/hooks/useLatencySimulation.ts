"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import {
  LatencyConfig,
  LatencyPercentiles,
  sampleBatch,
  calculatePercentiles,
  bucketSamples,
  createDefaultConfig,
} from "@/lib/distributions";

export interface TimeSlice {
  timestamp: number;
  buckets: number[];
  percentiles: LatencyPercentiles;
}

interface UseLatencySimulationOptions {
  samplesPerSecond?: number;
  bucketCount?: number;
  maxTimeSlices?: number;
  minLatency?: number;
  maxLatency?: number;
}

export function useLatencySimulation(options: UseLatencySimulationOptions = {}) {
  const {
    samplesPerSecond = 1000,
    bucketCount = 50,
    maxTimeSlices = 60,
    minLatency = 1,
  } = options;

  const [config, setConfig] = useState<LatencyConfig>(createDefaultConfig);
  const [data, setData] = useState<TimeSlice[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  // Generate a new time slice
  const generateSlice = useCallback((): TimeSlice => {
    const samples = sampleBatch(config, samplesPerSecond);
    const percentiles = calculatePercentiles(samples);
    const buckets = bucketSamples(samples, minLatency, config.maxLatency, bucketCount);

    return {
      timestamp: Date.now(),
      buckets,
      percentiles,
    };
  }, [config, samplesPerSecond, bucketCount, minLatency]);

  // Start the simulation
  const start = useCallback(() => {
    if (intervalRef.current) return;

    setIsRunning(true);

    // Generate initial slice immediately
    const initialSlice = generateSlice();
    setData((prev) => [...prev.slice(-(maxTimeSlices - 1)), initialSlice]);

    // Then generate a slice every second
    intervalRef.current = setInterval(() => {
      const slice = generateSlice();
      setData((prev) => [...prev.slice(-(maxTimeSlices - 1)), slice]);
    }, 1000);
  }, [generateSlice, maxTimeSlices]);

  // Stop the simulation
  const stop = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setIsRunning(false);
  }, []);

  // Toggle running state
  const toggleRunning = useCallback(() => {
    if (isRunning) {
      stop();
    } else {
      start();
    }
  }, [isRunning, start, stop]);

  // Reset the simulation
  const reset = useCallback(() => {
    stop();
    setData([]);
    setConfig(createDefaultConfig());
  }, [stop]);

  // Update config
  const updateConfig = useCallback((newConfig: LatencyConfig) => {
    setConfig(newConfig);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, []);

  // Regenerate slice when config changes (if running)
  useEffect(() => {
    if (isRunning && intervalRef.current) {
      // Clear existing interval
      clearInterval(intervalRef.current);

      // Generate new slice with updated config immediately
      const slice = generateSlice();
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setData((prev) => [...prev.slice(-(maxTimeSlices - 1)), slice]);

      // Restart interval
      intervalRef.current = setInterval(() => {
        const newSlice = generateSlice();
        setData((prev) => [...prev.slice(-(maxTimeSlices - 1)), newSlice]);
      }, 1000);
    }
  }, [config, isRunning, generateSlice, maxTimeSlices]);

  return {
    config,
    updateConfig,
    data,
    isRunning,
    start,
    stop,
    toggleRunning,
    reset,
    bucketCount,
    maxTimeSlices,
    minLatency,
    maxLatency: config.maxLatency,
  };
}
