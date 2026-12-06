// Little UI sounds (generated tones in assets/sounds, not downloaded): Puck's boop, a soft
// button tick, the "paired" chime and the photo shutter. Mixes with your music and plays
// even with the silent switch on (it's a demo); failures are silent.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from "expo-audio";

const SOURCES = {
  boop: require("../../assets/sounds/boop.wav"),
  tick: require("../../assets/sounds/tick.wav"),
  chime: require("../../assets/sounds/chime.wav"),
  shutter: require("../../assets/sounds/shutter.wav"),
} as const;
type Name = keyof typeof SOURCES;
const VOLUME: Record<Name, number> = { boop: 0.8, tick: 0.35, chime: 0.7, shutter: 0.8 };

let modeSet = false;
const players = new Map<Name, AudioPlayer>();

function play(name: Name) {
  try {
    if (!modeSet) {
      modeSet = true;
      void setAudioModeAsync({ playsInSilentMode: true, interruptionMode: "mixWithOthers" }).catch(() => {});
    }
    let p = players.get(name);
    if (!p) {
      p = createAudioPlayer(SOURCES[name]);
      p.volume = VOLUME[name];
      players.set(name, p);
    }
    const player = p;
    void player.seekTo(0).then(() => player.play()).catch(() => {});
  } catch {
    // no audio (e.g. a build without expo-audio): stay quiet
  }
}

export const sound = {
  boop: () => play("boop"),
  tick: () => play("tick"),
  chime: () => play("chime"),
  shutter: () => play("shutter"),
};
