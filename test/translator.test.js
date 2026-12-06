import test from "node:test";
import assert from "node:assert/strict";
import { translateReferenceSrt } from "../translator/reference.js";
import { parseSrt } from "../engine/srt.js";
import { TranslationClient } from "../translator/client.js";

test("translates cue text but preserves exact timestamps and order", async () => {
  const input = "1\n00:00:01,120 --> 00:00:02,340\nGood morning\n\n2\n00:00:05,000 --> 00:00:06,500\nWhere are you?";
  const translator = {
    async translateTexts(texts) {
      assert.deepEqual(texts, ["Good morning", "Where are you?"]);
      return ["Selamat pagi", "Awak di mana?"];
    }
  };
  const result = await translateReferenceSrt(input, translator);
  const original = parseSrt(input);
  const output = parseSrt(result.srt);
  assert.equal(output.length, 2);
  assert.deepEqual(output.map(({start,end}) => ({start,end})), original.map(({start,end}) => ({start,end})));
  assert.deepEqual(output.map((cue) => cue.text), ["Selamat pagi", "Awak di mana?"]);
});

test("translator client validates response cardinality", async () => {
  const client = new TranslationClient({
    baseUrl: "http://translator.test",
    pauseMs: 0,
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({ translations: ["satu"] })
    })
  });
  await assert.rejects(() => client.translateTexts(["one", "two"]), /one translation per input text/);
});
