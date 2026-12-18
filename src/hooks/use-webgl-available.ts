// Detects whether WebGL is available so the lobby can degrade gracefully to a
// 2D avatar fallback. Checked once and cached.

import { useState, useEffect } from "react";

let cached: boolean | null = null;

export function isWebglAvailable(): boolean {
  if (cached !== null) return cached;
  if (typeof window === "undefined" || typeof document === "undefined") {
    cached = false;
    return false;
  }
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
    cached = !!gl;
  } catch {
    cached = false;
  }
  return cached;
}

export function useWebglAvailable(): boolean {
  const [available, setAvailable] = useState<boolean | null>(null);
  useEffect(() => {
    const result = isWebglAvailable();
    setAvailable(result);
  }, []);
  return available ?? false;
}
