import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";
import { OrbitCameraRig } from "./OrbitCameraRig";

type Listener = (event: Record<string, unknown>) => void;

interface MockElement {
  tabIndex: number;
  style: { touchAction: string };
  listenerOptions: Map<string, AddEventListenerOptions | boolean | undefined>;
  listeners: Map<string, Set<Listener>>;
  capturedPointers: number[];
  releasedPointers: number[];
  addEventListener: (
    type: string,
    listener: Listener,
    options?: AddEventListenerOptions | boolean,
  ) => void;
  removeEventListener: (type: string, listener: Listener) => void;
  setPointerCapture: (pointerId: number) => void;
  releasePointerCapture: (pointerId: number) => void;
  dispatch: (type: string, event?: Record<string, unknown>) => void;
}

function createMockElement(): MockElement {
  const listeners = new Map<string, Set<Listener>>();
  const listenerOptions = new Map<string, AddEventListenerOptions | boolean | undefined>();
  const capturedPointers: number[] = [];
  const releasedPointers: number[] = [];

  return {
    tabIndex: -1,
    style: { touchAction: "" },
    listenerOptions,
    listeners,
    capturedPointers,
    releasedPointers,
    addEventListener(type, listener, options) {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(listener);
      listenerOptions.set(type, options);
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener);
    },
    setPointerCapture(pointerId) {
      capturedPointers.push(pointerId);
    },
    releasePointerCapture(pointerId) {
      releasedPointers.push(pointerId);
    },
    dispatch(type, event = {}) {
      const set = listeners.get(type);
      if (!set) return;
      for (const listener of [...set]) {
        listener(event);
      }
    },
  };
}

describe("OrbitCameraRig", () => {
  it("positions the camera from spherical coordinates around target and makes canvas focusable", () => {
    const camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 200);
    const el = createMockElement();
    const onChange = vi.fn();

    const target = new THREE.Vector3(1, 2, -1);
    const radius = 10;
    const polarAngle = Math.PI / 3; // 60 deg from +Y
    const azimuthAngle = Math.PI / 4; // 45 deg around Y

    const rig = new OrbitCameraRig(camera, el as unknown as HTMLElement, {
      target,
      radius,
      polarAngle,
      azimuthAngle,
      onChange,
    });

    expect(el.tabIndex).toBe(0);
    expect(el.style.touchAction).toBe("none");
    expect(el.listenerOptions.get("wheel")).toEqual({ passive: false });
    expect(onChange).toHaveBeenCalledTimes(1);

    const expectedX = target.x + radius * Math.sin(polarAngle) * Math.sin(azimuthAngle);
    const expectedY = target.y + radius * Math.cos(polarAngle);
    const expectedZ = target.z + radius * Math.sin(polarAngle) * Math.cos(azimuthAngle);

    expect(camera.position.x).toBeCloseTo(expectedX, 6);
    expect(camera.position.y).toBeCloseTo(expectedY, 6);
    expect(camera.position.z).toBeCloseTo(expectedZ, 6);

    rig.dispose();
  });

  it("orbits on pointer drag, clamps polar angle, and captures/releases pointer", () => {
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
    const el = createMockElement();
    const onChange = vi.fn();

    const rig = new OrbitCameraRig(camera, el as unknown as HTMLElement, {
      radius: 6,
      polarAngle: Math.PI / 2,
      azimuthAngle: 0,
      minPolar: 0.25,
      maxPolar: Math.PI - 0.25,
      onChange,
    });
    onChange.mockClear();

    el.dispatch("pointerdown", { pointerId: 7, button: 0, clientX: 100, clientY: 100 });
    expect(el.capturedPointers).toEqual([7]);

    // Drag horizontally right and sharply down (dy > 0 orbits camera over the top to minPolar)
    el.dispatch("pointermove", { pointerId: 7, clientX: 200, clientY: 2000 });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(rig.getState().polarAngle).toBeCloseTo(0.25, 6);
    expect(rig.getState().azimuthAngle).toBeLessThan(0);

    // Drag sharply up (dy < 0 orbits camera underneath to maxPolar)
    el.dispatch("pointermove", { pointerId: 7, clientX: 200, clientY: -2000 });
    expect(rig.getState().polarAngle).toBeCloseTo(Math.PI - 0.25, 6);

    el.dispatch("pointerup", { pointerId: 7 });
    expect(el.releasedPointers).toEqual([7]);

    // Subsequent move without pointerdown does nothing
    const callsBefore = onChange.mock.calls.length;
    el.dispatch("pointermove", { pointerId: 7, clientX: 250, clientY: 250 });
    expect(onChange.mock.calls.length).toBe(callsBefore);

    rig.dispose();
  });

  it("zooms on wheel with preventDefault and clamps radius to [minRadius, maxRadius]", () => {
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
    const el = createMockElement();
    const onChange = vi.fn();

    const rig = new OrbitCameraRig(camera, el as unknown as HTMLElement, {
      radius: 5,
      minRadius: 2,
      maxRadius: 12,
      onChange,
    });
    onChange.mockClear();

    const preventDefaultIn = vi.fn();
    el.dispatch("wheel", { deltaY: -5000, preventDefault: preventDefaultIn });
    expect(preventDefaultIn).toHaveBeenCalledTimes(1);
    expect(rig.getState().radius).toBeCloseTo(2, 6);
    expect(onChange).toHaveBeenCalledTimes(1);

    const preventDefaultOut = vi.fn();
    el.dispatch("wheel", { deltaY: 5000, preventDefault: preventDefaultOut });
    expect(preventDefaultOut).toHaveBeenCalledTimes(1);
    expect(rig.getState().radius).toBeCloseTo(12, 6);
    expect(onChange).toHaveBeenCalledTimes(2);

    rig.dispose();
  });

  it("supports keyboard orbit/zoom/reset and double-click reset", () => {
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
    const el = createMockElement();
    const onChange = vi.fn();

    const rig = new OrbitCameraRig(camera, el as unknown as HTMLElement, {
      radius: 8,
      minRadius: 3,
      maxRadius: 15,
      polarAngle: 1.0,
      azimuthAngle: 0.5,
      onChange,
    });
    onChange.mockClear();

    const prevent = vi.fn();
    el.dispatch("keydown", { key: "ArrowLeft", preventDefault: prevent });
    el.dispatch("keydown", { key: "ArrowUp", preventDefault: prevent });
    el.dispatch("keydown", { key: "+", preventDefault: prevent });

    expect(prevent).toHaveBeenCalledTimes(3);
    expect(rig.getState().azimuthAngle).toBeGreaterThan(0.5);
    expect(rig.getState().polarAngle).toBeLessThan(1.0);
    expect(rig.getState().radius).toBeLessThan(8);

    // Key '0' resets back to initial spherical coordinates
    el.dispatch("keydown", { key: "0", preventDefault: prevent });
    expect(rig.getState().azimuthAngle).toBeCloseTo(0.5, 6);
    expect(rig.getState().polarAngle).toBeCloseTo(1.0, 6);
    expect(rig.getState().radius).toBeCloseTo(8, 6);

    // Mutate via ArrowRight + '-' then reset via dblclick
    el.dispatch("keydown", { key: "ArrowRight", preventDefault: prevent });
    el.dispatch("keydown", { key: "-", preventDefault: prevent });
    expect(rig.getState().radius).toBeGreaterThan(8);

    el.dispatch("dblclick", {});
    expect(rig.getState().azimuthAngle).toBeCloseTo(0.5, 6);
    expect(rig.getState().polarAngle).toBeCloseTo(1.0, 6);
    expect(rig.getState().radius).toBeCloseTo(8, 6);

    rig.dispose();
  });

  it("detaches all listeners and stops responding after dispose()", () => {
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
    const el = createMockElement();
    const onChange = vi.fn();

    const rig = new OrbitCameraRig(camera, el as unknown as HTMLElement, {
      radius: 6,
      polarAngle: 1.1,
      azimuthAngle: 0.2,
      onChange,
    });
    onChange.mockClear();

    rig.dispose();

    // Every registered event listener set should be empty
    for (const set of el.listeners.values()) {
      expect(set.size).toBe(0);
    }

    const posBefore = camera.position.clone();
    el.dispatch("pointerdown", { pointerId: 1, button: 0, clientX: 0, clientY: 0 });
    el.dispatch("pointermove", { pointerId: 1, clientX: 100, clientY: 50 });
    el.dispatch("wheel", { deltaY: 120, preventDefault: vi.fn() });
    el.dispatch("keydown", { key: "ArrowLeft", preventDefault: vi.fn() });
    el.dispatch("dblclick", {});
    rig.reset();
    rig.update();

    expect(onChange).not.toHaveBeenCalled();
    expect(camera.position.distanceTo(posBefore)).toBe(0);
  });
});
