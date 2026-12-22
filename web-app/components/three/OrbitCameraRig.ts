import * as THREE from "three";

export interface OrbitCameraRigOptions {
  target?: THREE.Vector3;
  radius?: number;
  minRadius?: number;
  maxRadius?: number;
  polarAngle?: number;
  azimuthAngle?: number;
  minPolar?: number;
  maxPolar?: number;
  onChange?: () => void;
}

export interface OrbitSphericalState {
  radius: number;
  polarAngle: number;
  azimuthAngle: number;
  target: THREE.Vector3;
}

const DEFAULT_MIN_RADIUS = 1.5;
const DEFAULT_MAX_RADIUS = 30;
const DEFAULT_MIN_POLAR = 0.08;
const DEFAULT_MAX_POLAR = Math.PI - 0.08;
const DEFAULT_RADIUS = 5.5;
const DEFAULT_POLAR = Math.PI / 3;
const DEFAULT_AZIMUTH = 0;

const POINTER_ROTATE_SPEED = 0.007;
const KEY_ROTATE_STEP = 0.1;
const WHEEL_ZOOM_SENSITIVITY = 0.0015;
const KEY_ZOOM_IN_FACTOR = 0.9;
const KEY_ZOOM_OUT_FACTOR = 1.1;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Lightweight dependency-free spherical orbit, zoom, and reset camera controller
 * for Ohmie's Three.js 3D interactive benches.
 */
export class OrbitCameraRig {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private readonly onChange?: () => void;

  private readonly minRadius: number;
  private readonly maxRadius: number;
  private readonly minPolar: number;
  private readonly maxPolar: number;

  private readonly target: THREE.Vector3;
  private radius: number;
  private polarAngle: number;
  private azimuthAngle: number;

  private readonly initialTarget: THREE.Vector3;
  private readonly initialRadius: number;
  private readonly initialPolarAngle: number;
  private readonly initialAzimuthAngle: number;

  private activePointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private disposed = false;

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    options: OrbitCameraRigOptions = {},
  ) {
    this.camera = camera;
    this.domElement = domElement;
    this.onChange = options.onChange;

    this.minRadius = options.minRadius ?? DEFAULT_MIN_RADIUS;
    this.maxRadius = Math.max(options.maxRadius ?? DEFAULT_MAX_RADIUS, this.minRadius);
    this.minPolar = clamp(options.minPolar ?? DEFAULT_MIN_POLAR, 0.001, Math.PI - 0.002);
    this.maxPolar = clamp(options.maxPolar ?? DEFAULT_MAX_POLAR, this.minPolar, Math.PI - 0.001);

    this.target = options.target ? options.target.clone() : new THREE.Vector3(0, 0, 0);

    // Derive default spherical coordinates from current camera position when not explicitly provided.
    const offset = this.camera.position.clone().sub(this.target);
    const derivedRadius = offset.length();
    const hasOffset = derivedRadius > 1e-6;
    const derivedPolar = hasOffset
      ? Math.acos(clamp(offset.y / derivedRadius, -1, 1))
      : DEFAULT_POLAR;
    const derivedAzimuth = hasOffset ? Math.atan2(offset.x, offset.z) : DEFAULT_AZIMUTH;

    this.radius = clamp(
      options.radius ?? (hasOffset ? derivedRadius : DEFAULT_RADIUS),
      this.minRadius,
      this.maxRadius,
    );
    this.polarAngle = clamp(options.polarAngle ?? derivedPolar, this.minPolar, this.maxPolar);
    this.azimuthAngle = options.azimuthAngle ?? derivedAzimuth;

    this.initialTarget = this.target.clone();
    this.initialRadius = this.radius;
    this.initialPolarAngle = this.polarAngle;
    this.initialAzimuthAngle = this.azimuthAngle;

    this.domElement.tabIndex = 0;
    if (this.domElement.style) {
      this.domElement.style.touchAction = "none";
    }

    this.domElement.addEventListener("pointerdown", this.handlePointerDown);
    this.domElement.addEventListener("pointermove", this.handlePointerMove);
    this.domElement.addEventListener("pointerup", this.handlePointerUp);
    this.domElement.addEventListener("pointercancel", this.handlePointerUp);
    this.domElement.addEventListener("wheel", this.handleWheel, { passive: false });
    this.domElement.addEventListener("dblclick", this.handleDoubleClick);
    this.domElement.addEventListener("keydown", this.handleKeyDown);

    this.update();
  }

  /** Returns a snapshot of the current spherical coordinates and orbit target. */
  getState(): OrbitSphericalState {
    return {
      radius: this.radius,
      polarAngle: this.polarAngle,
      azimuthAngle: this.azimuthAngle,
      target: this.target.clone(),
    };
  }

  /** Resets the camera back to its initial spherical coordinates and target. */
  reset(): void {
    if (this.disposed) return;
    this.target.copy(this.initialTarget);
    this.radius = this.initialRadius;
    this.polarAngle = this.initialPolarAngle;
    this.azimuthAngle = this.initialAzimuthAngle;
    this.update();
  }

  /** Recomputes camera position from spherical coordinates, aims at target, and fires onChange. */
  update(): void {
    if (this.disposed) return;
    this.radius = clamp(this.radius, this.minRadius, this.maxRadius);
    this.polarAngle = clamp(this.polarAngle, this.minPolar, this.maxPolar);

    const sinPolar = Math.sin(this.polarAngle);
    this.camera.position.set(
      this.target.x + this.radius * sinPolar * Math.sin(this.azimuthAngle),
      this.target.y + this.radius * Math.cos(this.polarAngle),
      this.target.z + this.radius * sinPolar * Math.cos(this.azimuthAngle),
    );
    this.camera.lookAt(this.target);
    this.onChange?.();
  }

  /** Removes all DOM listeners and marks the rig as disposed. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.activePointerId = null;

    this.domElement.removeEventListener("pointerdown", this.handlePointerDown);
    this.domElement.removeEventListener("pointermove", this.handlePointerMove);
    this.domElement.removeEventListener("pointerup", this.handlePointerUp);
    this.domElement.removeEventListener("pointercancel", this.handlePointerUp);
    this.domElement.removeEventListener("wheel", this.handleWheel);
    this.domElement.removeEventListener("dblclick", this.handleDoubleClick);
    this.domElement.removeEventListener("keydown", this.handleKeyDown);
  }

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (this.disposed) return;
    if (event.button !== undefined && event.button !== 0) return;

    this.activePointerId = event.pointerId;
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;

    try {
      this.domElement.setPointerCapture?.(event.pointerId);
    } catch {
      // Ignore synthetic/non-capturable pointer IDs in tests or browsers.
    }
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (this.disposed || this.activePointerId === null || event.pointerId !== this.activePointerId) {
      return;
    }

    const dx = event.clientX - this.lastPointerX;
    const dy = event.clientY - this.lastPointerY;
    this.lastPointerX = event.clientX;
    this.lastPointerY = event.clientY;

    this.azimuthAngle -= dx * POINTER_ROTATE_SPEED;
    this.polarAngle = clamp(
      this.polarAngle - dy * POINTER_ROTATE_SPEED,
      this.minPolar,
      this.maxPolar,
    );
    this.update();
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    if (this.activePointerId === null || event.pointerId !== this.activePointerId) {
      return;
    }

    const pointerId = this.activePointerId;
    this.activePointerId = null;

    try {
      this.domElement.releasePointerCapture?.(pointerId);
    } catch {
      // Ignore if pointer capture was already released.
    }
  };

  private readonly handleWheel = (event: WheelEvent): void => {
    if (this.disposed) return;
    event.preventDefault();

    const scale = Math.exp(event.deltaY * WHEEL_ZOOM_SENSITIVITY);
    this.radius = clamp(this.radius * scale, this.minRadius, this.maxRadius);
    this.update();
  };

  private readonly handleDoubleClick = (): void => {
    this.reset();
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.disposed) return;

    switch (event.key) {
      case "ArrowLeft":
        event.preventDefault();
        this.azimuthAngle += KEY_ROTATE_STEP;
        this.update();
        break;
      case "ArrowRight":
        event.preventDefault();
        this.azimuthAngle -= KEY_ROTATE_STEP;
        this.update();
        break;
      case "ArrowUp":
        event.preventDefault();
        this.polarAngle = clamp(this.polarAngle - KEY_ROTATE_STEP, this.minPolar, this.maxPolar);
        this.update();
        break;
      case "ArrowDown":
        event.preventDefault();
        this.polarAngle = clamp(this.polarAngle + KEY_ROTATE_STEP, this.minPolar, this.maxPolar);
        this.update();
        break;
      case "+":
      case "=":
        event.preventDefault();
        this.radius = clamp(this.radius * KEY_ZOOM_IN_FACTOR, this.minRadius, this.maxRadius);
        this.update();
        break;
      case "-":
      case "_":
        event.preventDefault();
        this.radius = clamp(this.radius * KEY_ZOOM_OUT_FACTOR, this.minRadius, this.maxRadius);
        this.update();
        break;
      case "0":
        event.preventDefault();
        this.reset();
        break;
      default:
        break;
    }
  };
}
