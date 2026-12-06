import { continueRender, delayRender, staticFile } from "remotion";

export const C = {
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
  mint: "#2FBF71",
  blue: "#2F7BFF",
  imsg: "#1F8BFF",
  bubbleGrey: "#E9E9EB",
};

export const F = {
  display: "Bricolage, system-ui, sans-serif",
  mono: "JBMono, ui-monospace, monospace",
  emoji: "'Apple Color Emoji', 'Noto Color Emoji', sans-serif",
};

export const heat = (s: number) => (s >= 75 ? C.tomato : s >= 50 ? C.sunshine : C.grey);

const FACES: [string, string, string][] = [
  ["Bricolage", "BricolageGrotesque_500Medium.ttf", "500"],
  ["Bricolage", "BricolageGrotesque_700Bold.ttf", "700"],
  ["Bricolage", "BricolageGrotesque_800ExtraBold.ttf", "800"],
  ["JBMono", "JetBrainsMono_500Medium.ttf", "500"],
  ["JBMono", "JetBrainsMono_700Bold.ttf", "700"],
];

if (typeof document !== "undefined") {
  const handle = delayRender("fonts");
  Promise.all(
    FACES.map(([family, file, weight]) => {
      const face = new FontFace(family, `url(${staticFile(`fonts/${file}`)})`, { weight });
      (document.fonts as unknown as { add: (f: FontFace) => void }).add(face);
      return face.load();
    }),
  )
    .then(() => continueRender(handle))
    .catch((e) => {
      console.error(e);
      continueRender(handle);
    });
}
