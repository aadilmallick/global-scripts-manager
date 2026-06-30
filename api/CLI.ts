import { spawnSync, spawn, execFile } from "node:child_process";
import path from "node:path";
import os from "node:os";
import process from "node:process";

interface ProcessOptions {
  cwd?: string;
  quiet?: boolean;
  detached?: boolean;
}

class LinuxError extends Error {
  constructor(command: string, extraData?: string) {
    super(`Running the '${command}' command caused this error`);
    console.error(extraData);
  }
}

export default class CLI {
  static isLinux() {
    return os.platform() === "linux";
  }

  static isWindows() {
    return os.platform() === "win32";
  }

  static isMacOS() {
    return os.platform() === "darwin";
  }

  static getShell() {
    const shell = process.env.SHELL || "";
    if (shell.includes("zsh")) return "zsh";
    if (shell.includes("bash")) return "bash";
    if (this.isWindows()) {
      if (process.env.PSModulePath) return "powershell";
      return "cmd";
    }
    return "sh";
  }

  static getAbsolutePath(filePath: string) {
    return path.join(__dirname, path.normalize(filePath));
  }

  static async copyToClipboard(text: string) {
    let command = "";
    let args: string[] = [];

    if (this.isMacOS()) {
      command = "pbcopy";
    } else if (this.isWindows()) {
      command = "clip";
    } else if (this.isLinux()) {
      // Check if xclip exists
      try {
        spawnSync("xclip", ["-version"]);
        command = "xclip";
        args = ["-selection", "clipboard"];
      } catch {
        try {
          spawnSync("wl-copy", ["--version"]);
          command = "wl-copy";
        } catch {
          throw new Error("Could not find xclip or wl-copy for clipboard support");
        }
      }
    } else {
      throw new Error("Clipboard not supported on this platform");
    }

    return new Promise((resolve, reject) => {
      const child = spawn(command, args, {
        stdio: ["piped", "ignore", "pipe"],
      });

      child.stdin?.write(text);
      child.stdin?.end();

      let stderr = "";
      child.stderr?.on("data", (data) => {
        stderr += data.toString();
      });

      child.on("close", (code) => {
        if (code !== 0) {
          reject(new Error(`Clipboard command failed with code ${code}: ${stderr}`));
        } else {
          resolve(undefined);
        }
      });

      child.on("error", (err) => {
        reject(err);
      });
    });
  }

  /**
   *
   * Synchronous linux command execution. Returns the stdout
   */
  static linux_sync(command: string, args: string[] = []) {
    try {
      const { status, stdout, stderr } = spawnSync(command, args, {
        encoding: "utf8",
      });
      if (stderr) {
        throw new LinuxError(command, stderr);
      }
      return stdout;
    } catch (e) {
      console.error(e);
      throw new LinuxError(command);
    }
  }

  /**
   * Asynchronous command execution for executable files
   *
   * @param filepath the path to the executable
   * @param command any commands to pass to the executable
   * @param options cli options
   * @returns stdout or stderr
   */
  static cmd(
    filepath: string,
    command: string,
    options?: ProcessOptions
  ): Promise<string> {
    const args = command
      .match(/(?:[^\s"]+|"[^"]*")+/g)
      ?.map((arg) => arg.replace(/"/g, ""));
    if (!args) {
      throw new Error("Invalid command");
    }
    return new Promise((resolve, reject) => {
      execFile(
        filepath,
        args,
        {
          maxBuffer: 500 * 1_000_000,
          ...options,
        },
        (error, stdout, stderr) => {
          if (error) {
            console.log(`Error executing ${path.basename(filepath)}:`, error);
            reject(stderr);
          } else {
            resolve(stdout);
          }
        }
      );
    });
  }

  /**
   * Asynchronous command execution for bash shell
   *
   * @param command the command to run
   * @param options cli options
   * @returns stdout or stderr
   */
  static linux(command: string, options?: ProcessOptions): Promise<string> {
    try {
      // send back stderr and stdout
      return new Promise((resolve, reject) => {
        const child = spawn(command, {
          shell: true,
          ...options,
        });
        let stdout = "";
        let stderr = "";

        child.stdout?.on("data", (data) => {
          options?.quiet === false && console.log(data.toString());
          stdout += data.toString();
        });

        child.stderr?.on("data", (data) => {
          options?.quiet === false && console.log(data.toString());
          stderr += data.toString();
        });

        child.on("close", (code) => {
          if (code !== 0) {
            reject(new LinuxError(command, stderr));
          } else {
            resolve(stdout);
          }
        });
      });
    } catch (e) {
      throw new LinuxError(command);
    }
  }

  static openInNewTerminal(editor: string, filePath: string) {
    if (this.isWindows()) {
      const command = `${editor} "${filePath}"`;
      spawn("cmd", ["/c", "start", "cmd", "/c", command], {
        detached: true,
        stdio: "ignore",
      }).unref();
    } else if (this.isMacOS()) {
      // Escape double quotes for AppleScript
      const escapedFilePath = filePath.replace(/"/g, '\\"');
      const appleScriptCommand = `${editor} \\"${escapedFilePath}\\"`;
      spawn(
        "osascript",
        ["-e", `tell application "Terminal" to do script "${appleScriptCommand}"`],
        {
          detached: true,
          stdio: "ignore",
        }
      ).unref();
    } else {
      const terminals = [
        "x-terminal-emulator",
        "gnome-terminal",
        "konsole",
        "xfce4-terminal",
        "xterm",
      ];
      let terminalFound = false;

      for (const terminal of terminals) {
        try {
          // Check if terminal exists using which
          const { status } = spawnSync("which", [terminal]);
          if (status !== 0) continue;

          let args: string[] = [];
          if (terminal === "gnome-terminal") {
            args = ["--", editor, filePath];
          } else {
            args = ["-e", `${editor} "${filePath}"`];
          }

          spawn(terminal, args, {
            detached: true,
            stdio: "ignore",
          }).unref();
          terminalFound = true;
          break;
        } catch {
          continue;
        }
      }

      if (!terminalFound) {
        throw new Error("Could not find a terminal emulator");
      }
    }
  }
}
