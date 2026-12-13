import { test } from "node:test";
import assert from "node:assert/strict";
import {
  normalizeTime,
  formatTime,
  formatDate,
  sortByTime,
  buildSheetView,
  parseSceneList,
  encodeSheet,
  decodeSheet,
  sanitizeSheet,
} from "../src/core.js";

test("normalizeTime reads the ways people write times", () => {
  assert.equal(normalizeTime("07:00"), "07:00");
  assert.equal(normalizeTime("7:00"), "07:00");
  assert.equal(normalizeTime("7am"), "07:00");
  assert.equal(normalizeTime("7:30 PM"), "19:30");
  assert.equal(normalizeTime("12pm"), "12:00");
  assert.equal(normalizeTime("12am"), "00:00");
  assert.equal(normalizeTime("0730"), "07:30");
  assert.equal(normalizeTime("19.45"), "19:45");
  assert.equal(normalizeTime(""), "");
  assert.equal(normalizeTime("25:00"), "");
  assert.equal(normalizeTime("13pm"), "");
  assert.equal(normalizeTime("lunch"), "");
});

test("formatTime shows 12-hour clock and TBC for missing times", () => {
  assert.equal(formatTime("07:05"), "7:05 AM");
  assert.equal(formatTime("00:00"), "12:00 AM");
  assert.equal(formatTime("12:30"), "12:30 PM");
  assert.equal(formatTime("18:00"), "6:00 PM");
  assert.equal(formatTime(""), "TBC");
});

test("formatDate does not shift the day across timezones", () => {
  assert.match(formatDate("2026-12-14"), /14 December 2026/);
  assert.match(formatDate("2026-12-14"), /Monday/);
  assert.equal(formatDate(""), "Date TBC");
});

test("sortByTime orders by time, keeps entry order on ties, puts blanks last", () => {
  const items = [
    { id: "a", time: "14:00" },
    { id: "b", time: "" },
    { id: "c", time: "07:30" },
    { id: "d", time: "07:30" },
    { id: "e", time: "9am" },
  ];
  assert.deepEqual(sortByTime(items).map((x) => x.id), ["c", "d", "e", "a", "b"]);
});

test("buildSheetView: cast without a call time inherit the general call", () => {
  const view = buildSheetView(
    sanitizeSheet({
      generalCall: "07:00",
      scenes: [
        { number: "2", description: "Later", time: "11:00" },
        { number: "1", description: "Earlier", time: "08:00" },
      ],
      cast: [
        { name: "Ana", character: "Lead", time: "09:00" },
        { name: "Ben", character: "Extra", time: "" },
      ],
    })
  );
  assert.deepEqual(view.scenes.map((s) => s.number), ["1", "2"]);
  assert.deepEqual(view.cast.map((c) => [c.name, c.time]), [["Ben", "07:00"], ["Ana", "09:00"]]);
  assert.deepEqual(
    view.timeline.map((t) => [t.time, t.kind]),
    [
      ["07:00", "call"],
      ["07:00", "cast"],
      ["08:00", "scene"],
      ["09:00", "cast"],
      ["11:00", "scene"],
    ]
  );
});

test("parseSceneList picks out number, description and time", () => {
  const text = `
    Scenes:
    Sc 4 - INT. KITCHEN - Maya finds the letter - 9:30am
    12A | Rooftop chase | 14:00
    Scene 7: Car interior, night 6 p.m.
    1. EXT. PIER - Dawn arrival
    Wrap party
  `;
  assert.deepEqual(parseSceneList(text), [
    { number: "4", description: "INT. KITCHEN - Maya finds the letter", time: "09:30" },
    { number: "12A", description: "Rooftop chase", time: "14:00" },
    { number: "7", description: "Car interior, night", time: "18:00" },
    { number: "1", description: "EXT. PIER - Dawn arrival", time: "" },
    { number: "", description: "Wrap party", time: "" },
  ]);
});

test("parseSceneList ignores empty input", () => {
  assert.deepEqual(parseSceneList(""), []);
  assert.deepEqual(parseSceneList("\n  \n"), []);
});

test("share links round-trip, including non-ASCII text", () => {
  const sheet = sanitizeSheet({
    production: "Café Noir — Día 2 🎬",
    date: "2026-12-14",
    location: "Rue de l'Église",
    generalCall: "06:45",
    notes: "Bring layers",
    scenes: [{ number: "3", description: "Kitchen", time: "08:00" }],
    cast: [{ name: "Zoë", character: "Señora", time: "" }],
  });
  const encoded = encodeSheet(sheet);
  assert.match(encoded, /^[A-Za-z0-9_-]+$/, "URL-safe");
  const back = decodeSheet(encoded);
  const strip = (s) => ({ ...s, scenes: s.scenes.map(({ id, ...r }) => r), cast: s.cast.map(({ id, ...r }) => r) });
  assert.deepEqual(strip(back), strip(sheet));
});

test("decodeSheet rejects garbage instead of throwing", () => {
  assert.equal(decodeSheet("not-a-real-link"), null);
  assert.equal(decodeSheet(""), null);
});

test("sanitizeSheet repairs bad shapes from storage or links", () => {
  const s = sanitizeSheet({ production: 42, scenes: "nope", cast: [{ name: "A", time: "7pm" }] });
  assert.equal(s.production, "42");
  assert.deepEqual(s.scenes, []);
  assert.equal(s.cast[0].time, "19:00");
  assert.equal(s.cast[0].character, "");
});
