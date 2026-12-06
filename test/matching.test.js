import test from "node:test";
import assert from "node:assert/strict";
import { textSimilarity, matchCueSequences } from "../engine/matching.js";

test("normalizes punctuation and case before comparing text", () => {
  assert.ok(textSimilarity("Apa khabar?", "apa khabar") > 0.9);
});

test("matches translated cue sequences in order", () => {
  const reference = [
    { start: 1000, text: "Selamat pagi semua" },
    { start: 3000, text: "Kita perlu pergi sekarang" },
    { start: 5000, text: "Jangan tinggalkan saya" }
  ];
  const candidate = [
    { start: 800, text: "Selamat pagi semua!" },
    { start: 2800, text: "Kita perlu pergi sekarang." },
    { start: 4800, text: "Jangan tinggalkan saya!" }
  ];
  const matches = matchCueSequences(reference, candidate);
  assert.equal(matches.length, 3);
  assert.deepEqual(matches.map((p) => p.candidateIndex), [0, 1, 2]);
});
