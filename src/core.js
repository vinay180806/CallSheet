// Pure logic for the call sheet: no DOM, so it can be unit-tested in Node.

export const STORAGE_KEY = "callsheet:v1";

export function emptySheet() {
  return {
    production: "",
    date: "",
    location: "",
    generalCall: "",
    notes: "",
    scenes: [],
    cast: [],
  };
}

let idCounter = 0;
export function newId() {
  idCounter += 1;
  return `${Date.now().toString(36)}-${idCounter}`;
}

/**
 * Turn loose time text into "HH:MM" (24h), or "" if it can't be read.
 * Accepts: "07:00", "7:00", "7", "7am", "7:30 pm", "0730", "19.45", "12pm".
 */
export function normalizeTime(input) {
  if (input == null) return "";
  const s = String(input).trim().toLowerCase().replace(/\s+/g, "");
  if (!s) return "";
  const m = s.match(/^(\d{1,2})(?:[:.h]?(\d{2}))?(a|am|p|pm)?$/);
  if (!m) return "";
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  const ampm = m[3];
  if (min > 59) return "";
  if (ampm) {
    if (h < 1 || h > 12) return "";
    if (ampm.startsWith("p") && h !== 12) h += 12;
    if (ampm.startsWith("a") && h === 12) h = 0;
  } else if (h > 23) {
    return "";
  }
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

/** "HH:MM" -> "7:30 AM". Returns "TBC" for empty values. */
export function formatTime(hhmm) {
  const t = normalizeTime(hhmm);
  if (!t) return "TBC";
  const [h, m] = t.split(":").map(Number);
  const suffix = h < 12 ? "AM" : "PM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

/** "2026-12-14" -> "Monday, 14 December 2026" (locale-independent of TZ). */
export function formatDate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "Date TBC";
  const [y, mo, d] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

function timeKey(t) {
  const n = normalizeTime(t);
  // Items without a time go last.
  return n || "99:99";
}

/** Stable sort by time; ties keep the order they were entered in. */
export function sortByTime(items) {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const ka = timeKey(a.item.time);
      const kb = timeKey(b.item.time);
      if (ka !== kb) return ka < kb ? -1 : 1;
      return a.index - b.index;
    })
    .map((x) => x.item);
}

/**
 * Cast members with an empty call time inherit the general call,
 * which is how call sheets usually work ("call: as per general call").
 */
export function effectiveCastCall(member, generalCall) {
  return normalizeTime(member.time) || normalizeTime(generalCall) || "";
}

/** Everything the read-only call sheet needs, already in time order. */
export function buildSheetView(sheet) {
  const generalCall = normalizeTime(sheet.generalCall);
  const cast = sortByTime(
    sheet.cast.map((c) => ({ ...c, time: effectiveCastCall(c, generalCall) }))
  );
  const scenes = sortByTime(sheet.scenes);

  const timeline = sortByTime([
    ...(generalCall ? [{ kind: "call", time: generalCall, label: "General crew call" }] : []),
    ...cast.map((c) => ({
      kind: "cast",
      time: c.time,
      label: `Cast call: ${c.name || "Unnamed"}${c.character ? ` (${c.character})` : ""}`,
    })),
    ...scenes.map((s) => ({
      kind: "scene",
      time: s.time,
      label: `Scene ${s.number || "?"}${s.description ? ` — ${s.description}` : ""}`,
    })),
  ]);

  return { generalCall, cast, scenes, timeline };
}

// ---------- Paste-a-scene-list helper ----------

const TIME_RE =
  /\b(\d{1,2}(?::|\.)\d{2}\s*(?:am|pm|a\.m\.|p\.m\.)?|\d{1,2}\s*(?:am|pm|a\.m\.|p\.m\.))(?=\W|$)/i;

const SCENE_NO_RE =
  /^\s*(?:[-*•]\s*)?(?:(?:scene|sc\.?|#)\s*)?([0-9]{1,4}[A-Za-z]{0,2})(?=[\s.:)\-–—|,]|$)[\s.:)\-–—|,]*/i;

/**
 * Turn free text into scenes. One scene per non-empty line, e.g.
 *   "Sc 4 - INT. KITCHEN - Maya finds the letter - 9:30am"
 *   "12A | Rooftop chase | 14:00"
 *   "Scene 7: Car interior, night  6pm"
 * Lines it can't find a scene number in are still kept, with the number blank,
 * so nothing the user pasted silently disappears.
 */
export function parseSceneList(text) {
  if (!text) return [];
  return String(text)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !/^(scenes?|schedule|shot list)\s*:?$/i.test(line))
    .map((line) => {
      let rest = line;
      let time = "";
      const tm = rest.match(TIME_RE);
      if (tm) {
        // "6 p.m." -> "6pm"; normalizeTime handles the rest (incl. "19.45").
        time = normalizeTime(tm[1].replace(/([ap])\.m\.?/i, "$1m"));
        rest = rest.slice(0, tm.index) + rest.slice(tm.index + tm[0].length);
      }
      let number = "";
      const nm = rest.match(SCENE_NO_RE);
      if (nm) {
        number = nm[1].toUpperCase();
        rest = rest.slice(nm[0].length);
      }
      const description = rest
        .replace(/\s*[|]\s*/g, " · ")
        .replace(/^[\s\-–—:|·,@]+|[\s\-–—:|·,@]+$/g, "")
        .replace(/\s{2,}/g, " ")
        .replace(/(\s*·\s*)+/g, " · ")
        .replace(/\s+(at|@)$/i, "");
      return { number, description, time };
    });
}

// ---------- Persistence & sharing ----------

/** Make sure anything loaded (storage or a shared link) has the right shape. */
export function sanitizeSheet(raw) {
  const base = emptySheet();
  if (!raw || typeof raw !== "object") return base;
  const str = (v) => (typeof v === "string" ? v : v == null ? "" : String(v));
  const list = (v) => (Array.isArray(v) ? v : []);
  return {
    production: str(raw.production),
    date: str(raw.date),
    location: str(raw.location),
    generalCall: normalizeTime(raw.generalCall),
    notes: str(raw.notes),
    scenes: list(raw.scenes).map((s) => ({
      id: str(s && s.id) || newId(),
      number: str(s && s.number),
      description: str(s && s.description),
      time: normalizeTime(s && s.time),
    })),
    cast: list(raw.cast).map((c) => ({
      id: str(c && c.id) || newId(),
      name: str(c && c.name),
      character: str(c && c.character),
      time: normalizeTime(c && c.time),
    })),
  };
}

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(b64) {
  const pad = b64.length % 4 ? "=".repeat(4 - (b64.length % 4)) : "";
  const bin = atob(b64.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/** Pack a sheet into a URL-safe string (ids dropped to keep links short). */
export function encodeSheet(sheet) {
  const s = sanitizeSheet(sheet);
  const compact = {
    p: s.production,
    d: s.date,
    l: s.location,
    g: s.generalCall,
    n: s.notes,
    s: s.scenes.map((x) => [x.number, x.description, x.time]),
    c: s.cast.map((x) => [x.name, x.character, x.time]),
  };
  return toBase64Url(JSON.stringify(compact));
}

/** Inverse of encodeSheet. Returns null if the string is not a valid sheet. */
export function decodeSheet(encoded) {
  try {
    const c = JSON.parse(fromBase64Url(encoded));
    return sanitizeSheet({
      production: c.p,
      date: c.d,
      location: c.l,
      generalCall: c.g,
      notes: c.n,
      scenes: (c.s || []).map(([number, description, time]) => ({ number, description, time })),
      cast: (c.c || []).map(([name, character, time]) => ({ name, character, time })),
    });
  } catch {
    return null;
  }
}
