// Include web coverage in the existing CI test entry point.
import "./web/serverCases.ts";
import { assert, assertEquals, assertThrows } from "@std/assert";
import { basename, join } from "node:path";
import { parseRegisterScriptArgs } from "./api/commandArgs.ts";
import { FileManager } from "./api/FileManager.ts";
import {
  PathsHandler,
  ScriptsJSONHandler,
  ScriptsModel,
} from "./api/ScriptModel.ts";
import { registerScript } from "./api/scriptRegistration.ts";
import { getTextChunks } from "./api/cliUtilities.ts";

Deno.test(async function textChunks() {
  const textChunks = [...getTextChunks("ohh my god", 2)];
  console.log(textChunks);
  assertEquals(textChunks.length, 5);
});

Deno.test(function parseRegisterScriptArgsTest() {
  assertEquals(parseRegisterScriptArgs(["./scripts/hello.sh"]), {
    filepath: "./scripts/hello.sh",
    isGlobal: false,
  });
  assertEquals(parseRegisterScriptArgs(["./scripts/hello.sh", "--global"]), {
    filepath: "./scripts/hello.sh",
    isGlobal: true,
  });
  assertEquals(parseRegisterScriptArgs(["--global", "./scripts/hello.sh"]), {
    filepath: "./scripts/hello.sh",
    isGlobal: true,
  });
  assertThrows(() => parseRegisterScriptArgs(["--unknown"]));
  assertThrows(() => parseRegisterScriptArgs(["--global", "--global", "hello.sh"]));
  assertThrows(() => parseRegisterScriptArgs(["hello.sh", "other.sh"]));
});


Deno.test(async function registerLocalScriptTest() {
  const temporaryRoot = await Deno.makeTempDir({ prefix: "gsm-register-test-" });
  const sourcePath = join(temporaryRoot, "hello.sh");
  const rootPath = join(temporaryRoot, "gsm-data");
  const pathsHandler = new PathsHandler(
    rootPath,
    join(rootPath, "scripts")
  );
  const jsonHandler = new ScriptsJSONHandler(pathsHandler);
  const scriptModel = new ScriptsModel(pathsHandler);

  try {
    await Deno.writeTextFile(sourcePath, "#!/bin/sh\necho hello\n");
    const registeredScript = await registerScript(
      { filepath: sourcePath, isGlobal: false },
      pathsHandler,
      scriptModel,
      jsonHandler
    );

    assertEquals(registeredScript.name, "hello");
    assertEquals(registeredScript.isGlobal, false);
    assertEquals(await FileManager.readFile(registeredScript.filepath), "#!/bin/sh\necho hello\n");
    assertEquals(scriptModel.scripts.length, 1);
    assert((await FileManager.stat(registeredScript.filepath)).isFile());
    assertEquals(basename(registeredScript.filepath), "hello");
    assert((await FileManager.stat(pathsHandler.jsonFilePath)).isFile());
  } finally {
    await FileManager.removeDirectory(temporaryRoot);
  }
});
