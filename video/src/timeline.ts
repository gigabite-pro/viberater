import React from "react";
import { ColdOpen, IMessage, StanDM, Story, VibeForm } from "./scenes/s01_story";
import { Find, EventScene, Graph3D, Sync, Teaser } from "./scenes/s02_app";
import { Bump, Creator, Outro, Pods, StageScene, Vouch } from "./scenes/s03_irl";
import { UGC } from "./scenes/s04_ugc";
import { Algo } from "./scenes/s05_algo";
import { Arch } from "./scenes/s06_arch";
import { Money } from "./scenes/s07_money";

export const TRANSITION = 15;

export type Scene = {
  id: string;
  dur: number;
  C: React.FC;
  enter?: "slide-left" | "slide-right" | "slide-up" | "wipe" | "wipe-up" | "fade";
  /** music ducking windows in local frames: [from, to, volume multiplier] */
  duck?: [number, number, number][];
};


export const SCENES: Scene[] = [
  { id: "cold", dur: 120, C: ColdOpen },
  { id: "story", dur: 180, C: Story, enter: "slide-up" },
  { id: "dm", dur: 150, C: StanDM, enter: "slide-left" },
  { id: "form", dur: 240, C: VibeForm, enter: "slide-left", duck: [[170, 190, 0.7]] },
  { id: "imessage", dur: 300, C: IMessage, enter: "wipe", duck: [[4, 30, 0.6], [146, 190, 0.75]] },
  { id: "teaser", dur: 225, C: Teaser, enter: "slide-left" },
  { id: "sync", dur: 315, C: Sync, enter: "wipe-up" },
  { id: "algo", dur: 240, C: Algo, enter: "slide-left" },
  { id: "graph3d", dur: 195, C: Graph3D, enter: "slide-left" },
  { id: "event", dur: 270, C: EventScene, enter: "wipe", duck: [[40, 60, 0.7], [212, 240, 0.7]] },
  { id: "find", dur: 255, C: Find, enter: "slide-left" },
  { id: "bump", dur: 450, C: Bump, enter: "slide-up", duck: [[40, 70, 0.55], [154, 170, 0.7]] },
  { id: "pods", dur: 210, C: Pods, enter: "wipe" },
  { id: "vouch", dur: 255, C: Vouch, enter: "slide-left", duck: [[56, 148, 0.85]] },
  { id: "stage", dur: 135, C: StageScene, enter: "wipe-up" },
  { id: "creator", dur: 450, C: Creator, enter: "slide-left" },
  { id: "ugc", dur: 180, C: UGC, enter: "wipe" },
  { id: "money", dur: 210, C: Money, enter: "slide-left" },
  { id: "arch", dur: 180, C: Arch, enter: "wipe" },
  { id: "outro", dur: 180, C: Outro, enter: "slide-up" },
];

export const sceneStarts = () => {
  const out: number[] = [];
  let t = 0;
  SCENES.forEach((s, i) => {
    out.push(t);
    t += s.dur - (i < SCENES.length - 1 ? TRANSITION : 0);
  });
  return out;
};

export const TOTAL = SCENES.reduce((a, s) => a + s.dur, 0) - TRANSITION * (SCENES.length - 1);
