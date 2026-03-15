import { BrowserContext } from "patchright";
import { promises as fs } from "fs";
import path from "path";
import os from "os";

export interface SessionInfo {
  isLoggedIn: boolean;
  userEmail?: string;
  userName?: string;
  lastUpdated: string;
  zipCode?: string;
}

function getConfigDir(): string {
  return path.join(os.homedir(), ".strider", "angi");
}

export async function saveCookies(context: BrowserContext): Promise<void> {
  const dir = getConfigDir();
  await fs.mkdir(dir, { recursive: true });
  const cookies = await context.cookies();
  await fs.writeFile(
    path.join(dir, "cookies.json"),
    JSON.stringify(cookies, null, 2)
  );
}

export async function loadCookies(context: BrowserContext): Promise<boolean> {
  const cookiePath = path.join(getConfigDir(), "cookies.json");
  try {
    const raw = await fs.readFile(cookiePath, "utf-8");
    const cookies = JSON.parse(raw);
    await context.addCookies(cookies);
    return true;
  } catch {
    return false;
  }
}

export async function saveSessionInfo(info: SessionInfo): Promise<void> {
  const dir = getConfigDir();
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(
    path.join(dir, "session.json"),
    JSON.stringify(info, null, 2)
  );
}

export async function loadSessionInfo(): Promise<SessionInfo | null> {
  try {
    const raw = await fs.readFile(
      path.join(getConfigDir(), "session.json"),
      "utf-8"
    );
    return JSON.parse(raw) as SessionInfo;
  } catch {
    return null;
  }
}

export async function clearAuthData(): Promise<void> {
  const dir = getConfigDir();
  try {
    await fs.rm(path.join(dir, "cookies.json"));
  } catch {}
  try {
    await fs.rm(path.join(dir, "session.json"));
  } catch {}
}

export async function hasSavedCookies(): Promise<boolean> {
  try {
    await fs.access(path.join(getConfigDir(), "cookies.json"));
    return true;
  } catch {
    return false;
  }
}
