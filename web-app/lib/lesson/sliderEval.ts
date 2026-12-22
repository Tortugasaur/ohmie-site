/**
 * Pure deterministic evaluator for Wave 1 `SliderPayload` steps.
 * Computes goal-interval checks, printf-style value formatting, kind parsing,
 * and live engineering/physics metrics across all 37 exported slider kinds.
 */

export interface ParsedSliderKind {
  base: string;
  params: Record<string, number>;
}

export interface SliderMetrics {
  primaryLabel: string;
  primaryValue: string;
  secondaryLabel?: string;
  secondaryValue?: string;
  normalizedMeter: number;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function normalizeZero(value: number): number {
  return Object.is(value, -0) || Math.abs(value) < 1e-12 ? 0 : value;
}

function formatFixed(value: number, digits: number): string {
  const fixed = normalizeZero(Number(value.toFixed(digits)));
  return fixed.toFixed(digits);
}

/**
 * Checks whether `value` falls inside at least one `[min, max]` interval in `goalIntervals`
 * (expanded by optional non-negative `tolerance`).
 */
export function isSliderValueInGoal(
  value: number,
  goalIntervals: [number, number][],
  tolerance = 0,
): boolean {
  if (!Number.isFinite(value) || !Array.isArray(goalIntervals) || goalIntervals.length === 0) {
    return false;
  }
  const tol = Number.isFinite(tolerance) ? Math.max(0, tolerance) : 0;
  for (const interval of goalIntervals) {
    if (!Array.isArray(interval) || interval.length < 2) continue;
    const [a, b] = interval;
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    if (value >= lo - tol && value <= hi + tol) {
      return true;
    }
  }
  return false;
}

/**
 * Formats a numeric slider value using Swift/C `printf`-style format strings
 * such as `"%.1f A"`, `"%.0f%%"`, `"%.2f V"`, or `"%d ms"`.
 */
export function formatSliderValue(value: number, inputFormat?: string): string {
  if (!Number.isFinite(value)) return "—";
  const cleanVal = normalizeZero(value);

  if (!inputFormat || inputFormat.trim().length === 0) {
    if (Math.abs(cleanVal - Math.round(cleanVal)) < 1e-6) {
      return String(Math.round(cleanVal));
    }
    return String(Number(cleanVal.toFixed(2)));
  }

  let formattedOne = false;
  const result = inputFormat.replace(
    /%(%|([+-]?)(\d*)(?:\.(\d+))?([fdeEgGi]))/g,
    (match, body: string, signFlag?: string, _width?: string, precision?: string, spec?: string) => {
      if (body === "%") return "%";
      if (formattedOne) return match;
      formattedOne = true;

      let out: string;
      switch (spec) {
        case "d":
        case "i": {
          const rounded = normalizeZero(Math.round(cleanVal));
          out = String(rounded);
          break;
        }
        case "f": {
          const digits = precision !== undefined ? Number(precision) : 6;
          out = formatFixed(cleanVal, digits);
          break;
        }
        case "e":
        case "E": {
          const digits = precision !== undefined ? Number(precision) : 6;
          out = cleanVal.toExponential(digits);
          if (spec === "E") out = out.toUpperCase();
          break;
        }
        case "g":
        case "G": {
          const sig = precision !== undefined ? Math.max(1, Number(precision)) : 6;
          out = Number(cleanVal.toPrecision(sig)).toString();
          if (spec === "G") out = out.toUpperCase();
          break;
        }
        default:
          out = String(cleanVal);
      }

      if (signFlag === "+" && cleanVal > 0 && !out.startsWith("+")) {
        out = `+${out}`;
      }
      return out;
    },
  );

  if (!formattedOne) {
    return `${formatSliderValue(cleanVal)} ${result}`.trim();
  }
  return result;
}

/**
 * Parses a Swift-exported slider kind string such as
 * `"adcRead(vref: 3.3, bits: 10.0)"` or `"binaryBuild"`.
 */
export function parseSliderKind(kind: string): ParsedSliderKind {
  const trimmed = kind.trim();
  const parenIdx = trimmed.indexOf("(");
  if (parenIdx === -1 || !trimmed.endsWith(")")) {
    return { base: trimmed, params: {} };
  }

  const base = trimmed.slice(0, parenIdx).trim();
  const inside = trimmed.slice(parenIdx + 1, -1).trim();
  const params: Record<string, number> = {};

  if (inside.length > 0) {
    const parts = inside.split(",");
    for (const part of parts) {
      const colonIdx = part.indexOf(":");
      if (colonIdx === -1) continue;
      const key = part.slice(0, colonIdx).trim();
      const rawNum = part.slice(colonIdx + 1).trim();
      const num = Number(rawNum);
      if (key.length > 0 && Number.isFinite(num)) {
        params[key] = num;
      }
    }
  }

  return { base, params };
}

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;

function frequencyToNote(hz: number): string {
  if (!Number.isFinite(hz) || hz <= 0) return "—";
  const midi = Math.round(69 + 12 * Math.log2(hz / 440));
  const note = NOTE_NAMES[((midi % 12) + 12) % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${note}${octave}`;
}

/**
 * Computes live engineering / physics metrics and a `[0, 1]` meter value
 * for any of Ohmie's 37 exported slider kinds (with graceful fallback).
 */
export function computeSliderMetrics(kind: string, value: number): SliderMetrics {
  const { base, params } = parseSliderKind(kind);

  switch (base) {
    case "adcRead": {
      const vref = params.vref ?? 5.0;
      const bits = params.bits ?? 10;
      const levels = Math.pow(2, bits);
      const maxCount = Math.max(1, levels - 1);
      const ratio = vref > 0 ? clamp(value / vref, 0, 1) : 0;
      const count = Math.round(ratio * maxCount);
      const stepMv = (vref / levels) * 1000;
      return {
        primaryLabel: "ADC Count",
        primaryValue: `${count} / ${maxCount}`,
        secondaryLabel: "Step size",
        secondaryValue: stepMv >= 10 ? `${formatFixed(stepMv, 0)} mV` : `${formatFixed(stepMv, 2)} mV`,
        normalizedMeter: ratio,
      };
    }

    case "avgReads": {
      const noise = params.noise ?? 8;
      const n = Math.max(1, Math.round(value));
      const jitter = noise / Math.sqrt(n);
      const calmRatio = clamp(1 - jitter / Math.max(noise, 1), 0, 1);
      return {
        primaryLabel: "Residual Jitter",
        primaryValue: `±${formatFixed(jitter, 1)} counts`,
        secondaryLabel: "Averaging",
        secondaryValue: `${n} sample${n === 1 ? "" : "s"}`,
        normalizedMeter: calmRatio,
      };
    }

    case "binaryBuild": {
      const intVal = Math.round(clamp(value, 0, 15));
      const bits = intVal.toString(2).padStart(4, "0");
      return {
        primaryLabel: "4-Bit Binary",
        primaryValue: bits,
        secondaryLabel: "Decimal",
        secondaryValue: `${intVal}`,
        normalizedMeter: intVal / 15,
      };
    }

    case "debounceWait": {
      const ms = Math.max(0, value);
      let status: string;
      if (ms < 20) status = "Bounces leak";
      else if (ms <= 50) status = "Clean single click";
      else if (ms <= 100) status = "Safe, slightly slow";
      else status = "Feels laggy";
      return {
        primaryLabel: "Switch Behaviour",
        primaryValue: status,
        secondaryLabel: "Ignore Window",
        secondaryValue: `${formatFixed(ms, 0)} ms`,
        normalizedMeter: clamp(ms / 200, 0, 1),
      };
    }

    case "deviceBudget": {
      // Ship build: 4 mA awake (~0.9 s per wake), 34 µA asleep, 1600 mAh battery.
      const intervalMin = Math.max(1, value);
      const periodSec = intervalMin * 60;
      const awakeSec = 0.9;
      const iAvgMa = 0.034 + 4.0 * (awakeSec / periodSec);
      const hours = 1600 / iAvgMa;
      const years = hours / (24 * 365.25);
      return {
        primaryLabel: "Battery Life",
        primaryValue: years >= 1 ? `${formatFixed(years, 1)} yr` : `${formatFixed(hours / 24, 0)} days`,
        secondaryLabel: "Avg Current",
        secondaryValue: `${formatFixed(iAvgMa * 1000, 1)} µA`,
        normalizedMeter: clamp(years / 5.5, 0, 1),
      };
    }

    case "diffSteer": {
      const leftPct = clamp(value, 0, 100);
      const turnRate = (100 - leftPct) * 0.9; // 60..80% -> 36..18 deg/s
      return {
        primaryLabel: "Turn Rate",
        primaryValue: `${formatFixed(turnRate, 0)}°/s`,
        secondaryLabel: "Wheels (L / R)",
        secondaryValue: `${formatFixed(leftPct, 0)}% / 100%`,
        normalizedMeter: clamp(turnRate / 90, 0, 1),
      };
    }

    case "divider": {
      const r1 = params.r1 ?? 10000;
      const vin = params.vin ?? 5.0;
      const r2 = Math.max(0, value);
      const vout = r1 + r2 > 0 ? (vin * r2) / (r1 + r2) : 0;
      return {
        primaryLabel: "Vout",
        primaryValue: `${formatFixed(vout, 2)} V`,
        secondaryLabel: "Ratio",
        secondaryValue: `${formatFixed((vout / Math.max(vin, 0.001)) * 100, 0)}% of ${formatFixed(vin, 0)} V`,
        normalizedMeter: vin > 0 ? clamp(vout / vin, 0, 1) : 0,
      };
    }

    case "encoderCount": {
      // 0..100 slider across 3.0 turns at 20 slots/turn -> 83.33 = 2.5 turns = 50 pulses.
      const turns = clamp(value, 0, 100) / (100 / 3);
      const pulses = Math.round(turns * 20);
      return {
        primaryLabel: "Wheel Turns",
        primaryValue: `${formatFixed(turns, 2)} turns`,
        secondaryLabel: "Slot Blinks",
        secondaryValue: `${pulses} pulses`,
        normalizedMeter: clamp(value / 100, 0, 1),
      };
    }

    case "fkOneLink": {
      const l = params.l ?? 5.0;
      const rad = (value * Math.PI) / 180;
      const x = l * Math.cos(rad);
      const y = l * Math.sin(rad);
      return {
        primaryLabel: "Tip (x, y)",
        primaryValue: `(${formatFixed(x, 2)}, ${formatFixed(y, 2)})`,
        secondaryLabel: "Reach L",
        secondaryValue: `${formatFixed(l, 1)} u`,
        normalizedMeter: clamp((value + 180) / 360, 0, 1),
      };
    }

    case "fkTwoLinkElbow": {
      const l1 = params.l1 ?? 4.0;
      const l2 = params.l2 ?? 3.0;
      const t1 = ((params.theta1 ?? 30) * Math.PI) / 180;
      const t2 = (value * Math.PI) / 180;
      const x = l1 * Math.cos(t1) + l2 * Math.cos(t1 + t2);
      const y = l1 * Math.sin(t1) + l2 * Math.sin(t1 + t2);
      const reach = Math.hypot(x, y);
      return {
        primaryLabel: "Hand (x, y)",
        primaryValue: `(${formatFixed(x, 2)}, ${formatFixed(y, 2)})`,
        secondaryLabel: "Reach",
        secondaryValue: `${formatFixed(reach, 2)} / ${formatFixed(l1 + l2, 1)}`,
        normalizedMeter: clamp(reach / Math.max(l1 + l2, 0.001), 0, 1),
      };
    }

    case "fkTwoLinkShoulder": {
      const l1 = params.l1 ?? 4.0;
      const l2 = params.l2 ?? 3.0;
      const t1 = (value * Math.PI) / 180;
      const t2 = ((params.theta2 ?? 45) * Math.PI) / 180;
      const x = l1 * Math.cos(t1) + l2 * Math.cos(t1 + t2);
      const y = l1 * Math.sin(t1) + l2 * Math.sin(t1 + t2);
      return {
        primaryLabel: "Hand (x, y)",
        primaryValue: `(${formatFixed(x, 2)}, ${formatFixed(y, 2)})`,
        secondaryLabel: "Shoulder θ₁",
        secondaryValue: `${formatFixed(value, 0)}°`,
        normalizedMeter: clamp((value + 180) / 360, 0, 1),
      };
    }

    case "gearRatio": {
      const rpmIn = params.rpmIn ?? 3000;
      const ratio = Math.max(1, value);
      const rpmOut = rpmIn / ratio;
      return {
        primaryLabel: "Output Speed",
        primaryValue: `${formatFixed(rpmOut, 0)} RPM`,
        secondaryLabel: "Torque Boost",
        secondaryValue: `${formatFixed(ratio, 1)}×`,
        normalizedMeter: clamp(1 - rpmOut / Math.max(rpmIn, 1), 0, 1),
      };
    }

    case "hysteresisGap": {
      const noise = params.noise ?? 5;
      const gap = Math.max(0, value);
      let state: string;
      if (gap < noise * 4) state = "Flickers at dusk";
      else if (gap <= 60) state = "Clean switching";
      else state = "Too sluggish";
      return {
        primaryLabel: "Relay State",
        primaryValue: state,
        secondaryLabel: "Band vs Noise",
        secondaryValue: `${formatFixed(gap, 0)} vs ±${formatFixed(noise, 0)}`,
        normalizedMeter: clamp(gap / 100, 0, 1),
      };
    }

    case "indBuck": {
      const vin = params.vin ?? 12.0;
      const duty = clamp(value, 0, 100) / 100;
      const vout = vin * duty;
      return {
        primaryLabel: "Output Voltage",
        primaryValue: `${formatFixed(vout, 2)} V`,
        secondaryLabel: "Duty Cycle",
        secondaryValue: `${formatFixed(duty * 100, 0)}%`,
        normalizedMeter: duty,
      };
    }

    case "indCurrentField": {
      const l = params.l ?? 1.0;
      const energy = 0.5 * l * value * value;
      return {
        primaryLabel: "Stored Energy",
        primaryValue: `${formatFixed(energy, 2)} J`,
        secondaryLabel: "Inductance",
        secondaryValue: `${formatFixed(l, 1)} H`,
        normalizedMeter: clamp(energy / (0.5 * l * 9), 0, 1),
      };
    }

    case "indFreq": {
      const l = params.l ?? 0.01;
      const xl = 2 * Math.PI * Math.max(0, value) * l;
      return {
        primaryLabel: "Reactance X_L",
        primaryValue: `${formatFixed(xl, 1)} Ω`,
        secondaryLabel: "Inductance",
        secondaryValue: `${formatFixed(l * 1000, 0)} mH`,
        normalizedMeter: clamp(value / 2000, 0, 1),
      };
    }

    case "indRL": {
      const v = params.v ?? 5.0;
      const r = params.r ?? 5.0;
      const tau = r > 0 ? value / r : 0;
      const settle = 5 * tau;
      const iFinal = r > 0 ? v / r : 0;
      return {
        primaryLabel: "Time Constant τ",
        primaryValue: `${formatFixed(tau, 2)} s`,
        secondaryLabel: "Settle (5τ) / I∞",
        secondaryValue: `${formatFixed(settle, 2)} s · ${formatFixed(iFinal, 1)} A`,
        normalizedMeter: clamp(value / 3.0, 0, 1),
      };
    }

    case "lineFeel": {
      // Tape center is at +6 cm; two IR eyes straddle it.
      const error = value - 6;
      const absErr = Math.abs(error);
      let eyes: string;
      if (absErr <= 1.0) eyes = "Centered (L: dark · R: dark)";
      else if (error < 0) eyes = "Drifted left (L: light · R: dark)";
      else eyes = "Drifted right (L: dark · R: light)";
      return {
        primaryLabel: "IR Eyes",
        primaryValue: eyes,
        secondaryLabel: "Offset",
        secondaryValue: `${formatFixed(error, 1)} cm`,
        normalizedMeter: clamp(1 - absErr / 18, 0, 1),
      };
    }

    case "motorLoad": {
      const loadPct = clamp(value, 0, 100);
      const speedPct = 100 - loadPct;
      const currentA = 0.2 + 1.8 * (loadPct / 100);
      return {
        primaryLabel: "Shaft Speed",
        primaryValue: `${formatFixed(speedPct, 0)}%`,
        secondaryLabel: "Motor Current",
        secondaryValue: `${formatFixed(currentA, 2)} A`,
        normalizedMeter: speedPct / 100,
      };
    }

    case "noiseFilter": {
      const reads = Math.max(1, Math.round(value));
      let quality: string;
      if (reads < 3) quality = "Spikes pass through";
      else if (reads <= 6) quality = "Smooth & responsive";
      else quality = "Slow to spot box";
      return {
        primaryLabel: "Filter Response",
        primaryValue: quality,
        secondaryLabel: "Window",
        secondaryValue: `${reads} read${reads === 1 ? "" : "s"}`,
        normalizedMeter: clamp((reads - 1) / 8, 0, 1),
      };
    }

    case "pidKd": {
      let state: string;
      if (value < 6) state = "Under-damped wobble";
      else if (value <= 14) state = "Settled & smooth";
      else state = "Jittery derivative kick";
      return {
        primaryLabel: "Damping",
        primaryValue: state,
        secondaryLabel: "Kd",
        secondaryValue: formatFixed(value, 1),
        normalizedMeter: clamp(value / 20, 0, 1),
      };
    }

    case "pidKi": {
      let state: string;
      if (value < 2) state = "Slight steady lean";
      else if (value <= 8) state = "Straight & level";
      else state = "Integral windup swing";
      return {
        primaryLabel: "Steady-State Trim",
        primaryValue: state,
        secondaryLabel: "Ki",
        secondaryValue: formatFixed(value, 1),
        normalizedMeter: clamp(value / 16, 0, 1),
      };
    }

    case "pidKp": {
      let state: string;
      if (value < 25) state = "Too weak — slumps";
      else if (value < 55) state = "Moderate pushback";
      else state = "Strong restoring grip";
      return {
        primaryLabel: "Stiffness",
        primaryValue: state,
        secondaryLabel: "Kp",
        secondaryValue: formatFixed(value, 0),
        normalizedMeter: clamp(value / 90, 0, 1),
      };
    }

    case "pwmDuty": {
      const dutyPct = clamp(value / 255, 0, 1) * 100;
      const vAvg = 5 * (dutyPct / 100);
      return {
        primaryLabel: "Duty Cycle",
        primaryValue: `${formatFixed(dutyPct, 1)}%`,
        secondaryLabel: "Avg Voltage (5 V)",
        secondaryValue: `${formatFixed(vAvg, 2)} V`,
        normalizedMeter: dutyPct / 100,
      };
    }

    case "rcCharging": {
      const tau = Math.max(1e-6, params.tau ?? 1.0);
      const t = Math.max(0, value);
      const frac = 1 - Math.exp(-t / tau);
      const taus = t / tau;
      return {
        primaryLabel: "Charged",
        primaryValue: `${formatFixed(frac * 100, 1)}%`,
        secondaryLabel: "Elapsed",
        secondaryValue: `${formatFixed(taus, 1)} τ`,
        normalizedMeter: clamp(frac, 0, 1),
      };
    }

    case "servoPulse": {
      const angle = clamp((value - 1.0) * 180, 0, 180);
      return {
        primaryLabel: "Horn Angle",
        primaryValue: `${formatFixed(angle, 0)}°`,
        secondaryLabel: "Pulse Width",
        secondaryValue: `${formatFixed(value, 2)} ms`,
        normalizedMeter: angle / 180,
      };
    }

    case "sleepLife": {
      // 1000 mAh cell, 10.5 mA awake, 0.03 mA asleep -> crosses 30 days near 87% sleep.
      const sleepFrac = clamp(value, 0, 99.9) / 100;
      const iAvgMa = (1 - sleepFrac) * 10.5 + sleepFrac * 0.03;
      const days = 1000 / iAvgMa / 24;
      return {
        primaryLabel: "Battery Life",
        primaryValue: days >= 30 ? `${formatFixed(days / 30, 1)} mo` : `${formatFixed(days, 1)} days`,
        secondaryLabel: "Awake Duty",
        secondaryValue: `${formatFixed((1 - sleepFrac) * 100, 1)}%`,
        normalizedMeter: clamp(days / 45, 0, 1),
      };
    }

    case "sonarRange": {
      // Speed of sound ≈ 343 m/s = 34.3 cm/ms; divide by 2 for round-trip echo.
      const distanceCm = (Math.max(0, value) * 34.3) / 2;
      return {
        primaryLabel: "Distance",
        primaryValue: `${formatFixed(distanceCm, 1)} cm`,
        secondaryLabel: "Echo Time",
        secondaryValue: `${formatFixed(value, 2)} ms`,
        normalizedMeter: clamp(distanceCm / 260, 0, 1),
      };
    }

    case "stepperAngle": {
      const stepDeg = params.stepDeg ?? 1.8;
      const angle = value * stepDeg;
      return {
        primaryLabel: "Shaft Angle",
        primaryValue: `${formatFixed(angle, 1)}°`,
        secondaryLabel: "Steps",
        secondaryValue: `${Math.round(value)} × ${formatFixed(stepDeg, 1)}°`,
        normalizedMeter: clamp((angle % 360) / 360, 0, 1),
      };
    }

    case "toneFreq": {
      const hz = Math.max(1, value);
      const periodMs = 1000 / hz;
      return {
        primaryLabel: "Pitch",
        primaryValue: `${formatFixed(hz, 0)} Hz (${frequencyToNote(hz)})`,
        secondaryLabel: "Period",
        secondaryValue: `${formatFixed(periodMs, 2)} ms`,
        normalizedMeter: clamp(hz / 2000, 0, 1),
      };
    }

    default: {
      return {
        primaryLabel: "Value",
        primaryValue: formatSliderValue(value),
        normalizedMeter: clamp(value / 100, 0, 1),
      };
    }
  }
}
