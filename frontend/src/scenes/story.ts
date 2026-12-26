import { taunts } from "./taunts";
// Camera positions are in PlayCanvas space (east, height, south). Actors face a ground target.
type Point = [number, number, number];
type Actor = "graham" | "ben" | "doug" | "louis" | "meghan" | "aiden";
type Blocking = [Actor, number, number, number, number];
export interface Shot {
  jaw?: string;
  seconds?: number;
  speaker: string;
  radio?: boolean;
  line: string;
  from: Point;
  to: Point;
  focus: Point;
  fov: number;
  portraitDistance?: number;
  cast?: Blocking[];
  infected?: [number, number, number][];
  van?: "parked" | "depart";
}
export interface Sequence {
  defeat?: boolean;
  title: string;
  chapter: number;
  shots: Shot[];
}

export const openings: Sequence[] = [
  {
    chapter: 1,
    title: "West Gate",
    shots: [
      {
        radio: true,
        speaker: "Meghan · last voicemail",
        line: "Graham, keep your headphones on. The next siren isn’t a drill.",
        from: [8.8, 2.3, 8.7],
        to: [10.25, 1.28, 8.1],
        focus: [12.7, 1.23, 8.1],
        fov: 49,
        infected: [
          [12.9, 8.1, 90],
          [14.2, 6.9, -10],
          [14.8, 9.2, -165],
        ],
      },
      {
        speaker: "Graham",
        line: "Meg? Pick up. Everyone in the street just turned at once.",
        from: [5.4, 1.25, 8.6],
        to: [4.9, 1.55, 8],
        focus: [3.6, 1.43, 7.5],
        fov: 39,
        cast: [["graham", 3.6, 7.5, 8.5, 7.5]],
      },
      {
        speaker: "Ben",
        line: "They took her through my gate. Get that breaker back on. I’ll get you through.",
        from: [5.8, 1.7, 7.4],
        to: [6.7, 1.85, 6.9],
        focus: [8.5, 1.93, 7.5],
        fov: 36,
        cast: [["ben", 8.5, 7.5, 3.6, 7.5]],
      },
    ],
  },
  {
    chapter: 2,
    title: "South Market",
    shots: [
      {
        radio: true,
        speaker: "Sam · dispatch",
        line: "Doug, your clinic’s still on the air. How many patients?",
        from: [7, 7, 31],
        to: [9, 4, 27],
        focus: [8.5, 1, 21],
        fov: 45,
      },
      {
        speaker: "Doug",
        line: "Six. Seven if you count that mess growin' out the damn sink.",
        from: [9.2, 1.92, 30.1],
        to: [8.3, 2.06, 30.6],
        focus: [8.5, 1.99, 32.5],
        fov: 35,
        cast: [["doug", 8.5, 32.5, 8.5, 29.5]],
      },
      {
        speaker: "Doug",
        line: "That joint bloom every time the siren hit. Hold the beacon, I'ma trace the shipment.",
        from: [9, 1.1, 27],
        to: [8.5, 1.48, 26.1],
        focus: [8.5, 1.56, 22.5],
        fov: 43,
      },
    ],
  },
  {
    chapter: 3,
    title: "Blackwater Docks",
    shots: [
      {
        radio: true,
        speaker: "Sam · dispatch",
        line: "The samples came off this pier. The crew signed for them two days ago.",
        from: [22, 12, 26],
        to: [18, 8, 23],
        focus: [13, 5.7, 15],
        fov: 49,
      },
      {
        radio: true,
        speaker: "Dock crew · emergency channel",
        line: "We’re still here! The Dredger dropped a container across our hatch.",
        from: [9, 2.8, 21],
        to: [9.6, 4.4, 21.5],
        focus: [13, 5.1, 18],
        fov: 46,
      },
      {
        speaker: "Graham",
        line: "Hang on. The manifest should have a release code for the crane.",
        from: [8, 2.5, 23],
        to: [9, 1.4, 22],
        focus: [8.5, 1.52, 18.5],
        fov: 42,
      },
    ],
  },
  {
    chapter: 4,
    title: "Project Helix",
    shots: [
      {
        radio: true,
        speaker: "Sam · dispatch",
        line: "I’ve got two distress calls from Louis. Same voice. Different rooms.",
        from: [16.5, 1, 25],
        to: [17, 1.8, 20],
        focus: [16.5, 1.6, 15],
        fov: 52,
      },
      {
        speaker: "Louis",
        line: "Ask which one stole a flight suit. Actually, don’t. It learns fast.",
        from: [24.7, 1.4, 17.8],
        to: [25.7, 1.5, 17],
        focus: [25.5, 1.41, 15.3],
        fov: 38,
        cast: [["louis", 25.5, 15.3, 25.5, 18]],
      },
      {
        radio: true,
        speaker: "Meghan · hidden recording",
        line: "The cultures were supposed to contain it. I hid the proof on the lab server.",
        from: [25, 2.1, 11],
        to: [24.7, 1.25, 10],
        focus: [27, 1.7, 8],
        fov: 46,
      },
    ],
  },
  {
    chapter: 5,
    title: "The Citadel",
    shots: [
      {
        radio: true,
        speaker: "Sam · dispatch",
        line: "Three towers. One signal. Wait… someone’s knocking on the line.",
        from: [15, 15, 18],
        to: [21, 11, 15],
        focus: [30, 7.5, 5],
        fov: 52,
      },
      {
        speaker: "Meghan",
        line: "Graham? They locked me in here with the shutdown codes. Bad idea.",
        from: [5, 1.5, 26.2],
        to: [4, 1.5, 25.3],
        focus: [2.5, 1.42, 25.5],
        fov: 36,
        cast: [["meghan", 2.5, 25.5, 6, 25.5]],
      },
      {
        speaker: "Meghan",
        line: "You cut the towers. I’ll kill the backup. Then we go after the Siren.",
        from: [24, 1.1, 15],
        to: [25.2, 1.3, 12.6],
        focus: [25.5, 2, 8.5],
        fov: 52,
      },
    ],
  },
];

const reunion: Blocking[] = [
  ["meghan", 2.5, 25.5, 4, 25.5],
  ["graham", 4, 25.5, 2.5, 25.5],
];
export const rescue: Sequence = {
  chapter: 5,
  title: "Off the air",
  shots: [
    {
      speaker: "Graham",
      line: "I kept the headphones on.",
      from: [3.25, 1.5, 27.67],
      to: [3.25, 1.45, 27.35],
      focus: [3.25, 1.32, 25.5],
      fov: 43,
      portraitDistance: 1.56,
      cast: reunion,
    },
    {
      speaker: "Meghan",
      line: "Good. Now take them off. Hear that? Nothing.",
      from: [3.92, 1.54, 26.2],
      to: [3.75, 1.5, 26],
      focus: [2.5, 1.46, 25.5],
      fov: 33,
      cast: reunion,
    },
    {
      radio: true,
      speaker: "Aiden · runway",
      line: "That rumble’s the runway coming apart. South, then east. I’ll hold the van!",
      from: [15.4, 1.25, 38.5],
      to: [15.6, 1.5, 37.7],
      focus: [17, 1.22, 34.5],
      fov: 46,
      portraitDistance: 1.15,
      cast: [["aiden", 16.5, 34.5, 15.4, 37]],
      van: "parked",
    },
  ],
};

export const ending: Sequence = {
  chapter: 5,
  title: "Last ride",
  shots: [
    {
      speaker: "Aiden",
      line: "Both of you in. And somebody tell me we didn’t come all this way for a USB stick.",
      from: [15.35, 1.33, 36.8],
      to: [15.45, 1.6, 36.25],
      focus: [16.5, 1.64, 34.5],
      fov: 41,
      portraitDistance: 1.15,
      cast: [["aiden", 16.5, 34.5, 15.4, 37]],
      van: "parked",
    },
    {
      speaker: "Meghan",
      line: "Every station in the city has the Helix files now. You can keep the stick.",
      from: [14.8, 1.48, 34.8],
      to: [15, 1.5, 35.6],
      focus: [15.8, 1.45, 36.5],
      fov: 35,
      cast: [["meghan", 15.8, 36.5, 15, 35]],
      van: "parked",
    },
    {
      speaker: "Graham",
      line: "Aiden? Let’s leave the radio off for a while.",
      from: [15.4, 1.1, 37],
      to: [17.5, 3.4, 38],
      focus: [23, 1.1, 34.5],
      fov: 44,
      van: "depart",
    },
  ],
};

export function duration(shot: Shot) {
  return shot.seconds ?? Math.max(3.2, 0.85 + shot.line.length / 17);
}

export function frame(scene: Sequence, elapsed: number, reduced: boolean, aspect = 1) {
  const total = scene.shots.reduce((sum, shot) => sum + duration(shot), 0);
  let time = elapsed;
  for (const shot of scene.shots) {
    const length = duration(shot);
    if (time < length) {
      const t = time / length;
      const motion = reduced ? 0.5 : t * t * (3 - 2 * t);
      // Back up for two-subject shots so both fit on a narrow phone.
      const distance = aspect < 1 ? (shot.portraitDistance ?? 1) : 1;
      const position = shot.from.map((v, i) => {
        const camera = v + (shot.to[i] - v) * motion;
        return shot.focus[i] + (camera - shot.focus[i]) * distance;
      }) as Point;
      return {
        shot,
        position,
        turn: reduced ? 1 : Math.min(1, Math.max(0, (t - 0.4) * 6)),
        progress: elapsed / total,
        drive: shot.van === "depart" && !reduced ? t * t * 11 : 0,
        fade: reduced ? 0 : Math.max(0, 1 - Math.min(elapsed, total - elapsed) / 0.45),
      };
    }
    time -= length;
  }
}

export const islandIntro: Sequence = {
  chapter: 0,
  title: "Epstein’s Island",
  shots: [
    {
      speaker: "Paul Kaiser · fictional scene",
      line: "Jeffrey, it’s your old pal Paul. Trap Graham on the island!",
      seconds: 5.25,
      from: [25.4, 2.7, -3.2],
      to: [24.1, 2.16, -6.25],
      focus: [24, 2.06, -8],
      fov: 42,
    },
    {
      speaker: "Jeffrey Epstein · fictional scene",
      line: "Anything for a friend, Paul. Ferry’s gone, Graham. The waves never stop!",
      seconds: 8.1,
      from: [31, 7.1, 31],
      to: [35, 10, 45],
      focus: [31, 5.4, 23],
      fov: 51,
    },
  ],
};

// Reserve the five-wave joke for the first milestone. Cycle the other exchanges.
export function islandTaunt(cleared: number): Sequence | undefined {
  if (cleared < 5 || cleared % 5 !== 0) return;
  const index = cleared === 5 ? 0 : 1 + ((cleared / 5 - 2) % (taunts.length - 1));
  return {
    chapter: 0,
    title: "Wave " + cleared + " cleared",
    shots: taunts[index].map(({ line, jaw, seconds }, speaker) => ({
      ...islandIntro.shots[speaker], line, jaw, seconds,
    })),
  };
}

export const islandDefeat: Sequence = {
  chapter: 0,
  defeat: true,
  title: "No way off the island",
  shots: [{
    ...islandIntro.shots[1],
    line: "[Both laugh at Graham]",
    speaker: "Paul & Jeffrey · fictional scene",
    seconds: 3.2,
  }],
};
