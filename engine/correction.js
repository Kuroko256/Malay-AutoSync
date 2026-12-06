import { parseSrt, stringifySrt } from "./srt.js";

/**
 * Apply a constant offset to all cues.
 * Positive offset moves subtitles later; negative offset moves them earlier.
 * This is intentionally a low-level primitive, not an automatic alignment decision.
 */
export function applyOffset(cues, offsetMs) {
  if (!Number.isFinite(offsetMs)) throw new Error("offsetMs must be finite");
  return cues.map((cue) => ({
    ...cue,
    start: Math.max(0, cue.start + offsetMs),
    end: Math.max(0, cue.end + offsetMs)
  }));
}

export function correctSrtOffset(srtText, offsetMs) {
  return stringifySrt(applyOffset(parseSrt(srtText), offsetMs));
}
