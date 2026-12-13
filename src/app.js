import {
  STORAGE_KEY,
  emptySheet,
  newId,
  sanitizeSheet,
  buildSheetView,
  formatTime,
  formatDate,
  parseSceneList,
  encodeSheet,
  decodeSheet,
} from "./core.js";

// ---------- State ----------

let sheet = load();
let sharedSheet = null; // set when the page was opened from a share link

function load() {
  try {
    return sanitizeSheet(JSON.parse(localStorage.getItem(STORAGE_KEY)));
  } catch {
    return emptySheet();
  }
}

let saveTimer;
function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(sheet));
  const el = $("#save-status");
  el.textContent = "Saved in this browser";
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => (el.textContent = ""), 1500);
}

// ---------- Tiny DOM helpers ----------

const $ = (sel) => document.querySelector(sel);

/** h("div", {class: "x"}, child, "text") — always uses textContent, so shared data can't inject HTML. */
function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

// ---------- Editor ----------

const dayForm = $("#day-form");

function renderDayForm() {
  for (const key of ["production", "date", "location", "generalCall", "notes"]) {
    dayForm.elements[key].value = sheet[key] || "";
  }
}

dayForm.addEventListener("input", (e) => {
  const { name, value } = e.target;
  if (name in sheet) {
    sheet[name] = value;
    save();
  }
});

function rowInput(item, key, attrs) {
  return h("input", {
    value: item[key] || "",
    "aria-label": attrs.label,
    placeholder: attrs.placeholder,
    type: attrs.type || "text",
    class: attrs.class,
    oninput: (e) => {
      item[key] = e.target.value;
      save();
    },
  });
}

function removeButton(list, item, what) {
  return h(
    "button",
    {
      type: "button",
      class: "icon-btn",
      title: `Remove ${what}`,
      "aria-label": `Remove ${what}`,
      onclick: () => {
        sheet[list] = sheet[list].filter((x) => x !== item);
        save();
        renderLists();
      },
    },
    "✕"
  );
}

function renderLists() {
  const scenes = $("#scene-list");
  scenes.replaceChildren(
    ...sheet.scenes.map((s) =>
      h(
        "li",
        { class: "row scene-cols" },
        rowInput(s, "number", { label: "Scene number", placeholder: "12A", class: "num" }),
        rowInput(s, "description", { label: "Scene description", placeholder: "INT. KITCHEN – Maya finds the letter" }),
        rowInput(s, "time", { label: "Scene time", type: "time" }),
        removeButton("scenes", s, `scene ${s.number}`.trim())
      )
    )
  );
  $("#scene-empty").hidden = sheet.scenes.length > 0;

  const cast = $("#cast-list");
  cast.replaceChildren(
    ...sheet.cast.map((c) =>
      h(
        "li",
        { class: "row cast-cols" },
        rowInput(c, "name", { label: "Actor name", placeholder: "Actor name" }),
        rowInput(c, "character", { label: "Character", placeholder: "Character" }),
        rowInput(c, "time", { label: "Call time", type: "time" }),
        removeButton("cast", c, c.name || "cast member")
      )
    )
  );
  $("#cast-empty").hidden = sheet.cast.length > 0;
}

function addRow(list, item) {
  sheet[list].push({ id: newId(), ...item });
  save();
  renderLists();
  // Focus the first field of the new row so you can keep typing.
  const rows = $(list === "scenes" ? "#scene-list" : "#cast-list").children;
  rows[rows.length - 1]?.querySelector("input")?.focus();
}

function applyPaste(mode) {
  const parsed = parseSceneList($("#paste-text").value);
  const status = $("#paste-status");
  if (!parsed.length) {
    status.textContent = "Nothing to add: paste one scene per line.";
    return;
  }
  const items = parsed.map((s) => ({ id: newId(), ...s }));
  sheet.scenes = mode === "replace" ? items : [...sheet.scenes, ...items];
  save();
  renderLists();
  $("#paste-text").value = "";
  const noTime = parsed.filter((s) => !s.time).length;
  status.textContent =
    `Added ${parsed.length} scene${parsed.length === 1 ? "" : "s"}.` +
    (noTime ? ` ${noTime} without a time: check them above.` : "");
}

const SAMPLE = {
  production: "The Last Ferry",
  date: "2026-12-14",
  location: "Pier 4, Harbour Road (unit base in the north car park)",
  generalCall: "07:00",
  notes: "Breakfast from 6:30. Rain likely after 3pm: wet-weather cover is Scene 9.",
  scenes: [
    { number: "12", description: "EXT. PIER – Dawn. Maya waits for the ferry", time: "07:45" },
    { number: "14A", description: "INT. FERRY CABIN – Maya and Joe argue", time: "10:30" },
    { number: "9", description: "INT. TICKET OFFICE – Joe buys the last ticket", time: "14:00" },
  ],
  cast: [
    { name: "Priya Shah", character: "Maya", time: "06:30" },
    { name: "Tom Okafor", character: "Joe", time: "09:00" },
    { name: "Lena Brandt", character: "Ticket clerk", time: "" },
  ],
};

// ---------- Call sheet (read-only) ----------

function renderSheet(data) {
  const v = buildSheetView(data);
  const root = $("#sheet");

  const header = h(
    "header",
    { class: "sheet-head" },
    h("p", { class: "eyebrow" }, "Call sheet"),
    h("h1", {}, data.production || "Untitled production"),
    h("p", { class: "date" }, formatDate(data.date)),
    h(
      "div",
      { class: "key-facts" },
      h("div", { class: "fact call" }, h("span", {}, "General call"), h("strong", {}, formatTime(v.generalCall))),
      h(
        "div",
        { class: "fact" },
        h("span", {}, "Location"),
        h("strong", {}, data.location || "TBC"),
        data.location &&
          h(
            "a",
            {
              class: "map-link no-print",
              href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(data.location)}`,
              target: "_blank",
              rel: "noopener",
            },
            "Open in maps ↗"
          )
      )
    ),
    data.notes && h("p", { class: "notes" }, data.notes)
  );

  const timeline = h(
    "section",
    {},
    h("h2", {}, "Running order"),
    v.timeline.length
      ? h(
          "ol",
          { class: "timeline" },
          v.timeline.map((t) =>
            h("li", { class: `tl ${t.kind}` }, h("time", {}, formatTime(t.time)), h("span", {}, t.label))
          )
        )
      : h("p", { class: "empty" }, "Nothing scheduled yet.")
  );

  const scenes = h(
    "section",
    {},
    h("h2", {}, `Scenes (${v.scenes.length})`),
    v.scenes.length
      ? h(
          "table",
          {},
          h("thead", {}, h("tr", {}, h("th", {}, "Time"), h("th", {}, "Sc"), h("th", {}, "Description"))),
          h(
            "tbody",
            {},
            v.scenes.map((s) =>
              h(
                "tr",
                {},
                h("td", { class: "t" }, formatTime(s.time)),
                h("td", { class: "sc" }, s.number || "–"),
                h("td", {}, s.description || "")
              )
            )
          )
        )
      : h("p", { class: "empty" }, "No scenes.")
  );

  const cast = h(
    "section",
    {},
    h("h2", {}, `Cast (${v.cast.length})`),
    v.cast.length
      ? h(
          "table",
          {},
          h("thead", {}, h("tr", {}, h("th", {}, "Call"), h("th", {}, "Name"), h("th", {}, "Character"))),
          h(
            "tbody",
            {},
            v.cast.map((c) =>
              h(
                "tr",
                {},
                h("td", { class: "t" }, formatTime(c.time)),
                h("td", {}, c.name || "–"),
                h("td", {}, c.character || "")
              )
            )
          )
        )
      : h("p", { class: "empty" }, "No cast.")
  );

  root.replaceChildren(header, timeline, scenes, cast);
}

function shareUrl(data) {
  const url = new URL(location.href);
  url.hash = `s=${encodeSheet(data)}`;
  return url.toString();
}

async function share() {
  const data = sharedSheet || sheet;
  const url = shareUrl(data);
  const status = $("#share-status");
  const title = `Call sheet: ${data.production || "shoot day"}`;
  try {
    if (navigator.share && matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ title, url });
      return;
    }
    await navigator.clipboard.writeText(url);
    status.textContent = "Link copied. Anyone with it can open the sheet.";
  } catch (err) {
    if (err && err.name === "AbortError") return; // user closed the share sheet
    // Clipboard blocked: show the link so it can be copied by hand.
    status.replaceChildren("Copy this link: ", h("input", { value: url, readonly: true, class: "link-box", onfocus: (e) => e.target.select() }));
  }
}

// ---------- Routing ----------

function route() {
  const hash = location.hash.slice(1);
  let view = "edit";
  sharedSheet = null;

  if (hash.startsWith("s=")) {
    sharedSheet = decodeSheet(hash.slice(2));
    view = "sheet";
  } else if (hash === "sheet") {
    view = "sheet";
  }

  $("#view-edit").hidden = view !== "edit";
  $("#view-sheet").hidden = view !== "sheet";
  $("#shared-banner").hidden = !sharedSheet;
  $("#share-status").textContent = "";
  for (const a of document.querySelectorAll("[data-view-link]")) {
    a.classList.toggle("active", a.dataset.viewLink === view && !sharedSheet);
  }

  if (view === "sheet") {
    if (hash.startsWith("s=") && !sharedSheet) {
      $("#sheet").replaceChildren(h("p", { class: "empty" }, "This share link is broken or incomplete."));
      return;
    }
    renderSheet(sharedSheet || sheet);
    document.title = `Call sheet · ${(sharedSheet || sheet).production || "Shoot day"}`;
  } else {
    document.title = "Call Sheet · Edit";
    renderDayForm();
    renderLists();
  }
  window.scrollTo(0, 0);
}

// ---------- Buttons ----------

const actions = {
  "add-scene": () => addRow("scenes", { number: "", description: "", time: "" }),
  "add-cast": () => addRow("cast", { name: "", character: "", time: "" }),
  "paste-append": () => applyPaste("append"),
  "paste-replace": () => applyPaste("replace"),
  sample: () => {
    if (hasContent() && !confirm("Replace what you've entered with the example?")) return;
    sheet = sanitizeSheet(SAMPLE);
    save();
    route();
  },
  clear: () => {
    if (!confirm("Clear the whole call sheet? This can't be undone.")) return;
    sheet = emptySheet();
    save();
    route();
  },
  share,
  print: () => window.print(),
  "import-shared": () => {
    if (hasContent() && !confirm("Replace your own call sheet in this browser with this shared one?")) return;
    sheet = sanitizeSheet(sharedSheet);
    save();
    location.hash = "edit";
  },
};

function hasContent() {
  return Boolean(sheet.production || sheet.date || sheet.location || sheet.generalCall || sheet.scenes.length || sheet.cast.length);
}

document.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-action]");
  if (btn && actions[btn.dataset.action]) actions[btn.dataset.action]();
});

// Keep two open tabs in sync.
window.addEventListener("storage", (e) => {
  if (e.key === STORAGE_KEY) {
    sheet = load();
    route();
  }
});

window.addEventListener("hashchange", route);
route();
