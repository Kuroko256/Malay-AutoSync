import test from "node:test";
import assert from "node:assert/strict";
import { applyOffset, correctSrtOffset } from "../engine/correction.js";
import { parseSrt } from "../engine/srt.js";

test("positive offset moves cues later", () => {
  const cues = [{ start: 1000, end: 2000, text: "Hai" }];
  assert.deepEqual(applyOffset(cues, 500).map(({start,end}) => ({start,end})), [
    { start: 1500, end: 2500 }
  ]);
});

test("negative offset clamps timestamps at zero", () => {
  const cues = [{ start: 200, end: 700, text: "Hai" }];
  assert.deepEqual(applyOffset(cues, -500).map(({start,end}) => ({start,end})), [
    { start: 0, end: 200 }
  ]);
});

test("corrects an SRT document", () => {
  const result = correctSrtOffset("1\\n00:00:02,000 --> 00:00:03,000\\nHai", -1000);
  const cue = parseSrt(result)[0];
  assert.equal(cue.start, 1000);
  assert.equal(cue.end, 2000);
});
