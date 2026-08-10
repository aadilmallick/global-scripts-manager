import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import CLI from "./CLI.ts";

async function getShellProfileContents() {
  // Detect the user's shell and profile file
  const shell = CLI.getShell();
  let profileFile = "";

  if (shell === "powershell") {
    try {
      const { stdout } = spawnSync("powershell", ["-Command", "$PROFILE"], {
        encoding: "utf8",
      });
      profileFile = stdout.trim();
    } catch {
      profileFile = path.join(
        os.homedir(),
        "Documents",
        "WindowsPowerShell",
        "Microsoft.PowerShell_profile.ps1"
      );
    }
  } else if (shell === "zsh") {
    profileFile = path.join(os.homedir(), ".zshrc");
  } else if (shell === "bash") {
    profileFile = path.join(os.homedir(), ".bashrc");
  } else if (shell === "cmd") {
    profileFile = path.join(os.homedir(), "gsm-path.cmd");
  } else {
    // fallback
    profileFile = path.join(os.homedir(), ".profile");
  }

  // Check if already present
  let content = "";
  try {
    if (await FileManager.exists(profileFile)) {
      content = await fs.readFile(profileFile, { encoding: "utf-8" });
    }
  } catch (e) {
    console.error(e);
    // File may not exist, will be created
  }
  return { profileFile, content, shell };
}

export async function addToPath(folderPath: string): Promise<boolean> {
  const { profileFile, content, shell } = await getShellProfileContents();
  let exportLine = "";

  if (shell === "cmd") {
    const escapedPath = folderPath.replace(/'/g, "''");
    const command = [
      `$folderPath = '${escapedPath}'`,
      "$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')",
      "$entries = @($userPath -split ';' | Where-Object { $_ })",
      "if ($entries -contains $folderPath) { exit 10 }",
      "$entries += $folderPath",
      "[Environment]::SetEnvironmentVariable('Path', ($entries -join ';'), 'User')",
    ].join("; ");
    const result = spawnSync("powershell", ["-NoProfile", "-Command", command], {
      encoding: "utf8",
    });
    if (result.status === 10) {
      console.log(`${folderPath} already in your PATH.`);
      return false;
    }
    if (result.status !== 0) {
      throw new Error(`Could not add ${folderPath} to the Windows PATH.`);
    }
    console.log(`Added ${folderPath} to the Windows PATH.`);
    console.log("Open a new Command Prompt for the PATH change to take effect.");
    return true;
  }

  if (content.includes(folderPath)) {
    console.log(`${folderPath} already in your PATH.`);
    return false;
  }

  if (shell === "powershell") {
    const escapedPath = folderPath.replace(/'/g, "''");
    exportLine = `if (-not $env:PATH.split(';').Contains('${escapedPath}')) { $env:PATH += ';${escapedPath}' }\n`;
  } else {
    exportLine = `export PATH="$PATH:${folderPath}"\n`;
  }

  await fs.mkdir(path.dirname(profileFile), { recursive: true });
  await fs.appendFile(profileFile, exportLine);
  console.log(`Added ${folderPath} to your PATH in ${profileFile}.`);
  if (shell === "powershell") {
    console.log(`Please restart your PowerShell session.`);
  } else {
    console.log(`Please run: source ${profileFile} or restart your terminal.`);
  }
  return true;
}

export async function removeFromPath(folderPath: string) {
  const { profileFile, content, shell } = await getShellProfileContents();

  if (shell === "cmd") {
    const escapedPath = folderPath.replace(/'/g, "''");
    const command = [
      "$folderPath = '" + escapedPath + "'",
      "$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')",
      "$entries = @($userPath -split ';' | Where-Object { $_ -and $_ -ne $folderPath })",
      "[Environment]::SetEnvironmentVariable('Path', ($entries -join ';'), 'User')",
    ].join("; ");
    const result = spawnSync("powershell", ["-NoProfile", "-Command", command], {
      encoding: "utf8",
    });
    if (result.status !== 0) {
      throw new Error(`Could not remove ${folderPath} from the Windows PATH.`);
    }
    console.log(`Removed ${folderPath} from the Windows PATH.`);
    return;
  }

  let exportLine = "";
  if (shell === "powershell") {
    const escapedPath = folderPath.replace(/'/g, "''");
    exportLine = `if (-not $env:PATH.split(';').Contains('${escapedPath}')) { $env:PATH += ';${escapedPath}' }`;
  } else {
    exportLine = `export PATH="$PATH:${folderPath}"`;
  }

  if (content.includes(exportLine)) {
    const newContent = content.replace(exportLine + "\n", "").replace(exportLine, "");
    await fs.writeFile(profileFile, newContent);
    console.log(`Removed ${folderPath} from your PATH in ${profileFile}.`);
  } else {
    console.log(`${folderPath} not found in your PATH.`);
  }
}

export async function upsertFolder(folderPath: string) {
  try {
    const { isDirectory } = await fs.stat(folderPath);
  } catch (e) {
    await fs.mkdir(folderPath, {
      recursive: true,
    });
  }
}

export async function createScriptFile(filepath: string) {
  const shell = CLI.getShell();
  let content = "";
  let finalFilepath = filepath;

  if (shell === "powershell") {
    content = "Write-Host 'hello'";
    if (!filepath.endsWith(".ps1")) {
      finalFilepath += ".ps1";
    }
  } else {
    content = "#!/bin/bash\n\necho 'hello'";
  }

  await fs.writeFile(finalFilepath, content, {
    mode: 0o777,
  });
  return finalFilepath;
}

export class FileManager {
  static async exists(filePath: string) {
    try {
      await fs.access(filePath);
      return true; // The file exists
    } catch (_) {
      return false; // The file does not exist
    }
  }

  static async removeFile(filepath: string) {
    if (await this.exists(filepath)) {
      await fs.rm(filepath);
    }
  }

  static async removeDirectory(directoryPath: string) {
    if (await this.exists(directoryPath)) {
      await fs.rm(directoryPath, { recursive: true, force: true });
    }
  }

  static async renameFile(oldPath: string, newPath: string) {
    if (!(await this.exists(oldPath))) {
      throw new Error(`File not found: ${oldPath}`);
    }
    await fs.rename(oldPath, newPath);
  }

  static async createFile(
    filepath: string,
    content: string,
    options?: {
      override?: boolean;
    }
  ) {
    if ((await this.exists(filepath)) && options?.override) {
      await fs.rm(filepath);
    }
    await fs.writeFile(filepath, content);
  }

  static async createDirectory(
    directoryPath: string,
    options?: {
      overwrite?: boolean;
    }
  ) {
    if (await this.exists(directoryPath)) {
      if (options?.overwrite) {
        await fs.rm(directoryPath, { recursive: true, force: true });
        await fs.mkdir(directoryPath, { recursive: true });
      }
    } else {
      await fs.mkdir(directoryPath, { recursive: true });
    }
  }

  static async readFile(filepath: string): Promise<string> {
    if (!(await this.exists(filepath))) {
      throw new Error(`File not found: ${filepath}`);
    }
    return await fs.readFile(filepath, {
      encoding: "utf-8",
    });
  }

  static async listFiles(directoryPath: string): Promise<string[]> {
    if (!(await this.exists(directoryPath))) {
      throw new Error(`Directory not found: ${directoryPath}`);
    }
    const entries = await fs.readdir(directoryPath, { withFileTypes: true });
    return entries.filter((entry) => entry.isFile()).map((entry) => entry.name);
  }

  static async listDirectories(directoryPath: string): Promise<string[]> {
    if (!(await this.exists(directoryPath))) {
      throw new Error(`Directory not found: ${directoryPath}`);
    }
    const entries = await fs.readdir(directoryPath, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);
  }

  static async copyFile(
    sourcePath: string,
    destinationPath: string
  ): Promise<void> {
    if (!(await this.exists(sourcePath))) {
      throw new Error(`Source file not found: ${sourcePath}`);
    }
    await fs.copyFile(sourcePath, destinationPath);
  }

  static async moveFile(
    sourcePath: string,
    destinationPath: string
  ): Promise<void> {
    if (!(await this.exists(sourcePath))) {
      throw new Error(`Source file not found: ${sourcePath}`);
    }
    await fs.rename(sourcePath, destinationPath);
  }

  static async stat(filepath: string) {
    if (!(await this.exists(filepath))) {
      throw new Error(`File not found: ${filepath}`);
    }
    return await fs.stat(filepath);
  }

  static async getFileSize(filepath: string): Promise<number> {
    const stats = await this.stat(filepath);
    return stats.size;
  }
}
