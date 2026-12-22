import type { SVGProps } from "react";

export interface SubjectIconProps extends SVGProps<SVGSVGElement> {
  icon: string;
  size?: number;
}

/**
 * Maps Ohmie iOS SF Symbol names from `manifest.json` to crisp inline SVG icons.
 */
export function SubjectIcon({
  icon,
  size = 22,
  className = "",
  ...rest
}: SubjectIconProps) {
  const baseProps: SVGProps<SVGSVGElement> = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
    className,
    ...rest,
  };

  switch (icon) {
    case "bolt.fill":
      return (
        <svg {...baseProps}>
          <path
            d="M13 2L4.5 13.5h6.5L10 22l9.5-11.5h-6.5L13 2z"
            fill="currentColor"
            stroke="none"
          />
        </svg>
      );

    case "cpu":
      return (
        <svg {...baseProps}>
          <rect x="6" y="6" width="12" height="12" rx="2" />
          <rect x="9.5" y="9.5" width="5" height="5" rx="0.75" fill="currentColor" stroke="none" />
          <path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />
        </svg>
      );

    case "chevron.left.forwardslash.chevron.right":
      return (
        <svg {...baseProps}>
          <path d="M8 7l-5 5 5 5" />
          <path d="M16 7l5 5-5 5" />
          <path d="M14 4l-4 16" />
        </svg>
      );

    case "cable.connector":
      return (
        <svg {...baseProps}>
          <path d="M6 18l-2 2M18 6l2-2" />
          <path d="M9 15l6-6" />
          <rect
            x="4.5"
            y="12.5"
            width="5"
            height="7"
            rx="1.5"
            transform="rotate(45 7 16)"
          />
          <rect
            x="14.5"
            y="4.5"
            width="5"
            height="7"
            rx="1.5"
            transform="rotate(45 17 8)"
          />
        </svg>
      );

    case "gearshape.2.fill":
      return (
        <svg {...baseProps}>
          <circle cx="9.5" cy="14" r="3.5" />
          <path d="M9.5 8.5v2M9.5 17.5v2M4 14h2M13 14h2M5.6 10.1l1.4 1.4M12 16.5l1.4 1.4M13.4 10.1L12 11.5M7 16.5l-1.4 1.4" />
          <circle cx="17" cy="7.5" r="2.2" />
          <path d="M17 3.8v1.5M17 9.7v1.5M13.3 7.5h1.5M19.2 7.5h1.5" />
        </svg>
      );

    case "function":
      return (
        <svg {...baseProps}>
          <path d="M9 20c1.5 0 2.2-1 2.6-3l1.8-10C13.8 5 14.6 4 16 4c1 0 1.6.4 2 1" />
          <path d="M7 11h8" />
          <path d="M6 20c1 0 1.7-.4 2-1" />
        </svg>
      );

    case "sum":
      return (
        <svg {...baseProps}>
          <path d="M18 5H6l6 7-6 7h12" />
        </svg>
      );

    case "cube":
      return (
        <svg {...baseProps}>
          <path d="M12 2.5L20 7v10l-8 4.5L4 17V7l8-4.5z" />
          <path d="M12 11.5L20 7M12 11.5L4 7M12 11.5v10" />
        </svg>
      );

    case "point.3.filled.connected.trianglepath.dotted":
      return (
        <svg {...baseProps}>
          <circle cx="12" cy="5" r="2.2" fill="currentColor" stroke="none" />
          <circle cx="5.5" cy="18" r="2.2" fill="currentColor" stroke="none" />
          <circle cx="18.5" cy="18" r="2.2" fill="currentColor" stroke="none" />
          <path d="M10.7 7.2L6.8 15.8M13.3 7.2l3.9 8.6M8 18h8" strokeDasharray="2.2 2.2" />
        </svg>
      );

    case "brain":
      return (
        <svg {...baseProps}>
          <path d="M12 4.5a3 3 0 0 0-5.4-1 3.2 3.2 0 0 0-2.6 4.7 3.2 3.2 0 0 0 .5 5.6 3.2 3.2 0 0 0 3.5 5.2 2.8 2.8 0 0 0 4-1.5V4.5z" />
          <path d="M12 4.5a3 3 0 0 1 5.4-1 3.2 3.2 0 0 1 2.6 4.7 3.2 3.2 0 0 1-.5 5.6 3.2 3.2 0 0 1-3.5 5.2 2.8 2.8 0 0 1-4-1.5V4.5z" />
        </svg>
      );

    case "bolt.horizontal.circle":
      return (
        <svg {...baseProps}>
          <circle cx="12" cy="12" r="9" />
          <path d="M7.5 12h2.2l1.3-2.5 2 5 1.3-2.5h2.2" />
        </svg>
      );

    case "waveform.path":
      return (
        <svg {...baseProps}>
          <path d="M2.5 12h3l2.2-6 3.3 12 3.3-10 2.2 4h5" />
        </svg>
      );

    case "bolt.batteryblock":
      return (
        <svg {...baseProps}>
          <rect x="3" y="7" width="16" height="10" rx="2" />
          <path d="M21 10v4" />
          <path d="M11.5 9.5L9.5 12h3l-2 2.5" />
        </svg>
      );

    case "antenna.radiowaves.left.and.right":
      return (
        <svg {...baseProps}>
          <circle cx="12" cy="11" r="1.75" fill="currentColor" stroke="none" />
          <path d="M12 12.75V20" />
          <path d="M8.5 7.5a5 5 0 0 0 0 7M15.5 7.5a5 5 0 0 1 0 7" />
          <path d="M5.5 4.8a9 9 0 0 0 0 12.4M18.5 4.8a9 9 0 0 1 0 12.4" />
        </svg>
      );

    case "number.square.fill":
      return (
        <svg {...baseProps}>
          <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
          <path d="M9.5 8v8M14.5 8v8M7.5 10.5h9M7.5 13.5h9" />
        </svg>
      );

    case "hand.raised.fill":
      return (
        <svg {...baseProps}>
          <path d="M7 12V6.5a1.25 1.25 0 0 1 2.5 0V11" />
          <path d="M9.5 11V5a1.25 1.25 0 0 1 2.5 0v6" />
          <path d="M12 11V5.75a1.25 1.25 0 0 1 2.5 0V11" />
          <path d="M14.5 11V8a1.25 1.25 0 0 1 2.5 0v6a6 6 0 0 1-6 6h-1a5 5 0 0 1-5-5v-3a1.25 1.25 0 0 1 2-1" />
        </svg>
      );

    case "fan.fill":
      return (
        <svg {...baseProps}>
          <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
          <path d="M12 10C12 6.5 15 4 17 6c1.5 1.5-.5 4-5 4z" />
          <path d="M14 12c3.5 0 6 3 4 5-1.5 1.5-4-.5-4-5z" />
          <path d="M12 14c0 3.5-3 6-5 4-1.5-1.5.5-4 5-4z" />
          <path d="M10 12c-3.5 0-6-3-4-5 1.5-1.5 4 .5 4 5z" />
        </svg>
      );

    default:
      return (
        <svg {...baseProps}>
          <circle cx="12" cy="12" r="8" />
          <path d="M12 8v4l3 2" />
        </svg>
      );
  }
}
