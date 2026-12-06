// /stage — the live projector view (graph + ticker + big-moment flourishes).
import type { Metadata } from "next";
import Stage from "./Stage";

export const metadata: Metadata = { title: "Vibe-Rater · Live" };

export default function StagePage() {
  return <Stage />;
}
