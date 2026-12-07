import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const STORAGE_CREDS_KEY = "moje_finance_supabase_creds_v1";

export type SupabaseCredentialSource = "custom" | "env" | "none";

export interface SupabaseCredentialsConfig {
  url: string;
  anonKey: string;
  source: SupabaseCredentialSource;
  envConfigured: boolean;
  envUrl: string;
}

const envSupabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
const envSupabaseAnonKey = (
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ""
).trim();

function isValidSupabasePair(url: string, anonKey: string): boolean {
  return Boolean(
    url &&
      anonKey &&
      /^https?:\/\//i.test(url) &&
      !url.includes("your-project-id") &&
      !anonKey.includes("your-anon-public-key")
  );
}

export function isEnvSupabaseConfigured(): boolean {
  return isValidSupabasePair(envSupabaseUrl, envSupabaseAnonKey);
}

export function readCustomSupabaseCredentials(): {
  url: string;
  anonKey: string;
} | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_CREDS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { url?: unknown; anonKey?: unknown };
    const url = typeof parsed.url === "string" ? parsed.url.trim() : "";
    const anonKey =
      typeof parsed.anonKey === "string" ? parsed.anonKey.trim() : "";
    if (!url && !anonKey) return null;
    return { url, anonKey };
  } catch {
    return null;
  }
}

export function getActiveSupabaseConfig(): SupabaseCredentialsConfig {
  const envConfigured = isEnvSupabaseConfigured();
  const custom = readCustomSupabaseCredentials();

  if (custom && isValidSupabasePair(custom.url, custom.anonKey)) {
    return {
      url: custom.url,
      anonKey: custom.anonKey,
      source: "custom",
      envConfigured,
      envUrl: envConfigured ? envSupabaseUrl : "",
    };
  }

  if (envConfigured) {
    return {
      url: envSupabaseUrl,
      anonKey: envSupabaseAnonKey,
      source: "env",
      envConfigured: true,
      envUrl: envSupabaseUrl,
    };
  }

  return {
    url: custom?.url ?? "",
    anonKey: custom?.anonKey ?? "",
    source: "none",
    envConfigured: false,
    envUrl: "",
  };
}

let cachedClient: SupabaseClient | null = null;
let cachedClientKey = "";

export function saveCustomSupabaseCredentials(
  url: string,
  anonKey: string
): SupabaseCredentialsConfig {
  const cleanUrl = url.trim().replace(/\/+$/, "");
  const cleanKey = anonKey.trim();

  if (typeof window !== "undefined") {
    if (cleanUrl && cleanKey) {
      window.localStorage.setItem(
        STORAGE_CREDS_KEY,
        JSON.stringify({ url: cleanUrl, anonKey: cleanKey })
      );
    } else {
      window.localStorage.removeItem(STORAGE_CREDS_KEY);
    }
  }

  cachedClient = null;
  cachedClientKey = "";
  return getActiveSupabaseConfig();
}

export function clearCustomSupabaseCredentials(): SupabaseCredentialsConfig {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(STORAGE_CREDS_KEY);
  }
  cachedClient = null;
  cachedClientKey = "";
  return getActiveSupabaseConfig();
}

export function isSupabaseAvailable(): boolean {
  return getActiveSupabaseConfig().source !== "none";
}

export function getSupabaseClient(): SupabaseClient | null {
  const cfg = getActiveSupabaseConfig();
  if (cfg.source === "none") return null;

  const key = `${cfg.url}|${cfg.anonKey}`;
  if (!cachedClient || cachedClientKey !== key) {
    cachedClient = createClient(cfg.url, cfg.anonKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
    cachedClientKey = key;
  }

  return cachedClient;
}

/**
 * Normalizes a Room Code + PIN into a single deterministic room_code key.
 * Both code and PIN must match across iPhone and iPad to join the same room.
 */
export function buildRoomKey(code: string, pin: string): string {
  const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9-]/g, "");
  const cleanPin = pin.trim().replace(/[^A-Z0-9]/gi, "");
  return `${cleanCode}#${cleanPin}`;
}

export function generateRoomPairing(): { code: string; pin: string } {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const prefix =
    letters[Math.floor(Math.random() * letters.length)] +
    letters[Math.floor(Math.random() * letters.length)] +
    letters[Math.floor(Math.random() * letters.length)];
  const num = Math.floor(1000 + Math.random() * 9000);
  const pin = String(Math.floor(1000 + Math.random() * 9000));
  return {
    code: `${prefix}-${num}`,
    pin,
  };
}

/**
 * Builds a shareable pairing URL so tapping it on iPad/iPhone opens the app
 * with the Profile Sync ID and PIN ready to pair.
 */
export function buildPairingShareUrl(code: string, pin: string): string {
  if (typeof window === "undefined") return "";
  const url = new URL(window.location.origin);
  url.searchParams.set("profile", code.trim().toUpperCase());
  url.searchParams.set("pin", pin.trim());
  return url.toString();
}
