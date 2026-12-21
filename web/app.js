const $ = (selector) => document.querySelector(selector);
const icons = {
  terminal: "M4 5l7 7-7 7m9 0h7",
  code: "M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16",
  folder: "M2 6a2 2 0 012-2h5l3 3h8a2 2 0 012 2v9a2 2 0 01-2 2H4a2 2 0 01-2-2Z",
  edit: "M15 5l4 4M4 20l5-1L21 7a2 2 0 000-3l-1-1a2 2 0 00-3 0L5 15Z",
  plus: "M12 4v16M4 12h16",
  trash: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
  copy: "M9 9h12v12H9zM15 6V3H3v12h3",
  search: "M17 10a7 7 0 11-14 0 7 7 0 1114 0m-2 5 6 6",
  refresh: "M20 10a8 8 0 10-1 7m1-13v6h-6",
  globe:
    "M22 12a10 10 0 11-20 0 10 10 0 1120 0M2 12h20M12 2q-9 10 0 20 9-10 0-20",
  local: "M3 4h18v13H3zM8 21h8m-4-4v4",
};
function icon(key) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", icons[key]);
  svg.append(path);
  return svg;
}
for (const el of document.querySelectorAll("[data-icon]")) {
  el.prepend(icon(el.dataset.icon));
}
function element(tag, text, cls = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = cls;
  return node;
}
const token = location.hash.slice(1) || sessionStorage.getItem("token");
sessionStorage.setItem("token", token);
history.replaceState(null, "", "/");
let root = "", scripts = [], shell, selected, scope = "All", generation = 0;
const search = $("#search"),
  status = $("#status"),
  editor = $("#editor"),
  deletion = $("#deletion"),
  folder = $("#location");
async function api(action, fields = {}) {
  const response = await fetch("/api", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ action, root, ...fields }),
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error);
  return data;
}
function error(e) {
  status.textContent = e.message;
}
async function load(path = root, id = selected?.script.id) {
  const data = await api("list", { root: path });
  if (root !== data.root) {
    search.value = "";
    scope = "All";
    id = null;
  }
  ({ root, scripts, shell } = data);
  $("#folder").replaceChildren(icon("folder"), element("span", root));
  $("#folder").title = "Change library folder · " + root;
  scripts.sort((a, b) => a.name.localeCompare(b.name));
  render(id);
}
function empty(message, hint = "") {
  $("#detail").hidden = true;
  $("#empty").hidden = false;
  $("#message").textContent = message;
  $("#hint").textContent = hint;
}
function render(id = selected?.script.id) {
  const query = search.value.toLowerCase().trim();
  const matches = scripts.filter((s) =>
    (scope === "All" || s.isGlobal === (scope === "Global")) &&
    [s.name, s.description, ...s.tags].join(" ").toLowerCase().includes(query)
  );
  for (const button of document.querySelectorAll("#filters button")) {
    button.setAttribute("aria-pressed", button.textContent === scope);
  }
  $("#count").textContent = matches.length + " / " + scripts.length;
  const list = $("#list");
  list.replaceChildren();
  for (const s of matches) {
    const button = element("button", "");
    button.dataset.id = s.id;
    const symbol = element("span", "", "symbol");
    symbol.append(icon("terminal"));
    const info = element("span", "");
    info.append(
      element("b", s.name),
      element("small", s.description || s.tags.join(", ") || "No description"),
    );
    const access = element("span", "", "access");
    access.title = s.isGlobal ? "Global" : "Local";
    access.append(
      icon(s.isGlobal ? "globe" : "local"),
      element("span", access.title, "sr"),
    );
    button.append(symbol, info, access);
    button.onclick = () => {
      show(s.id);
      if (matchMedia("(max-width: 760px)").matches) {
        $("article").scrollIntoView();
      }
    };
    list.append(button);
  }
  show(matches.find((s) => s.id === id)?.id ?? matches[0]?.id);
}
async function show(id) {
  const ticket = ++generation;
  selected = null;
  for (const button of document.querySelectorAll("#list button")) {
    button.setAttribute("aria-current", button.dataset.id === id);
  }
  if (!id) {
    return scripts.length
      ? empty("No matching scripts", "Try another search or filter.")
      : empty(
        "Your library is empty",
        "Create a new script or open an existing library using the folder above.",
      );
  }
  empty("Loading script…");
  try {
    const data = await api("read", { id });
    if (ticket !== generation) return;
    selected = data;
    const { script: s, body } = data;
    $("#empty").hidden = true;
    $("#detail").hidden = false;
    $("#heading").textContent = s.name;
    $("#description").textContent = s.description;
    const access = element(
      "span",
      s.isGlobal ? "Global" : "Local",
      s.isGlobal ? "global" : "",
    );
    access.prepend(icon(s.isGlobal ? "globe" : "local"));
    $("#labels").replaceChildren(
      access,
      ...s.tags.map((t) => element("span", t)),
    );
    $("#filename").replaceChildren(
      icon("code"),
      s.filepath.split(/[\\/]/).pop(),
    );
    $("#filepath").replaceChildren(icon("folder"), s.filepath);
    $("#copy").disabled = body === null;
    renderCode(body ?? "File missing. Edit and save to restore it.");
  } catch (e) {
    if (ticket === generation) empty("Could not open script", e.message);
  }
}
function renderCode(body) {
  const code = $("code");
  code.replaceChildren();
  for (const [i, line] of body.split(/\r?\n/).entries()) {
    const row = element("span", "", "line");
    const number = element("span", i + 1, "number");
    number.ariaHidden = "true";
    row.append(number);
    for (
      const part of line.split(
        /(".*?"|'.*?'|#.*|\$[\w]+|\b(?:if|fi|then|else|for|do|done|echo|export|exit|const|return|function|set)\b)/g,
      ).entries()
    ) {
      const [index, text] = part;
      if (index % 2 === 0) row.append(text);
      else {row.append(element(
          "span",
          text,
          text.startsWith("#")
            ? "comment"
            : /^['"]/.test(text)
            ? "string"
            : "keyword",
        ));}
    }
    code.append(row);
  }
  $("pre").scrollTo(0, 0);
}
search.oninput = () => render();
$("#filters").onclick = (e) => {
  if (e.target.matches("button")) {
    scope = e.target.textContent;
    render();
  }
};
document.addEventListener("keydown", (e) => {
  if (
    e.key === "/" && !$("dialog[open]") && document.activeElement !== search
  ) {
    e.preventDefault();
    search.focus();
  }
});
$("#refresh").onclick = () => {
  status.textContent = "";
  load().catch(error);
};
$("#folder").onclick = () => {
  folder.querySelector("input").value = root;
  folder.showModal();
};
let draft;
function edit(record) {
  draft = record;
  const fields = editor.querySelector("form").elements;
  for (const key of ["name", "description"]) {
    fields.namedItem(key).value = record?.script[key] ?? "";
  }
  fields.tags.value = record?.script.tags.join(", ") ?? "";
  fields.isGlobal.checked = record?.script.isGlobal ?? false;
  fields.body.value = record
    ? record.body ?? ""
    : shell === "powershell"
    ? "Write-Host 'hello'"
    : shell === "cmd"
    ? "@echo off\r\n"
    : "#!/usr/bin/env bash\n\n";
  $("#editTitle").textContent = record ? "Edit script" : "New script";
  editor.querySelector(".primary").textContent = record
    ? "Save changes"
    : "Create script";
  editor.showModal();
}
$("#edit").onclick = () => edit(selected);
$("#create").onclick = () => edit(null);
$("#remove").onclick = () => {
  draft = selected;
  $("#warning").textContent = "Permanently delete " + draft.script.name +
    " and its managed file" +
    (draft.script.isGlobal ? " and remove its folder from PATH" : "") + "?";
  deletion.showModal();
};
for (const dialog of document.querySelectorAll("dialog")) {
  const form = dialog.querySelector("form");
  const alert = form.querySelector("[role=alert]");
  form.querySelector("button").onclick = () => dialog.close();
  dialog.onclose = () => alert.textContent = "";
  dialog.oncancel = (e) => {
    if (form.ariaBusy === "true") e.preventDefault();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (form.ariaBusy === "true") return;
    const values = Object.fromEntries(new FormData(form));
    form.ariaBusy = "true";
    for (const b of form.querySelectorAll("button")) b.disabled = true;
    try {
      status.textContent = "";
      if (dialog === folder) await load(values.root.trim());
      else {
        const action = dialog === deletion
          ? "delete"
          : draft
          ? "update"
          : "create";
        if (
          values.body !== undefined &&
          draft?.body?.replace(/\r\n?/g, "\n") === values.body
        ) {
          values.body = draft.body;
        } else if (values.body && draft?.body?.includes("\r\n")) {
          values.body = values.body.replaceAll("\n", "\r\n");
        }
        const result = await api(action, {
          ...values,
          isGlobal: !!values.isGlobal,
          id: draft?.script.id,
          revision: draft?.revision,
        });
        status.textContent =
          (action === "delete" ? "Script deleted." : "Script saved.") +
          (result.changePath
            ? " Restart your terminal to apply PATH changes."
            : "");
        if (action !== "delete") {
          scope = "All";
          search.value = "";
        }
        await load(root, result.id).catch(error);
      }
      dialog.close();
      if (dialog !== folder) $("#list [aria-current=true]")?.focus();
    } catch (e) {
      alert.textContent = e.message;
      alert.scrollIntoView({ block: "nearest" });
    } finally {
      form.ariaBusy = "false";
      for (const b of form.querySelectorAll("button")) b.disabled = false;
    }
  };
}
async function copy(value) {
  try {
    await navigator.clipboard.writeText(value);
    status.textContent = "Copied to clipboard.";
  } catch (e) {
    error(e);
  }
}
$("#copy").onclick = () => copy(selected.body);
$("#copyPath").onclick = () => copy(selected.script.filepath);
load().catch((e) => empty("Cannot open library", e.message));
