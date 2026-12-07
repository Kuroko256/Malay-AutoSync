const IGNORE = new Set(["the","a","an","and","of","to","in","on","for","with","subtitle","subtitles","sub","srt","srtx","eng","english","ms","may","msa","malay","multi","proper","repack","limited","extended","unrated","complete","hdr","x264","x265","h264","h265","hevc","aac","ac3","dts","yify","evo","rarbg","web","dl","rip","bluray","brrip","bdrip","hdtv","hdrip","dvdrip","cam","hdts","hdtc","720p","1080p","2160p","4k"]);

function textOf(item) {
  return [
    item?.subtitleFileName,
    item?.movieReleaseName,
    item?.releaseName,
    item?.filename,
    item?.name,
    item?.title
  ].filter(Boolean).join(" ");
}

function tokens(value) {
  return new Set(String(value ?? "")
    .toLowerCase()
    .replace(/\.(srt|ass|ssa|vtt)$/g, " ")
    .replace(/\b(19|20)\d{2}\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim().split(/\s+/)
    .filter((token) => token.length > 1 && !IGNORE.has(token)));
}

function formatOf(item) {
  const value = [textOf(item), item?.releaseFormat]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  // Normalize separators so Blu-ray, Blu Ray, BluRay and BD-Remux
  // are classified consistently.
  const normalized = value.replace(/[._-]+/g, " ");

  if (/\b(blu\s*ray|bd\s*remux|bdrip|brrip)\b/.test(normalized)) return "bluray";
  if (/\b(web(?:\s*(?:dl|rip))?|webrip)\b/.test(normalized)) return "web";
  if (/\b(hd\s*rip|hdrip)\b/.test(normalized)) return "hdrip";
  if (/\b(hdtv)\b/.test(normalized)) return "hdtv";
  if (/\b(hdts|hdtc|telesync|telecine|cam)\b/.test(normalized)) return "cam";
  if (/\b(dvdrip|dvd)\b/.test(normalized)) return "dvd";
  return null;
}

export function scoreReleaseMatch(malay, english) {
  const a = tokens(textOf(malay));
  const b = tokens(textOf(english));
  let overlap = 0;
  for (const token of a) if (b.has(token)) overlap++;
  const union = new Set([...a, ...b]).size;
  const titleScore = union ? overlap / union : 0;
  const malayFormat = formatOf(malay);
  const englishFormat = formatOf(english);
  const formatScore = malayFormat && englishFormat
    ? (malayFormat === englishFormat ? 0.35 : -0.2)
    : 0;
  return Math.max(0, Math.min(1, titleScore + formatScore));
}

export function rankEnglishReleases(malay, englishEntries) {
  return [...englishEntries].sort((a, b) =>
    scoreReleaseMatch(malay, b) - scoreReleaseMatch(malay, a)
  );
}
