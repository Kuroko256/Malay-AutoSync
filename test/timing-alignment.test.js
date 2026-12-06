import test from "node:test";
import assert from "node:assert/strict";
import { estimateTimingAlignment, applyTimingAlignment } from "../engine/timing-alignment.js";

function makeCues() {
  const starts = [5000, 9000, 15000, 21000, 27000, 35000, 42000, 49000, 57000, 65000, 74000, 83000, 91000, 100000, 110000, 121000, 133000, 146000, 160000, 175000, 191000, 208000, 226000, 245000, 265000, 286000, 308000, 331000, 355000, 380000];
  return starts.map((start, index) => ({
    start,
    end: start + [900, 1600, 2200, 1200][index % 4],
    text: index % 2 ? "Teks bahasa Melayu" : "English dialogue"
  }));
}

test("estimates offset and drift from cue timing patterns, without text matching", () => {
  const reference = makeCues();
  const expected = { slope: 1.004, offset: 7000 };
  const candidate = reference.map((cue) => ({
    ...cue,
    start: Math.round((cue.start - expected.offset) / expected.slope),
    end: Math.round((cue.end - expected.offset) / expected.slope),
    text: "Ini dialog lain yang tidak sepadan"
  }));
  const result = estimateTimingAlignment(reference, candidate, {
    maxOffsetMs: 15000,
    offsetStepMs: 250,
    minCorrelation: 0.5,
    minScoreMargin: 0
  });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.ok(Math.abs(result.offsetMs - expected.offset) <= 1500);
  assert.ok(Math.abs(result.slope - expected.slope) <= 0.006);
  const corrected = applyTimingAlignment(candidate, result);
  assert.ok(Math.abs(corrected[10].start - reference[10].start) <= 1500);
});

test("refuses to align when subtitle activity patterns do not correlate", () => {
  const reference = makeCues();
  const candidate = makeCues().map((cue, index) => ({
    ...cue,
    start: index * 11000 + 1000,
    end: index * 11000 + 2500
  }));
  const result = estimateTimingAlignment(reference, candidate, {
    maxOffsetMs: 10000,
    offsetStepMs: 1000,
    minCorrelation: 0.9
  });
  assert.equal(result.ok, false);
});
