import assert from "node:assert/strict";
import test from "node:test";
import { escapeFilterValue, withShortsTag, wrapCaption } from "../lib/pipeline";

test("withShortsTag", () => {
  assert.equal(withShortsTag("My clip"), "My clip #Shorts");
  assert.equal(withShortsTag("My clip #shorts"), "My clip #shorts");
  assert.equal(withShortsTag("Already #Shorts here"), "Already #Shorts here");
  // No room left: the title is left untouched (100 char limit).
  assert.equal(withShortsTag("x".repeat(100)), "x".repeat(100));
  assert.equal(withShortsTag("x".repeat(92)), `${"x".repeat(92)} #Shorts`);
});

test("escapeFilterValue", () => {
  assert.equal(escapeFilterValue("C:\\Windows\\Fonts\\arial.ttf"), "C\\:/Windows/Fonts/arial.ttf");
  assert.equal(escapeFilterValue("/usr/share/fonts/a.ttf"), "/usr/share/fonts/a.ttf");
  assert.equal(escapeFilterValue("a,b"), "a\\,b");
});

test("wrapCaption", () => {
  assert.equal(wrapCaption("EDIT FASTER"), "EDIT FASTER");
  assert.equal(wrapCaption("THE 30 SECOND RULE THAT SPED UP MY EDITS"), "THE 30 SECOND RULE\nTHAT SPED UP MY EDITS");
  assert.equal(wrapCaption("one two three four five six seven eight nine ten").split("\n").length, 3);
});
