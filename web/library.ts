import path from "node:path";
import os from "node:os";
import CLI from "../api/CLI.ts";
import { addToPath, removeFromPath } from "../api/FileManager.ts";
import {
  PathsHandler,
  type Script,
  ScriptsJSONHandler,
  ScriptsModel,
} from "../api/ScriptModel.ts";
import { parseTags } from "../api/tags.ts";

export function resolveRoot(value: string) {
  return path.resolve(value.replace(/^~(?=[/\\]|$)/, () => os.homedir()));
}

async function inspect(file: string, directory = false) {
  try {
    const stat = await Deno.lstat(file);
    if (directory ? !stat.isDirectory : !stat.isFile || (stat.nlink ?? 1) > 1) {
      throw Error(
        "Expected a regular GSM file or folder without links: " + file,
      );
    }
    return stat;
  } catch (error) {
    if (error instanceof Deno.errors.NotFound) return null;
    throw error;
  }
}

const validName = /^[\w-]+$/;
async function readScript(paths: PathsHandler, s: Script) {
  const dir = path.dirname(path.resolve(s.filepath));
  const base = path.basename(s.filepath);
  const ext = path.extname(base);
  // CLI renames keep the original directory. Windows imports retain extensions.
  if (
    !validName.test(s.name) || !validName.test(s.id) ||
    path.dirname(dir) !== paths.scriptsPath ||
    s.filepath !== path.normalize(s.filepath) ||
    !validName.test(path.basename(dir)) ||
    !path.basename(dir).endsWith("-" + s.id) || base !== s.name + ext ||
    (ext && !/^\.[\w-]+$/.test(ext))
  ) throw Error("Invalid managed path for " + s.name);
  await inspect(dir, true);
  const stat = await inspect(s.filepath);
  const body = stat
    ? new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
      await Deno.readFile(s.filepath),
    )
    : null;
  return { dir, ext, stat, body };
}

export interface Action {
  action: string;
  root?: string;
  id?: string;
  name?: string;
  tags?: string;
  description?: string;
  isGlobal?: boolean;
  body?: string;
  revision?: string;
}

export async function library(defaultRoot: string, request: Action) {
  const { action, id, name, tags, description, isGlobal, body } = request;
  const root = resolveRoot(request.root || defaultRoot);
  const paths = new PathsHandler(root, path.join(root, "scripts"));
  const json = new ScriptsJSONHandler(paths);
  const exists = await inspect(paths.jsonFilePath);
  if (!exists && root !== resolveRoot(defaultRoot)) {
    throw Error("Choose the GSM folder containing scripts.json.");
  }
  await inspect(paths.scriptsPath, true);
  const data = exists ? await json.loadScriptsFromFile() : null;
  if (
    exists &&
    (!data || !Array.isArray(data.scripts) ||
      !Array.isArray(data.metadata.tags) ||
      data.scripts.some((s) =>
        !s || typeof s.id !== "string" || typeof s.name !== "string" ||
        typeof s.filepath !== "string" || !Array.isArray(s.tags)
      ) || new Set(data.scripts.map((s) => s.id)).size !== data.scripts.length)
  ) throw Error("Cannot read scripts.json. Check its format before editing.");
  const model = new ScriptsModel(paths, data?.scripts);
  if (action === "list") {
    return { root, scripts: model.scripts, shell: CLI.getShell() };
  }
  const old = id ? model.getScriptByID(id) : undefined;
  if (action !== "create" && !old) {
    throw Error("Script no longer available. Refresh the library.");
  }
  const current = old ? await readScript(paths, old) : null;
  if (current) {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(JSON.stringify([old, current.body])),
    );
    const revision = Array.from(new Uint8Array(digest)).join("-");
    if (action === "read") return { body: current.body, revision, script: old };
    if (request.revision !== revision) {
      throw Error(
        "The script changed on disk. Copy your edits and refresh before saving.",
      );
    }
  }
  const deleting = action === "delete";
  let next: Script | undefined;
  if (deleting && old) model.deleteScriptByID(old.id);
  else {
    if (
      !["create", "update"].includes(action) || (action === "create" && id) ||
      !name || typeof name !== "string" || !validName.test(name) ||
      typeof body !== "string" || typeof tags !== "string" ||
      typeof description !== "string" || typeof isGlobal !== "boolean"
    ) {
      throw Error(
        "Use letters, numbers, underscores or hyphens for the script name.",
      );
    }
    if (model.scripts.some((s) => s.id !== id && s.name === name)) {
      throw Error("A script with that name already exists.");
    }
    const script = old ?? model.addScript({ name });
    const ext = current?.ext ??
      (CLI.getShell() === "powershell"
        ? ".ps1"
        : CLI.isWindows()
        ? ".cmd"
        : "");
    const filepath = path.join(
      paths.getFolderPathForScript(script),
      name + ext,
    );
    const labels = [...new Set(parseTags(tags).filter(Boolean))];
    json.addTags(labels);
    next = model.editScript(script, {
      name,
      description,
      tags: labels,
      isGlobal,
      filepath,
    });
  }
  const dir = current?.dir ?? paths.getFolderPathForScript(next!);
  const changePath = !!old?.isGlobal !== !!next?.isGlobal;
  if (changePath && (CLI.isWindows() ? /[;\r\n]/ : /[:\r\n"$`\\]/).test(dir)) {
    throw Error("This folder cannot safely be added to a shell profile.");
  }
  const undo: Array<() => Promise<unknown>> = [];
  let backup: string | undefined;
  try {
    if (next && (!old || !await inspect(dir, true))) {
      await Deno.mkdir(paths.scriptsPath, { recursive: true });
      await Deno.mkdir(dir);
      undo.push(() => Deno.remove(dir));
    }
    if (old && current?.stat) {
      const temp = path.join(dir, ".gsm-" + crypto.randomUUID());
      await Deno.rename(old.filepath, temp);
      backup = temp;
      undo.push(() => Deno.rename(temp, old.filepath));
    }
    if (next) {
      const target = next.filepath;
      const file = await Deno.open(target, {
        write: true,
        createNew: true,
        mode: current?.stat?.mode ?? 0o755,
      });
      undo.push(() => Deno.remove(target));
      await new Blob([body!]).stream().pipeTo(file.writable);
    }
    if (changePath) {
      if (next?.isGlobal) {
        if (await addToPath(dir)) undo.push(() => removeFromPath(dir));
      } else {
        await removeFromPath(dir);
        undo.push(() => addToPath(dir));
      }
    }
    await json.writeScriptsToFile(model.scripts, { atomic: true });
  } catch (error) {
    for (const rollback of undo.reverse()) {
      await rollback().catch(console.error);
    }
    throw error;
  }
  if (backup) await Deno.remove(backup).catch(console.error);
  // Never recursively remove unrelated files stored alongside a script.
  if (deleting) await Deno.remove(dir).catch(() => {});
  return { id: next?.id, changePath };
}
