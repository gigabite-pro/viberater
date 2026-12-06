// Vibe-Rater design tokens. Duolingo energy, not vibe-coded. NO PURPLE.
export const color = {
  ink: "#111111",
  paper: "#FAF7F0",
  paperDeep: "#F1ECDF",
  tomato: "#FF4F1F",
  tomatoDeep: "#D93A0D",
  sunshine: "#FFC93C",
  sunshineDeep: "#E0A800",
  grey: "#B9B3A6",
  greyDeep: "#8A8476",
  white: "#FFFFFF",
  mint: "#2FBF71", // success ticks only
};

export const font = {
  regular: "BricolageGrotesque_400Regular",
  medium: "BricolageGrotesque_500Medium",
  bold: "BricolageGrotesque_700Bold",
  black: "BricolageGrotesque_800ExtraBold",
  mono: "JetBrainsMono_500Medium",
  monoBold: "JetBrainsMono_700Bold",
};

export const radius = { sm: 10, md: 16, lg: 24, pill: 999 };
export const border = 2;
export const shadowOffset = 4;
export const space = (n: number) => n * 4;

/** grey -> sunshine -> tomato */
export function heatColor(score: number): string {
  if (score >= 75) return color.tomato;
  if (score >= 50) return color.sunshine;
  return color.grey;
}
