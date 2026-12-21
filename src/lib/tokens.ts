export type TokenSource = "sheet" | "derived" | "semantic";

export type TokenStep = {
  hex: string;
  source: TokenSource;
};

export const primary = {
  50: { hex: "#F9FFE6", source: "derived" },
  100: { hex: "#F4FFCC", source: "derived" },
  200: { hex: "#E6FF8D", source: "sheet" },
  300: { hex: "#E1FE76", source: "sheet" },
  400: { hex: "#DBFE5A", source: "sheet" },
  500: { hex: "#C7FE01", source: "sheet" },
  600: { hex: "#A9D801", source: "sheet" },
  700: { hex: "#91B901", source: "sheet" },
  800: { hex: "#465900", source: "sheet" },
  900: { hex: "#324000", source: "sheet" },
  950: { hex: "#161C00", source: "sheet" },
} as const satisfies Record<number, TokenStep>;

export const neutral = {
  50: { hex: "#FDFDFD", source: "sheet" },
  100: { hex: "#F7F7F7", source: "sheet" },
  200: { hex: "#E6E6E6", source: "sheet" },
  300: { hex: "#CFCFCF", source: "sheet" },
  400: { hex: "#ADADAD", source: "sheet" },
  500: { hex: "#8A8A8A", source: "sheet" },
  600: { hex: "#676767", source: "sheet" },
  700: { hex: "#515151", source: "sheet" },
  800: { hex: "#2A2A2A", source: "derived" },
  900: { hex: "#141414", source: "derived" },
  950: { hex: "#0A0A0A", source: "derived" },
} as const satisfies Record<number, TokenStep>;

export const neutralExtras = {
  hover: { hex: "#FBFBFB", source: "sheet" },
  pressed: { hex: "#B8B8B8", source: "sheet" },
} as const satisfies Record<string, TokenStep>;

export const success = {
  50: { hex: "#ECFDF5", source: "semantic" },
  100: { hex: "#D1FAE5", source: "semantic" },
  200: { hex: "#A7F3D0", source: "semantic" },
  300: { hex: "#6EE7B7", source: "semantic" },
  400: { hex: "#34D399", source: "semantic" },
  500: { hex: "#10B981", source: "semantic" },
  600: { hex: "#059669", source: "semantic" },
  700: { hex: "#047857", source: "semantic" },
  800: { hex: "#065F46", source: "semantic" },
  900: { hex: "#064E3B", source: "semantic" },
} as const satisfies Record<number, TokenStep>;

export const warning = {
  50: { hex: "#FFFBEB", source: "semantic" },
  100: { hex: "#FEF3C7", source: "semantic" },
  200: { hex: "#FDE68A", source: "semantic" },
  300: { hex: "#FCD34D", source: "semantic" },
  400: { hex: "#FBBF24", source: "semantic" },
  500: { hex: "#F59E0B", source: "semantic" },
  600: { hex: "#D97706", source: "semantic" },
  700: { hex: "#B45309", source: "semantic" },
  800: { hex: "#92400E", source: "semantic" },
  900: { hex: "#78350F", source: "semantic" },
} as const satisfies Record<number, TokenStep>;

export const error = {
  50: { hex: "#FEF2F2", source: "semantic" },
  100: { hex: "#FEE2E2", source: "semantic" },
  200: { hex: "#FECACA", source: "semantic" },
  300: { hex: "#FCA5A5", source: "semantic" },
  400: { hex: "#F87171", source: "semantic" },
  500: { hex: "#EF4444", source: "semantic" },
  600: { hex: "#DC2626", source: "semantic" },
  700: { hex: "#B91C1C", source: "semantic" },
  800: { hex: "#991B1B", source: "semantic" },
  900: { hex: "#7F1D1D", source: "semantic" },
} as const satisfies Record<number, TokenStep>;

export const families = {
  primary,
  neutral,
  success,
  warning,
  error,
} as const;

export type TokenRow = {
  id: string;
  family: string;
  step: string;
  hex: string;
  source: TokenSource;
};

export const tokenRows: TokenRow[] = [
  ...Object.entries(families).flatMap(([family, scale]) =>
    Object.entries(scale).map(([step, token]) => ({
      id: `${family}-${step}`,
      family,
      step,
      hex: token.hex,
      source: token.source,
    })),
  ),
  {
    id: "neutral-hover",
    family: "neutral",
    step: "hover",
    hex: neutralExtras.hover.hex,
    source: neutralExtras.hover.source,
  },
  {
    id: "neutral-pressed",
    family: "neutral",
    step: "pressed",
    hex: neutralExtras.pressed.hex,
    source: neutralExtras.pressed.source,
  },
];

export type ContrastPair = {
  id: string;
  label: string;
  foreground: string;
  background: string;
  usage: string;
};

/** Text pairings the UI actually ships. Each one must clear 4.5:1. */
export const contrastPairs: ContrastPair[] = [
  {
    id: "body-light",
    label: "Body light",
    foreground: neutral[900].hex,
    background: neutral[50].hex,
    usage: "Body text on the light page",
  },
  {
    id: "muted-light",
    label: "Muted light",
    foreground: neutral[600].hex,
    background: neutral[50].hex,
    usage: "Muted text on the light page",
  },
  {
    id: "link-light",
    label: "Link light",
    foreground: primary[800].hex,
    background: neutral[50].hex,
    usage: "Links on the light page",
  },
  {
    id: "body-dark",
    label: "Body dark",
    foreground: neutral[100].hex,
    background: neutral[950].hex,
    usage: "Body text on the dark page",
  },
  {
    id: "muted-dark",
    label: "Muted dark",
    foreground: neutral[400].hex,
    background: neutral[950].hex,
    usage: "Muted text on the dark page",
  },
  {
    id: "link-dark",
    label: "Link dark",
    foreground: primary[500].hex,
    background: neutral[950].hex,
    usage: "Links on the dark page",
  },
  {
    id: "body-card-dark",
    label: "Card dark",
    foreground: neutral[100].hex,
    background: neutral[900].hex,
    usage: "Body text on a dark card",
  },
  {
    id: "muted-card-dark",
    label: "Muted card",
    foreground: neutral[400].hex,
    background: neutral[900].hex,
    usage: "Muted text on a dark card",
  },
  {
    id: "link-card-dark",
    label: "Link card",
    foreground: primary[500].hex,
    background: neutral[900].hex,
    usage: "Links on a dark card",
  },
  {
    id: "action",
    label: "Button",
    foreground: neutral[950].hex,
    background: primary[500].hex,
    usage: "Primary button",
  },
  {
    id: "action-hover",
    label: "Button hover",
    foreground: neutral[950].hex,
    background: primary[600].hex,
    usage: "Primary button hover",
  },
  {
    id: "action-pressed",
    label: "Button pressed",
    foreground: neutral[950].hex,
    background: primary[700].hex,
    usage: "Primary button pressed",
  },
  {
    id: "success-light",
    label: "Success light",
    foreground: success[800].hex,
    background: success[50].hex,
    usage: "Success badge in light theme",
  },
  {
    id: "warning-light",
    label: "Warning light",
    foreground: warning[800].hex,
    background: warning[50].hex,
    usage: "Warning badge in light theme",
  },
  {
    id: "error-light",
    label: "Error light",
    foreground: error[800].hex,
    background: error[50].hex,
    usage: "Error badge in light theme",
  },
  {
    id: "success-dark",
    label: "Success dark",
    foreground: success[100].hex,
    background: success[900].hex,
    usage: "Success badge in dark theme",
  },
  {
    id: "warning-dark",
    label: "Warning dark",
    foreground: warning[100].hex,
    background: warning[900].hex,
    usage: "Warning badge in dark theme",
  },
  {
    id: "error-dark",
    label: "Error dark",
    foreground: error[100].hex,
    background: error[900].hex,
    usage: "Error badge in dark theme",
  },
  {
    id: "destructive",
    label: "Destructive",
    foreground: neutral[50].hex,
    background: error[700].hex,
    usage: "Destructive button",
  },
];

/** Documented failure. White text must never sit on brand lime. */
export const rejectedContrastPairs: ContrastPair[] = [
  {
    id: "white-on-lime",
    label: "White on lime",
    foreground: "#FFFFFF",
    background: primary[500].hex,
    usage: "Rejected. White on primary-500 is about 1.19:1",
  },
];

function channel(value: number): number {
  const scaled = value / 255;
  return scaled <= 0.03928
    ? scaled / 12.92
    : ((scaled + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const raw = hex.replace("#", "");
  const red = Number.parseInt(raw.slice(0, 2), 16);
  const green = Number.parseInt(raw.slice(2, 4), 16);
  const blue = Number.parseInt(raw.slice(4, 6), 16);
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
}

export function contrastRatio(foreground: string, background: string): number {
  const first = luminance(foreground);
  const second = luminance(background);
  const lighter = Math.max(first, second);
  const darker = Math.min(first, second);
  return (lighter + 0.05) / (darker + 0.05);
}

export const contrastFloor = 4.5;
