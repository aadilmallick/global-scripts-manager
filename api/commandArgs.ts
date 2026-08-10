export interface RegisterScriptArgs {
  filepath: string;
  isGlobal: boolean;
}

export function parseRegisterScriptArgs(
  args: readonly string[]
): RegisterScriptArgs | undefined {
  if (args.length === 0) return undefined;

  let filepath: string | undefined;
  let isGlobal = false;

  for (const arg of args) {
    if (arg === "--global") {
      if (isGlobal) {
        throw new Error("The --global flag was provided more than once.");
      }
      isGlobal = true;
      continue;
    }

    if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    }

    if (filepath) {
      throw new Error("Only one script filepath may be provided.");
    }
    filepath = arg;
  }

  if (!filepath) {
    throw new Error("A script filepath is required.");
  }

  return { filepath, isGlobal };
}
