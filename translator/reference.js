import { parseSrt, stringifySrt } from "../engine/srt.js";

/**
 * Translate only cue text. All cue start/end timestamps and cue ordering
 * are copied from the English reference without modification.
 */
export async function translateReferenceSrt(englishSrt, translator, options = {}) {
  const cues = parseSrt(englishSrt);
  if (!cues.length) throw new Error("English reference contains no subtitle cues");

  const translatedTexts = await translator.translateTexts(
    cues.map((cue) => cue.text),
    { source: options.source || "en", target: options.target || "ms" }
  );

  if (translatedTexts.length !== cues.length) {
    throw new Error("Translation count does not match the reference cue count");
  }

  const translatedCues = cues.map((cue, index) => ({
    ...cue,
    text: translatedTexts[index]
  }));

  return {
    srt: stringifySrt(translatedCues),
    cueCount: cues.length,
    source: options.source || "en",
    target: options.target || "ms"
  };
}
