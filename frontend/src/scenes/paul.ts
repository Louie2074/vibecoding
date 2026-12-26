// Seconds into paul.mp3, jaw opening and lip width. Close on the P in Paul and trap.
const keys = [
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
  keys.push([t, 1 - i * 0.058, 1], [t + 0.14, 0.15, 1]);
}
keys.push([8, 0.16, 1]);

export function expression(time: number) {
  const i = keys.findIndex((k) => k[0] >= time);
  if (i <= 0) return { jaw: 0, width: 1 };
  const [a, j, w] = keys[i - 1],
    [b, k, v] = keys[i];
  const f = (time - a) / (b - a);
  return { jaw: j + (k - j) * f, width: w + (v - w) * f };
}

export function paulPortrait(root: HTMLElement) {
  const layer = document.createElement("div");
  layer.className = "paul-shot";
  layer.innerHTML = `<svg viewBox="0 0 480 400" aria-hidden="true" stroke="#291528" stroke-width="4" stroke-linejoin="round">
 <defs>
 <linearGradient id="skin"><stop stop-color="#ffca79"/><stop offset=".55" stop-color="#ee8753"/><stop offset="1" stop-color="#923849"/></linearGradient>
 <pattern id="flowers" width="58" height="55" patternUnits="userSpaceOnUse"><rect width="58" height="55" fill="#aa2431"/><path fill="#ffb04d" stroke="none" d="M28 28Q-5 7 23 20Q35 -11 34 21Q69 17 38 31Q45 61 28 36Q-2 48 28 28"/></pattern>
 </defs>
 <g id="body-paul">
 <path fill="url(#flowers)" d="M25 427L55 312Q67 279 183 261L294 261Q415 275 429 316L465 427Z"/>
 <path fill="#bc5140" d="M189 213L176 276L246 365L306 272L285 210Z"/>
 <path fill="#e33a31" d="M184 236L129 259L148 322L185 302L245 365ZM294 236L352 259L333 322L296 302L245 365Z"/>
 <g id="paul-head">
 <path fill="#ef945a" d="M165 160Q110 120 144 193L178 206M311 157Q365 126 334 191L303 208"/>
 <path id="jaw" fill="url(#skin)"/>
 <path fill="#472034" d="M158 172Q111 143 129 104L105 111Q113 68 160 62Q129 60 124 34Q172 55 212 27Q267 -6 295 47Q354 31 350 90L369 76Q363 118 327 158L319 125Q311 74 279 88Q237 121 174 95Z"/>
 <path fill="#a54723" stroke="none" d="M139 86Q220 60 254 32Q252 69 139 86M298 55Q338 46 338 99Q318 60 298 55"/>
 <path fill="#ffb650" stroke="none" d="M147 66Q199 61 239 27Q222 56 147 66"/>
 <g id="eyes">${[1, -1]
   .map(
     (d) => `<g transform="translate(240 0) scale(${d} 1)">
 <path fill="#ffefce" d="M-68 148Q-46 143 -14 166Q-57 185 -68 148Z"/>
 <circle cx="-40" cy="161" r="9" fill="#4a3631"/><circle cx="-37" cy="158" r="3" stroke="none" fill="white"/>
 <path fill="#42202a" d="M-73 137Q-59 113 -12 151L-7 160Q-54 133 -73 137Z"/>
 </g>`,
   )
   .join("")}</g>
 <path fill="#c05841" d="M239 155L223 188L241 195L254 188" stroke-width="3"/>
 <path d="M193 185L174 209M289 185L306 209" stroke="#ac4837" fill="none"/>
 <g id="grin"><path id="lips" fill="#400f21"/><path id="teeth" fill="#fff7d4" stroke-width="2"/><path id="tongue" fill="#e25965" stroke="none"/></g>
 </g></g></svg>`;
  root.prepend(layer);
  const part = (id: string) => layer.querySelector("#" + id)!;
  const head = part("paul-head"),
    body = part("body-paul"),
    eyes = part("eyes"),
    jaw = part("jaw"),
    grin = part("grin"),
    lips = part("lips"),
    teeth = part("teeth"),
    tongue = part("tongue");
  return {
    remove: () => layer.remove(),
    update(t: number) {
      const { jaw: j, width: w } = expression(t);
      const laugh = t > 5.25 ? j : 0;
      const blink = Math.min(
        1,
        ...[0.94, 2.84, 5.2, 7.1].map((at) => Math.abs(t - at) * 12),
      );
      body.setAttribute(
        "transform",
        `translate(0 ${Math.sin(t * 3) * 3 - 7 * laugh})`,
      );
      head.setAttribute(
        "transform",
        `rotate(${5 * Math.sin(t * 2) - 6 * laugh} 240 226) translate(0 ${4 * j - 11 * laugh})`,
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
        `translate(240 0) scale(${w} 1) translate(-240 0)`,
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
    },
  };
}
