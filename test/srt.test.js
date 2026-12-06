import test from "node:test";
import assert from "node:assert/strict";
import { formatTimestamp, parseSrt, parseTimestamp, stringifySrt } from "../engine/srt.js";

test("parses and formats SRT timestamps", () => {
  assert.equal(parseTimestamp("01:02:03,045"), 3723045);
  assert.equal(formatTimestamp(3723045), "01:02:03,045");
});

test("parses multiline SRT cues and renumbers on output", () => {
  const source = "7\\n00:00:01,000 --> 00:00:02,500\\nHello\\nworld\\n\\n9\\n00:00:03,000 --> 00:00:04,000\\nHai";
  const cues = parseSrt(source);
  assert.equal(cues.length, 2);
  assert.equal(cues[0].text, "Hello\\nworld");
  assert.match(stringifySrt(cues), /^1\\n00:00:01,000/);
});

test("rejects invalid timestamp ranges", () => {
  assert.throws(() => parseTimestamp("00:99:00,000"));
});

test("empty subtitle returns no cues", () => {
  assert.deepEqual(parseSrt(""), []);
});
