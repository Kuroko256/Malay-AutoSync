function buildProfile(cues, binMs, transform = (time) => time) {
  const events = [];
  for (const cue of cues) {
    const start = transform(cue.start);
    const end = transform(cue.end);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) continue;
    events.push([start, end]);
  }
  return events;
}

function profileAt(events, origin, bins, binMs) {
  const values = new Float64Array(bins);
  for (const [start, end] of events) {
    const first = Math.max(0, Math.floor((start - origin) / binMs));
    const last = Math.min(bins - 1, Math.ceil((end - origin) / binMs) - 1);
    for (let i = first; i <= last; i++) {
      const binStart = origin + i * binMs;
      const overlap = Math.max(0, Math.min(end, binStart + binMs) - Math.max(start, binStart));
      if (overlap > 0) values[i] += overlap / binMs;
    }
  }
  return values;
}

function correlation(a, b) {
  let sumA = 0;
  let sumB = 0;
  for (let i = 0; i < a.length; i++) {
    sumA += a[i];
    sumB += b[i];
  }
  const meanA = sumA / a.length;
  const meanB = sumB / b.length;
  let numerator = 0;
  let squareA = 0;
  let squareB = 0;
  for (let i = 0; i < a.length; i++) {
    const da = a[i] - meanA;
    const db = b[i] - meanB;
    numerator += da * db;
    squareA += da * da;
    squareB += db * db;
  }
  const denominator = Math.sqrt(squareA * squareB);
  return denominator ? numerator / denominator : 0;
}

/**
 * Cross-language alignment without translating or comparing dialogue text.
 * Compares subtitle activity patterns (cue occupancy over time), searching
 * for the offset and small linear drift that best align the two timelines.
 *
 * This is deliberately conservative: repeated scene patterns can be ambiguous,
 * so callers should keep the original subtitle if confidence is insufficient.
 */
export function estimateTimingAlignment(reference, candidate, options = {}) {
  const binMs = options.binMs ?? 1000;
  const maxOffsetMs = options.maxOffsetMs ?? 120000;
  const offsetStepMs = options.offsetStepMs ?? 1000;
  const minSlope = options.minSlope ?? 0.99;
  const maxSlope = options.maxSlope ?? 1.01;
  const slopeStep = options.slopeStep ?? 0.002;
  const minCorrelation = options.minCorrelation ?? 0.55;
  const minActiveBins = options.minActiveBins ?? 20;

  if (!reference?.length || !candidate?.length) {
    return { ok: false, reason: "empty-subtitles" };
  }

  const refEvents = buildProfile(reference, binMs);
  const duration = Math.max(...refEvents.map((event) => event[1]));
  if (!Number.isFinite(duration) || duration < binMs * minActiveBins) {
    return { ok: false, reason: "reference-too-short" };
  }

  const bins = Math.ceil(duration / binMs);
  const refProfile = profileAt(refEvents, 0, bins, binMs);
  const activeReferenceBins = refProfile.filter((value) => value > 0).length;
  if (activeReferenceBins < minActiveBins) {
    return { ok: false, reason: "insufficient-reference-activity" };
  }

  const candidates = [];
  for (let slope = minSlope; slope <= maxSlope + 1e-9; slope += slopeStep) {
    for (let offset = -maxOffsetMs; offset <= maxOffsetMs; offset += offsetStepMs) {
      const transformed = buildProfile(candidate, binMs, (time) => time * slope + offset);
      const candidateProfile = profileAt(transformed, 0, bins, binMs);
      const activeCandidateBins = candidateProfile.filter((value) => value > 0).length;
      if (activeCandidateBins < minActiveBins) continue;
      const score = correlation(refProfile, candidateProfile);
      const result = { score, slope, offsetMs: offset, activeCandidateBins };
      candidates.push(result);
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0] ?? null;
  const second = best && candidates.find((item) =>
    Math.abs(item.offsetMs - best.offsetMs) >= (options.ambiguityOffsetMs ?? 5000) ||
    Math.abs(item.slope - best.slope) >= (options.ambiguitySlope ?? 0.004)
  );

  if (!best || best.score < minCorrelation) {
    return {
      ok: false,
      reason: "low-timing-correlation",
      confidence: best?.score ?? 0,
      bestCandidate: best
    };
  }

  const margin = best.score - (second?.score ?? 0);
  if (margin < (options.minScoreMargin ?? 0.005)) {
    return {
      ok: false,
      reason: "ambiguous-timing-pattern",
      confidence: best.score,
      scoreMargin: margin,
      bestCandidate: best
    };
  }

  return {
    ok: true,
    slope: best.slope,
    offsetMs: best.offsetMs,
    driftPercent: (best.slope - 1) * 100,
    confidence: best.score,
    scoreMargin: margin,
    referenceActiveBins: activeReferenceBins,
    candidateActiveBins: best.activeCandidateBins
  };
}

export function applyTimingAlignment(cues, alignment) {
  if (!alignment?.ok) throw new Error("Cannot apply an untrusted timing alignment");
  return cues.map((cue) => ({
    ...cue,
    start: Math.max(0, Math.round(cue.start * alignment.slope + alignment.offsetMs)),
    end: Math.max(0, Math.round(cue.end * alignment.slope + alignment.offsetMs))
  }));
}
