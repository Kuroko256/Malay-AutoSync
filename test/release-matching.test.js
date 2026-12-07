import test from "node:test";
import assert from "node:assert/strict";
import { rankEnglishReleases, scoreReleaseMatch } from "../engine/release-matching.js";

test("prefers an English subtitle with the same release format as Malay", () => {
  const malay = { subtitleFileName: "Joker (2019) BluRay Malay.srt" };
  const english = [
    { subtitleFileName: "Joker.2019.HC.HDRip.XviD-EVO.srt" },
    { subtitleFileName: "Joker.2019.1080p.BluRay.x264-GROUP.srt" },
    { subtitleFileName: "Joker.2019.HDTS-CAM.srt" }
  ];
  const ranked = rankEnglishReleases(malay, english);
  assert.equal(ranked[0], english[1]);
  assert.ok(scoreReleaseMatch(malay, english[1]) > scoreReleaseMatch(malay, english[0]));
});

test("uses title overlap when release format metadata is unavailable", () => {
  const malay = { subtitleFileName: "The.Matrix.1999.WEB-DL.Malay.srt" };
  const english = [
    { subtitleFileName: "Other.Movie.2020.WEB-DL.English.srt" },
    { subtitleFileName: "The.Matrix.1999.1080p.WEB-DL.English.srt" }
  ];
  assert.equal(rankEnglishReleases(malay, english)[0], english[1]);
});

test("does not invent a format match when formats are unknown", () => {
  const malay = { subtitleFileName: "A.Movie.2020.Malay.srt" };
  const english = { subtitleFileName: "A.Movie.2020.English.srt" };
  assert.ok(scoreReleaseMatch(malay, english) > 0);
});
