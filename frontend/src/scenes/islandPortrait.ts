// Seconds into paul.mp3, jaw opening and lip width. Close on the P in Paul and trap.
const paulKeys = [
  [0, 0, 1],
  [0.15, 0.1, 0.7],
  [0.26, 0.73, 0.9],
  [0.39, 0.05, 0.8],
  [0.55, 0.35, 1],
  [0.81, 0.21, 1],
  [1, 0, 0.8],
  [1.11, 0.4, 0.85],
  [1.2, 0.12, 0.75],
  [1.29, 0.51, 0.7],
  [1.4, 0.56, 0.47],
  [1.56, 0, 0.65],
  [1.68, 0.76, 0.95],
  [1.9, 0, 0.7],
  [2, 0.02, 0.65],
  [2.12, 0.72, 0.54],
  [2.32, 0.5, 0.63],
  [2.59, 0.1, 1],
  [3, 0.04, 0.98],
  [3.14, 0.32, 0.8],
  [3.25, 0.93, 1],
  [3.37, 0, 0.8],
  [3.5, 0.16, 0.65],
  [3.66, 0.82, 0.98],
  [3.88, 0.44, 0.8],
  [4, 0, 0.75],
  [4.14, 0.64, 0.56],
  [4.23, 0.25, 0.77],
  [4.44, 1, 1],
  [4.63, 0.47, 0.83],
  [4.87, 0.14, 1],
  [5.23, 0.16, 1],
];
for (let i = 0; i < 11; i++) {
  const t = 5.4 + i * 0.25;
  paulKeys.push([t, 1 - i * 0.058, 1], [t + 0.14, 0.15, 1]);
}
paulKeys.push([8, 0.16, 1]);

// host.mp3 uses a much slower final chuckle than Paul's clip.
const hostKeys = [
  [0, 0, 1],
  [0.15, 0, 0.9],
  [0.23, 0.61, 0.96],
  [0.39, 0.25, 1],
  [0.47, 0.07, 0.9],
  [0.56, 0.34, 1],
  [0.66, 0.05, 0.8],
  [0.81, 0.45, 0.57],
  [0.94, 0.04, 0.83],
  [1.1, 0.58, 1],
  [1.25, 0, 0.69],
  [1.44, 0.71, 0.56],
  [1.61, 0.35, 0.59],
  [1.74, 0, 1],
  [1.96, 0, 0.8],
  [2.06, 0.52, 0.95],
  [2.24, 0.08, 1],
  [2.43, 0.85, 0.59],
  [2.65, 0.09, 0.75],
  [2.85, 0.65, 0.98],
  [3.06, 0, 0.8],
  [3.24, 0, 0.83],
  [3.36, 0.42, 0.7],
  [3.46, 0.23, 0.44],
  [3.56, 0.72, 0.95],
  [3.78, 0.39, 1],
  [3.89, 0.07, 0.94],
  [4.04, 0.62, 0.98],
  [4.18, 0.36, 0.74],
  [4.29, 0.06, 0.95],
  [4.44, 0.12, 0.86],
  [4.59, 1, 0.74],
  [4.77, 0.88, 0.72],
  [4.86, 0, 0.76],
];
for (const [beat, peak] of [
  [4.98, 0.72],
  [5.24, 1],
  [5.48, 0.94],
  [5.69, 0.89],
  [5.91, 0.81],
  [6.14, 0.77],
  [6.39, 0.7],
  [6.69, 0.63],
]) {
  hostKeys.push([beat, peak, 1], [beat + 0.115, 0.13, 1]);
}
hostKeys.push([7.06, 0.56, 1], [7.28, 0.46, 1], [7.56, 0.12, 1], [8, 0.1, 1]);

export function expression(time: number, host = false) {
  const keys = host ? hostKeys : paulKeys;
  const i = keys.findIndex((k) => k[0] >= time);
  if (i <= 0) return { jaw: 0, width: 1 };
  const [a, j, w] = keys[i - 1],
    [b, k, v] = keys[i];
  const f = (time - a) / (b - a);
  return { jaw: j + (k - j) * f, width: w + (v - w) * f };
}

// The duet places Paul's original 5.25s laugh pickup at 4.83s in the reply.
export function performanceAt(time: number, reply: boolean, host: boolean, jaw?: string) {
  if (jaw && reply === host) {
    const frame = Math.max(0, time * 20);
    const i = Math.floor(frame);
    const a = Number(jaw[i] ?? 0);
    const b = Number(jaw[i + 1] ?? 0);
    const open = (a + (b-a) * (frame-i)) / 10;
    return { jaw: open, width: 0.7 + open * 0.3, listening: false, reaction: 0, laugh: 0 };
  }
  const together = reply && time >= 4.88;
  const listening = !together && reply !== host;
  const t = together && !host ? time + 0.42 : time;
  const reaction = listening
    ? Math.max(0, 1 - Math.abs(time - (jaw ? 1.55 : host ? 3.65 : 2.52)) / 0.65)
    : 0;
  const mouth = listening
    ? { jaw: 0.06 + reaction * 0.16, width: 0.86 + reaction * 0.14 }
    : expression(t, host);
  return { ...mouth, listening, reaction, laugh: together ? mouth.jaw : 0 };
}

export function islandPortrait(root: HTMLElement, reduced: boolean) {
  const stage = document.createElement("div");
  stage.className = "island-portrait";
  root.prepend(stage);
  const paul = actor(stage, false, reduced);
  const jeffrey = actor(stage, true, reduced);
  return {
    remove: () => stage.remove(),
    update(time: number, reply: boolean, track?: string) {
      paul(time, reply, track);
      jeffrey(time, reply, track);
    },
  };
}

function actor(root: HTMLElement, host: boolean, reduced: boolean) {
  const layer = document.createElement("div");
  layer.className = host ? "island-host" : "island-paul";
  layer.innerHTML = `<svg viewBox="0 0 480 400" aria-hidden="true" stroke="#291528" stroke-width="4" stroke-linejoin="round">
 <defs>
 <linearGradient id="skin"><stop stop-color="#ffca79"/><stop offset=".55" stop-color="#ee8753"/><stop offset="1" stop-color="#923849"/></linearGradient>
 <pattern id="flowers" width="58" height="55" patternUnits="userSpaceOnUse"><rect width="58" height="55" fill="#aa2431"/><path fill="#ffb04d" stroke="none" d="M28 28Q-5 7 23 20Q35 -11 34 21Q69 17 38 31Q45 61 28 36Q-2 48 28 28"/></pattern>
 </defs>
 <g id="torso">
 ${
   host
     ? `<path fill="#17253c" d="M21 427L47 324Q58 279 155 264L141 222Q233 208 330 222L322 262Q428 283 436 330L464 427Z"/>
 <path fill="#b85840" d="M180 211L186 272L240 338L300 267L301 216Z"/>
 <path fill="#314563" d="M142 225L180 218L190 267L240 338L153 265ZM330 222L301 213L293 267L240 338L322 262Z"/>
 <path stroke="#d2ae78" d="M240 338V413M235 342V359H245V342Z"/>
 <path stroke="#eb4d36" fill="none" d="M353 359L335 331L353 307L371 331ZM353 311V346L345 338"/>`
     : ` <path fill="url(#flowers)" d="M25 427L55 312Q67 279 183 261L294 261Q415 275 429 316L465 427Z"/>
 <path fill="#bc5140" d="M189 213L176 276L246 365L306 272L285 210Z"/>
 <path fill="#e33a31" d="M184 236L129 259L148 322L185 302L245 365ZM294 236L352 259L333 322L296 302L245 365Z"/>
`
 }
 <g id="portrait-head">
 <path fill="#ef945a" d="M165 160Q110 120 144 193L178 206M311 157Q365 126 334 191L303 208"/>
 <path id="jaw" fill="url(#skin)"/>
 ${
   host
     ? `<path fill="#8996a4" d="M155 162Q123 94 170 57Q214 21 271 36Q340 50 327 149L315 157L302 95Q288 59 260 74Q235 86 198 79Q165 84 166 152Z"/>
 <path stroke="none" fill="#e3e1da" d="M154 108Q153 53 233 43L201 59Q238 43 271 47Q245 49 220 68L236 55Q170 65 154 108M294 57Q323 73 321 130L311 96L315 102Z"/>
 <path stroke="#b46249" fill="none" stroke-width="2" d="M193 108Q234 99 274 109M208 117Q239 111 263 117M174 170L203 180M301 170L276 181M193 194Q174 206 193 227M282 188Q306 200 292 225"/>`
     : ` <path fill="#472034" d="M158 172Q111 143 129 104L105 111Q113 68 160 62Q129 60 124 34Q172 55 212 27Q267 -6 295 47Q354 31 350 90L369 76Q363 118 327 158L319 125Q311 74 279 88Q237 121 174 95Z"/>
 <path fill="#a54723" stroke="none" d="M139 86Q220 60 254 32Q252 69 139 86M298 55Q338 46 338 99Q318 60 298 55"/>
 <path fill="#ffb650" stroke="none" d="M147 66Q199 61 239 27Q222 56 147 66"/>
`
 }
 <g id="eyes">${[1, -1]
   .map(
     (d) => `<g transform="translate(240 0) scale(${d} 1)">
 <path fill="#ffefce" d="M-68 148Q-46 143 -14 166Q-57 185 -68 148Z"/>
 <g class="pupil"><circle cx="-40" cy="161" r="9" fill="${host ? "#5493ac" : "#4a3631"}"/><circle cx="-37" cy="158" r="3" stroke="none" fill="white"/></g>
 <path fill="#42202a" d="M-73 137Q-59 113 -12 151L-7 160Q-54 133 -73 137Z"/>
 </g>`,
   )
   .join("")}</g>
 <path fill="#c05841" d="M239 155L223 188L241 195L254 188" stroke-width="3"/>
 <path d="M193 185L174 209M289 185L306 209" stroke="#ac4837" fill="none"/>
 <g id="grin"><path id="lips" fill="#400f21"/><path id="teeth" fill="#fff7d4" stroke-width="2"/><path id="tongue" fill="#e25965" stroke="none"/></g>
 </g></g></svg>`;
  // Scope paint servers and face parts to each actor.
  const prefix = host ? "host-" : "paul-";
  layer
    .querySelectorAll("[id]")
    .forEach((node) => (node.id = prefix + node.id));
  layer.querySelectorAll('[fill^="url"]').forEach((node) => {
    node.setAttribute(
      "fill",
      node.getAttribute("fill")!.replace("#", "#" + prefix),
    );
  });
  root.append(layer);
  const pupils = layer.querySelectorAll(".pupil");
  const part = (id: string) => layer.querySelector("#" + prefix + id)!;
  const head = part("portrait-head"),
    body = part("torso"),
    eyes = part("eyes"),
    jaw = part("jaw"),
    grin = part("grin"),
    lips = part("lips"),
    teeth = part("teeth"),
    tongue = part("tongue");
  return (t: number, reply: boolean, track?: string) => {
    const {
      jaw: j,
      width: w,
      laugh,
      listening,
      reaction,
    } = performanceAt(t, reply, host, track);
    const side = host ? -1 : 1;
    pupils.forEach((pupil, index) =>
      pupil.setAttribute(
        "transform",
        `translate(${(index ? -1 : 1) * side * (listening ? 6 : 0)} 0)`,
      ),
    );
    const tilt = reduced
      ? side * 4
      : listening
        ? side * (6 + 6 * reaction)
        : host
          ? -9 + 4 * Math.sin(2.5 * t) + 8 * laugh
          : 5 * Math.sin(t * 2) - 6 * laugh;
    const blink = Math.min(
      1,
      ...(host ? [1.82, 3.14, 4.32, 5.63, 6.9] : [0.94, 2.84, 5.2, 7.1]).map(
        (at) => Math.abs(t - at) * 12,
      ),
    );
    body.setAttribute(
      "transform",
      `translate(0 ${reduced ? 0 : Math.sin(t * 3 + side) * 3 - 7 * laugh})`,
    );
    head.setAttribute(
      "transform",
      `rotate(${tilt} 240 226) translate(0 ${reduced ? 0 : 4 * j - 11 * laugh + reaction * 10})`,
    );
    eyes.setAttribute(
      "transform",
      `translate(0 161) scale(1 ${0.08 + 0.92 * blink - 0.05 * laugh}) translate(0 -161)`,
    );
    jaw.setAttribute(
      "d",
      `M150 111Q147 211 195 ${247 + j * 22}Q239 ${281 + j * 22} 285 ${247 + j * 22}Q332 201 326 95L229 65Z`,
    );
    grin.setAttribute(
      "transform",
      `translate(240 0) scale(${host ? w * 0.84 : w} 1) translate(-240 0)`,
    );
    const top = "M182 199Q240 224 298 199";
    lips.setAttribute("d", top + `Q240 ${226 + 82 * j} 182 199Z`);
    teeth.setAttribute(
      "d",
      top + `Q240 ${224 + Math.min(22, j * 120)} 182 199Z`,
    );
    tongue.setAttribute(
      "d",
      j > 0.38
        ? `M218 ${209 + 39 * j}Q240 ${200 + 29 * j} 262 ${209 + 39 * j}Q240 ${213 + 41 * j} 218 ${209 + 39 * j}`
        : "",
    );
  };
}
