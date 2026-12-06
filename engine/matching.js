function normalizeText(value) {
  return String(value)
    .normalize("NFKC")
    .replace(/<[^>]*>/g, " ")
    .replace(/\{\\[^}]*\}/g, " ")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function tokens(value) {
  return new Set(normalizeText(value).split(" ").filter((word) => word.length > 1));
}

export function textSimilarity(left, right) {
  const a = tokens(left);
  const b = tokens(right);
  if (!a.size || !b.size) return 0;
  let overlap = 0;
  for (const token of a) if (b.has(token)) overlap += 1;
  const dice = (2 * overlap) / (a.size + b.size);
  const shorter = Math.min(a.size, b.size);
  const containment = overlap / shorter;
  return Math.max(dice, containment * 0.82);
}

/**
 * Sequence alignment for subtitle cues. Text should be in the same language
 * (e.g. Malay provider cues compared with an English reference translated to Malay).
 * Returns monotonic cue pairs; low-similarity pairs are discarded.
 */
export function matchCueSequences(reference, candidate, options = {}) {
  const minSimilarity = options.minSimilarity ?? 0.32;
  const gapPenalty = options.gapPenalty ?? 0.34;
  const n = reference.length;
  const m = candidate.length;
  if (!n || !m) return [];

  const scores = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
  const moves = Array.from({ length: n + 1 }, () => new Uint8Array(m + 1));

  for (let i = 1; i <= n; i++) {
    scores[i][0] = -i * gapPenalty;
    moves[i][0] = 1;
  }
  for (let j = 1; j <= m; j++) {
    scores[0][j] = -j * gapPenalty;
    moves[0][j] = 2;
  }

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const similarity = textSimilarity(reference[i - 1].text, candidate[j - 1].text);
      const matchScore = similarity >= minSimilarity ? (similarity * 2.2 - 0.55) : -0.65;
      const diagonal = scores[i - 1][j - 1] + matchScore;
      const skipReference = scores[i - 1][j] - gapPenalty;
      const skipCandidate = scores[i][j - 1] - gapPenalty;
      if (diagonal >= skipReference && diagonal >= skipCandidate) {
        scores[i][j] = diagonal;
        moves[i][j] = 0;
      } else if (skipReference >= skipCandidate) {
        scores[i][j] = skipReference;
        moves[i][j] = 1;
      } else {
        scores[i][j] = skipCandidate;
        moves[i][j] = 2;
      }
    }
  }

  const pairs = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const move = moves[i][j];
    if (i > 0 && j > 0 && move === 0) {
      const similarity = textSimilarity(reference[i - 1].text, candidate[j - 1].text);
      if (similarity >= minSimilarity) {
        pairs.push({
          referenceIndex: i - 1,
          candidateIndex: j - 1,
          referenceTime: reference[i - 1].start,
          candidateTime: candidate[j - 1].start,
          similarity
        });
      }
      i--;
      j--;
    } else if (i > 0 && (j === 0 || move === 1)) {
      i--;
    } else {
      j--;
    }
  }
  return pairs.reverse();
}
