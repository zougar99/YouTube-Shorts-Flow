import assert from "node:assert/strict";
import { test } from "node:test";
import {
  alignWords,
  assColor,
  buildAss,
  CAPTION_PRESETS,
  captionAssOptions,
  chunkWords,
  clipWords,
  DEFAULT_CAPTION_SETTINGS,
  fontFamilyFromPath,
  parseJson3Captions,
  parseSilences,
  resolveCaptionSettings,
  splitWords,
  type WordTiming,
} from "../lib/captions";

test("splitWords collapses whitespace and line breaks", () => {
  assert.deepEqual(splitWords("  one\ntwo   three \n"), ["one", "two", "three"]);
  assert.deepEqual(splitWords(""), []);
});

test("parseSilences returns the speech between silences", () => {
  const stderr = [
    "[silencedetect @ 0x1] silence_start: 1",
    "[silencedetect @ 0x1] silence_end: 2.5 | silence_duration: 1.5",
    "[silencedetect @ 0x1] silence_start: 4",
    "[silencedetect @ 0x1] silence_end: 5 | silence_duration: 1",
  ].join("\n");
  assert.deepEqual(parseSilences(stderr, 6), [
    { start: 0, end: 1 },
    { start: 2.5, end: 4 },
    { start: 5, end: 6 },
  ]);
});

test("parseSilences treats a clip without silence as one segment", () => {
  assert.deepEqual(parseSilences("no silence here", 3), [{ start: 0, end: 3 }]);
});

test("parseSilences drops a trailing open silence", () => {
  const stderr = "silence_start: 2\n";
  assert.deepEqual(parseSilences(stderr, 5), [{ start: 0, end: 2 }]);
});

test("alignWords places words inside the speech segments only", () => {
  const segments = [
    { start: 0, end: 1 },
    { start: 2, end: 4 },
  ];
  const words = alignWords(splitWords("one two three four"), segments, 4);
  assert.equal(words.length, 4);
  for (const word of words) {
    assert.ok(
      segments.some((segment) => word.start >= segment.start && word.start <= segment.end),
      `${word.word} starts at ${word.start}, outside the speech segments`,
    );
    assert.ok(word.end > word.start);
  }
  for (let index = 0; index < words.length - 1; index += 1) {
    assert.ok(words[index].end <= words[index + 1].start);
  }
});

test("alignWords ends a word with its speech segment, not during the pause", () => {
  const segments = [
    { start: 0, end: 2 },
    { start: 3, end: 5 },
  ];
  const words = alignWords(splitWords("one two three four five six"), segments, 5);
  for (const word of words) {
    const segment = segments.find(
      (candidate) => word.start >= candidate.start && word.start < candidate.end,
    );
    assert.ok(segment, `${word.word} starts outside the speech segments`);
    assert.ok(word.end <= segment.end + 1e-9, `${word.word} stays on screen during the pause`);
  }
});

test("alignWords gives longer words more time", () => {
  const words = alignWords(["hi", "extraordinarily"], [{ start: 0, end: 12 }], 12);
  const first = words[0].end - words[0].start;
  const second = words[1].end - words[1].start;
  assert.ok(second > first);
});

test("parseJson3Captions reads word timings", () => {
  const json = JSON.stringify({
    events: [
      {
        tStartMs: 1000,
        dDurationMs: 2000,
        segs: [
          { utf8: "hello", tOffsetMs: 0 },
          { utf8: " world", tOffsetMs: 500 },
        ],
      },
      { tStartMs: 3000, dDurationMs: 500, segs: [{ utf8: "\n" }] },
    ],
  });
  assert.deepEqual(parseJson3Captions(json), [
    { word: "hello", start: 1, end: 1.5 },
    { word: "world", start: 1.5, end: 3 },
  ]);
});

test("parseJson3Captions splits a segment holding several words", () => {
  const json = JSON.stringify({
    events: [{ tStartMs: 0, dDurationMs: 1000, segs: [{ utf8: "two words" }] }],
  });
  const words = parseJson3Captions(json);
  assert.deepEqual(
    words.map((word) => word.word),
    ["two", "words"],
  );
  assert.ok(words[0].end <= words[1].start);
});

test("parseJson3Captions returns nothing for invalid JSON", () => {
  assert.deepEqual(parseJson3Captions("not json"), []);
});

test("clipWords keeps the words of the range and rebases them", () => {
  const words: WordTiming[] = [
    { word: "before", start: 1, end: 2 },
    { word: "inside", start: 10, end: 11 },
    { word: "after", start: 30, end: 31 },
  ];
  assert.deepEqual(clipWords(words, 10, 20), [{ word: "inside", start: 0, end: 1 }]);
});

test("chunkWords limits the number of words and characters", () => {
  const words: WordTiming[] = splitWords("a b c d e f").map((word, index) => ({
    word,
    start: index,
    end: index + 1,
  }));
  const chunks = chunkWords(words, 3, 20);
  assert.ok(chunks.every((chunk) => chunk.length <= 3));
  assert.equal(chunks.flat().length, words.length);
});

test("buildAss writes one event per word with a highlighted word", () => {
  const words: WordTiming[] = [
    { word: "cut", start: 0, end: 0.4 },
    { word: "the", start: 0.4, end: 0.6 },
    { word: "dead", start: 0.6, end: 1 },
    { word: "air", start: 1, end: 1.4 },
  ];
  const ass = buildAss(words, { fontFamily: "DejaVu Sans" });
  assert.match(ass, /\[Script Info\]/);
  assert.match(ass, /Style: Cap,DejaVu Sans,86/);
  const events = ass.split("\n").filter((line) => line.startsWith("Dialogue:"));
  assert.equal(events.length, 4);
  assert.match(events[0], /0:00:00\.00,0:00:00\.40/);
  // The spoken word is highlighted, the others stay white.
  assert.match(events[1], /\{\\c&H0000E5FF&\}the/);
  assert.match(events[1], /\{\\c&H00FFFFFF&\}cut/);
  assert.match(events[3], /0:00:01\.00,0:00:01\.65/);
});

test("buildAss removes braces from the words", () => {
  const ass = buildAss([{ word: "{evil}", start: 0, end: 1 }]);
  const dialogue = ass.split("\n").find((line) => line.startsWith("Dialogue:")) ?? "";
  assert.ok(!dialogue.includes("{evil}"));
  assert.match(dialogue, /&H0000E5FF&\}evil$/);
});

test("fontFamilyFromPath recognises common fonts", () => {
  assert.equal(fontFamilyFromPath("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"), "DejaVu Sans");
  assert.equal(fontFamilyFromPath("C:\\Windows\\Fonts\\arialbd.ttf"), "Arial");
  assert.equal(fontFamilyFromPath("/fonts/unknown.ttf"), "Arial");
});

/* Caption styles ----------------------------------------------------------- */

test("resolveCaptionSettings falls back to the classic preset", () => {
  assert.deepEqual(resolveCaptionSettings(), DEFAULT_CAPTION_SETTINGS);
  assert.deepEqual(resolveCaptionSettings(null), DEFAULT_CAPTION_SETTINGS);
  assert.deepEqual(resolveCaptionSettings({ preset: "nope" as never }), DEFAULT_CAPTION_SETTINGS);
});

test("resolveCaptionSettings uses the preset defaults for missing fields", () => {
  const style = resolveCaptionSettings({ preset: "bold" });
  assert.equal(style.preset, "bold");
  assert.equal(style.fontSize, CAPTION_PRESETS.bold.fontSize);
  assert.equal(style.uppercase, true);
  assert.equal(style.position, "middle");
});

test("resolveCaptionSettings clamps numbers and rejects bad colours", () => {
  const style = resolveCaptionSettings({
    preset: "classic",
    fontSize: 9999,
    wordsPerLine: 0,
    highlight: "red",
    position: "nowhere" as never,
  });
  assert.equal(style.fontSize, 140);
  assert.equal(style.wordsPerLine, 1);
  assert.equal(style.highlight, CAPTION_PRESETS.classic.highlight);
  assert.equal(style.position, "bottom");
  assert.equal(resolveCaptionSettings({ highlight: "#aabbcc" }).highlight, "#AABBCC");
});

test("assColor converts #RRGGBB to the ASS &HBBGGRR form", () => {
  assert.equal(assColor("#FFE500"), "&H0000E5FF");
  assert.equal(assColor("#000000"), "&H00000000");
  assert.equal(assColor("#FF4D4D"), "&H004D4DFF");
  assert.equal(assColor("nope"), "&H0000E5FF");
  assert.equal(assColor("#FFFFFF", 128), "&H80FFFFFF");
});

test("captionAssOptions maps a style to libass options", () => {
  const style = resolveCaptionSettings({ preset: "bold" });
  const options = captionAssOptions(style, "DejaVu Sans");
  assert.equal(options.fontFamily, "DejaVu Sans");
  assert.equal(options.fontSize, style.fontSize);
  assert.equal(options.chunkWords, style.wordsPerLine);
  assert.equal(options.marginV, 800);
  assert.equal(options.highlightColor, "#00E5FF");
  assert.equal(options.uppercase, true);
  assert.equal(options.boxed, false);
  assert.equal(captionAssOptions(resolveCaptionSettings({ preset: "box" }), "Arial").boxed, true);
});

test("buildAss applies the highlight colour, uppercase and the box style", () => {
  const words = [
    { word: "hello", start: 0, end: 0.4 },
    { word: "world", start: 0.4, end: 0.9 },
  ];
  const ass = buildAss(words, { highlightColor: "#00E5FF", uppercase: true, chunkWords: 2 });
  assert.match(ass, /Dialogue: 0,0:00:00\.00,0:00:00\.40,Cap,,0,0,0,,\{\\c&H00FFE500&\}HELLO \{\\c&H00FFFFFF&\}WORLD/);
  assert.match(ass, /Dialogue: 0,0:00:00\.40,0:00:01\.15,Cap,,0,0,0,,\{\\c&H00FFFFFF&\}HELLO \{\\c&H00FFE500&\}WORLD/);

  const boxed = buildAss(words, { boxed: true });
  assert.match(boxed, /Style: Cap,[^,]+,86,&H00FFFFFF,&H0000E5FF,&H00101010,&H80000000,-1,0,0,0,100,100,1,0,3,16,0,2,60,60,400,1/);
});

test("buildAss puts the top position near the top of the frame", () => {
  const ass = buildAss([{ word: "x", start: 0, end: 1 }], { marginV: 1480 });
  assert.match(ass, /,2,60,60,1480,1$/m);
});
