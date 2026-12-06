import { matchCueSequences } from "./matching.js";

/**
 * Theil-Sen linear fit: robust against a minority of bad cue matches.
 * Maps candidate milliseconds to reference milliseconds.
 */
function robustLine(pairs) {
  const slopes = [];
  for (let i = 0; i < pairs.length; i++) {
    for (let j = i + 1; j < pairs.length; j++) {
      const dx = pairs[j].candidateTime - pairs[i].candidateTime;
      if (Math.abs(dx) < 1000) continue;
      slopes.push((pairs[j].referenceTime - pairs[i].referenceTime) / dx);
    }
  }
  if (!slopes.length) return null;
  slopes.sort((a, b) => a - b);
  const slope = slopes[Math.floor(slopes.length / 2)];
  const intercepts = pairs.map((p) => p.referenceTime - slope * p.candidateTime).sort((a, b) => a - b);
  const intercept = intercepts[Math.floor(intercepts.length / 2)];
  return { slope, intercept };
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

export function estimateAlignment(reference, candidate, options = {}) {
  const minAnchors = options.minAnchors ?? 5;
  const maxResidualMs = options.maxResidualMs ?? 2500;
  const matches = matchCueSequences(reference, candidate, options);
  if (matches.length < minAnchors) {
    return { ok: false, reason: "not-enough-matches", matches, anchors: matches.length };
  }

  const line = robustLine(matches);
  if (!line || !Number.isFinite(line.slope) || line.slope < 0.97 || line.slope > 1.03) {
    return { ok: false, reason: "implausible-drift", matches, anchors: matches.length };
  }

  const residuals = matches.map((p) => Math.abs(p.referenceTime - (line.slope * p.candidateTime + line.intercept)));
  const inliers = matches.filter((p, i) => residuals[i] <= maxResidualMs);
  if (inliers.length < minAnchors) {
    return { ok: false, reason: "low-confidence", matches, anchors: inliers.length };
  }

  const finalLine = robustLine(inliers);
  const finalResiduals = inliers.map((p) => Math.abs(p.referenceTime - (finalLine.slope * p.candidateTime + finalLine.intercept)));
  const medianResidualMs = median(finalResiduals);
  const meanSimilarity = inliers.reduce((sum, p) => sum + p.similarity, 0) / inliers.length;
  const coverage = inliers.length / Math.max(reference.length, candidate.length, 1);
  const confidence = Math.min(1, (meanSimilarity * 0.65) + (Math.min(coverage * 5, 1) * 0.2) + (Math.max(0, 1 - medianResidualMs / maxResidualMs) * 0.15));

  if (confidence < (options.minConfidence ?? 0.55)) {
    return { ok: false, reason: "low-confidence", matches, anchors: inliers.length, confidence };
  }

  return {
    ok: true,
    slope: finalLine.slope,
    intercept: finalLine.intercept,
    offsetMs: finalLine.intercept,
    driftPercent: (finalLine.slope - 1) * 100,
    anchors: inliers.length,
    confidence,
    medianResidualMs,
    matches: inliers
  };
}

/** Correct cue times using the estimated candidate-to-reference timeline map. */
export function applyAlignment(cues, alignment) {
  if (!alignment?.ok) throw new Error("Cannot apply an untrusted alignment");
  return cues.map((cue) => ({
    ...cue,
    start: Math.max(0, Math.round(alignment.slope * cue.start + alignment.intercept)),
    end: Math.max(0, Math.round(alignment.slope * cue.end + alignment.intercept))
  }));
}
