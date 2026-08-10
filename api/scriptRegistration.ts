import path from "node:path";
import {
  addToPath,
  FileManager,
  removeFromPath,
  upsertFolder,
} from "./FileManager.ts";
import {
  PathsHandler,
  Script,
  ScriptsJSONHandler,
  ScriptsModel,
} from "./ScriptModel.ts";
import CLI from "./CLI.ts";

const scriptNamePattern = /^([A-Za-z\-_]|\d)*$/;

export interface RegisterScriptOptions {
  filepath: string;
  isGlobal: boolean;
}

export async function registerScript(
  options: RegisterScriptOptions,
  pathsHandler: PathsHandler,
  scriptModel: ScriptsModel,
  jsonHandler: ScriptsJSONHandler
): Promise<Script> {
  const sourcePath = path.resolve(options.filepath);
  if (!(await FileManager.exists(sourcePath))) {
    throw new Error(`Script file not found: ${sourcePath}`);
  }

  const sourceStats = await FileManager.stat(sourcePath);
  if (!sourceStats.isFile()) {
    throw new Error(`Script path is not a file: ${sourcePath}`);
  }

  const sourceName = path.basename(sourcePath, path.extname(sourcePath));
  if (!sourceName || !scriptNamePattern.test(sourceName)) {
    throw new Error(
      `Script filename "${sourceName}" is invalid. Use only letters, numbers, hyphens, and underscores.`
    );
  }
  if (!scriptModel.isScriptNameUnique(sourceName)) {
    throw new Error(`A script named "${sourceName}" is already registered.`);
  }

  const script = scriptModel.addScript({
    name: sourceName,
    isGlobal: false,
  });
  const registeredScript = CLI.isWindows() && path.extname(sourcePath)
    ? scriptModel.editScript(script, {
      filepath: `${script.filepath}${path.extname(sourcePath)}`,
    })
    : script;
  const destinationFolder = pathsHandler.getFolderPathForScript(registeredScript);
  const destinationPath = registeredScript.filepath;
  let pathWasUpdated = false;

  try {
    await upsertFolder(destinationFolder);
    await FileManager.copyFile(sourcePath, destinationPath);
    if (!CLI.isWindows()) {
      await Deno.chmod(destinationPath, 0o755);
    }

    if (options.isGlobal) {
      pathWasUpdated = await addToPath(destinationFolder);
      scriptModel.editScript(registeredScript, { isGlobal: true });
    }

    await jsonHandler.writeScriptsToFile(scriptModel.scripts);
    return scriptModel.getScriptByID(script.id) || registeredScript;
  } catch (error) {
    if (pathWasUpdated) {
      try {
        await removeFromPath(destinationFolder);
      } catch {
        // Preserve the original registration error.
      }
    }
    scriptModel.deleteScriptByID(script.id);
    await FileManager.removeDirectory(destinationFolder);
    try {
      await jsonHandler.writeScriptsToFile(scriptModel.scripts);
    } catch {
      // Preserve the original registration error.
    }
    throw error;
  }
}
