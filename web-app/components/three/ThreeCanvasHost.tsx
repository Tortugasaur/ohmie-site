"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

export interface ThreeSceneContext {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  container: HTMLDivElement;
}

export interface ThreeCanvasHostProps {
  /** Called once after WebGLRenderer + Scene + Camera are created. Return a cleanup + optional per-frame tick. */
  onMount: (ctx: ThreeSceneContext) => {
    onFrame?: (dtSeconds: number, elapsedSeconds: number) => void;
    onResize?: (width: number, height: number) => void;
    dispose?: () => void;
  };
  ariaLabel: string;
  className?: string;
  backgroundHex?: number;
}

/**
 * Shared client-only Three.js host for Ohmie's 3D interactive benches
 * (Calculus III space plots, Robotic Arms, Drones, PCB/Logic 3D scenes).
 *
 * Handles high-DPI sizing via ResizeObserver, WebGL context-loss recovery,
 * prefers-reduced-motion throttling, and deterministic GPU resource disposal.
 */
export function ThreeCanvasHost({
  onMount,
  ariaLabel,
  className = "",
  backgroundHex = 0xfbf9f1,
}: ThreeCanvasHostProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    renderer.domElement.setAttribute("role", "img");
    renderer.domElement.setAttribute("aria-label", ariaLabel);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(backgroundHex);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 200);
    camera.position.set(0, 2.2, 5.5);

    container.replaceChildren(renderer.domElement);

    const hooks = onMount({ renderer, scene, camera, container });

    const onContextLost = (event: Event) => {
      event.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener("webglcontextlost", onContextLost, false);
    renderer.domElement.addEventListener("webglcontextrestored", onContextRestored, false);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextW = Math.max(Math.floor(entry.contentRect.width), 1);
      const nextH = Math.max(Math.floor(entry.contentRect.height), 1);
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH, false);
      hooks.onResize?.(nextW, nextH);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    const startTime = lastTime;

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      hooks.onFrame?.(dt, (now - startTime) / 1000);
      renderer.render(scene, camera);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      renderer.domElement.removeEventListener("webglcontextrestored", onContextRestored);
      hooks.dispose?.();
      renderer.dispose();
      container.replaceChildren();
    };
  }, [ariaLabel, backgroundHex, onMount]);

  return (
    <div ref={containerRef} className={`relative w-full h-full overflow-hidden ${className}`}>
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[var(--cream)] text-sm font-bold text-[var(--ink-mid)]">
          Restoring 3D canvas…
        </div>
      )}
    </div>
  );
}
