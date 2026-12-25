export function shouldResumeAudio(state: string) {
  return state === "suspended" || state === "interrupted";
}
