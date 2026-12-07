const TIME_RE = /^(\d{2}):(\d{2}):(\d{2})[,.](\d{3})$/;

export function parseTimestamp(value) {
  const match = TIME_RE.exec(value.trim());
  if (!match) throw new Error(`Invalid SRT timestamp: ${value}`);
  const [, hh, mm, ss, ms] = match.map(Number);
  if (mm > 59 || ss > 59) throw new Error(`Out-of-range SRT timestamp: ${value}`);
  return (((hh * 60 + mm) * 60 + ss) * 1000) + ms;
}

export function formatTimestamp(milliseconds) {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) throw new Error("Timestamp must be non-negative");
  const total = Math.round(milliseconds);
  const hours = Math.floor(total / 3600000);
  const minutes = Math.floor((total % 3600000) / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, "0")).join(":")
    + "," + String(millis).padStart(3, "0");
}

export function parseSrt(input) {
  const normalized = String(input).replace(/^\uFEFF/, "").replace(/\r/g, "").trim();
  if (!normalized) return [];
  const blocks = normalized.split(/\n\s*\n/);
  const cues = [];
  for (const block of blocks) {
    if (/^\s*(?:WEBVTT|NOTE)(?:\s|$)/i.test(block)) continue;
    const lines = block.split("\n");
    if (/^\s*header\s*$/i.test(lines[0])) continue;
    const timingIndex = lines.findIndex((line) => line.includes("-->"));
    if (timingIndex < 0) continue;
    const timing = lines[timingIndex].match(/^\s*(\d{2}:\d{2}:\d{2}[,.]\d{3})\s+-->\s+(\d{2}:\d{2}:\d{2}[,.]\d{3})(?:\s+.*)?$/);
    if (!timing) throw new Error(`Invalid cue timing line: ${lines[timingIndex]}`);
    const start = parseTimestamp(timing[1]);
    const end = parseTimestamp(timing[2]);
    if (end < start) throw new Error("Cue end precedes cue start");
    const text = lines.slice(timingIndex + 1).join("\n").trim();
    if (text) cues.push({ index: cues.length + 1, start, end, text });
  }
  return cues;
}

export function stringifySrt(cues) {
  return cues.map((cue, i) => {
    const start = Math.max(0, Math.round(cue.start));
    const end = Math.max(start, Math.round(cue.end));
    return `${i + 1}\n${formatTimestamp(start)} --> ${formatTimestamp(end)}\n${cue.text}`;
  }).join("\n\n") + (cues.length ? "\n" : "");
}
