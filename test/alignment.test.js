import test from "node:test";
import assert from "node:assert/strict";
import { estimateAlignment, applyAlignment } from "../engine/alignment.js";

test("estimates a constant offset from matching cues", () => {
  const reference = [];
  const candidate = [];
  for (let i = 0; i < 12; i++) {
    const text = \`ayat melayu unik nombor \${i} sekarang\`;
    reference.push({ start: 10000 + i * 5000, end: 12000 + i * 5000, text });
    candidate.push({ start: 9000 + i * 5000, end: 11000 + i * 5000, text });
  }
  const result = estimateAlignment(reference, candidate);
  assert.equal(result.ok, true);
  assert.ok(Math.abs(result.offsetMs - 1000) < 1);
  const corrected = applyAlignment(candidate, result);
  assert.equal(corrected[0].start, reference[0].start);
});

test("refuses to align when too few cues match", () => {
  const result = estimateAlignment(
    [{ start: 0, text: "Selamat pagi" }],
    [{ start: 500, text: "Tiada padanan langsung" }]
  );
  assert.equal(result.ok, false);
  assert.equal(result.reason, "not-enough-matches");
});
