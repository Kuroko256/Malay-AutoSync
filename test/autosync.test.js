import test from "node:test";
import assert from "node:assert/strict";
import { createAutosyncService } from "../src/autosync.js";
import { parseSrt } from "../engine/srt.js";
function makeSrt(offsetMs = 0, text = "Dialogue") {
  const starts = [5000,9000,15000,21000,27000,35000,42000,49000,57000,65000,74000,83000,91000,100000,110000,121000,133000,146000,160000,175000,191000,208000,226000,245000,265000,286000,308000,331000,355000,380000];
  const stamp = (ms) => {
    const h=Math.floor(ms/3600000), m=Math.floor(ms%3600000/60000), s=Math.floor(ms%60000/1000), x=ms%1000;
    return [h,m,s].map(v=>String(v).padStart(2,"0")).join(":")+","+String(x).padStart(3,"0");
  };
  return starts.map((start,i)=>`${i+1}\n${stamp(start+offsetMs)} --> ${stamp(start+offsetMs+[900,1600,2200,1200][i%4])}\n${text} ${i}`).join("\n\n")+"\n";
}
test("generates a hosted Malay SRT and applies timing correction when confidence is adequate", async () => {
  const files = new Map([["https://dl.opensubtitles.com/en.srt",makeSrt()],["https://dl.opensubtitles.com/ms.srt",makeSrt(7000,"Dialog Melayu")]]);
  const provider = {
    async findSubtitles(){ return [{id:"en",lang:"eng",url:"https://dl.opensubtitles.com/en.srt"},{id:"ms",lang:"may",url:"https://dl.opensubtitles.com/ms.srt"}]; },
    async downloadSubtitle(url){ return files.get(url); }
  };
  const service=createAutosyncService({provider,publicUrl:"https://autosync.example.com",alignmentOptions:{maxOffsetMs:15000,offsetStepMs:250,minCorrelation:0.5,minScoreMargin:0}});
  const result=await service.findSubtitles({type:"movie",id:"tt0133093"});
  assert.equal(result.length,1);
  assert.equal(result[0].lang,"may");
  assert.match(result[0].url,/^https:\/\/autosync\.example\.com\/generated\//);
  const generated=service.getGenerated(result[0].id);
  assert.ok(generated);
  assert.equal(parseSrt(generated.srt).length,30);
  assert.match(result[0].label,/Malay AutoSync/);
});
test("deduplicates concurrent lookups and expires generated files", async () => {
  let calls=0;
  const srt=makeSrt();
  const provider={async findSubtitles(){calls++;return [{id:"en",lang:"eng",url:"https://dl.opensubtitles.com/en.srt"},{id:"ms",lang:"may",url:"https://dl.opensubtitles.com/ms.srt"}];},async downloadSubtitle(){return srt;}};
  const service=createAutosyncService({provider,publicUrl:"https://autosync.example.com",cacheTtlMs:0});
  const [a,b]=await Promise.all([service.findSubtitles({type:"movie",id:"tt0133093"}),service.findSubtitles({type:"movie",id:"tt0133093"})]);
  assert.deepEqual(a,b);
  assert.equal(calls,1);
  assert.equal(service.getGenerated(a[0].id),null);
});

test("skips a broken Malay candidate and still returns the next valid candidate", async () => {
  const srt = makeSrt();
  const provider = {
    async findSubtitles() {
      return [
        { id: "en", lang: "eng", url: "https://dl.opensubtitles.com/en.srt" },
        { id: "ms-broken", lang: "may", url: "https://dl.opensubtitles.com/broken.srt" },
        { id: "ms-valid", lang: "may", url: "https://dl.opensubtitles.com/valid.srt" }
      ];
    },
    async downloadSubtitle(url) {
      if (url.endsWith("broken.srt")) throw new Error("provider download failed");
      return srt;
    }
  };
  const service = createAutosyncService({ provider, publicUrl: "https://autosync.example.com" });
  const result = await service.findSubtitles({ type: "movie", id: "tt0133093" });
  assert.equal(result.length, 1);
  assert.match(result[0].url, /generated/);
});

test("returns original Malay timing when no English reference is available", async () => {
  const srt = makeSrt(7000, "Dialog komuniti");
  const provider = {
    async findSubtitles() {
      return [{ id: "community-ms", lang: "may", url: "https://stremio-community-subtitles.top/shared/download/community.vtt", source: "stremio-community-subtitles" }];
    },
    async downloadSubtitle() { return srt; }
  };
  const service = createAutosyncService({ provider, publicUrl: "https://autosync.example.com" });
  const result = await service.findSubtitles({ type: "movie", id: "tt7035004" });
  assert.equal(result.length, 1);
  assert.match(result[0].label, /original timing/);
  assert.equal(parseSrt(service.getGenerated(result[0].id).srt).length, 30);
});
