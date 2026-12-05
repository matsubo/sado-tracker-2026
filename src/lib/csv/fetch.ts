import { DEFAULT_SITE_URL, EDITION_YEAR } from "@/config/site";
import { decodeExport } from "@/lib/csv/decode";
import { BIB_HEADERS } from "@/lib/csv/headers";
import { parseCsv } from "@/lib/csv/parse";
import { logger, logOnce } from "@/lib/runtime/logger";

class CsvFetchError extends Error {
  constructor(
    message: string,
    readonly url: string,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = "CsvFetchError";
  }
}

const TIMEOUT_MS = 20_000;
const RETRY_DELAY_MS = 2_000;

/** Whether the body starts with the export's header row (a bib column). */
function isExport(buffer: ArrayBuffer): boolean {
  const bytes = new Uint8Array(buffer);
  const end = bytes.indexOf(0x0a);
  const header = parseCsv(decodeExport(end < 0 ? bytes : bytes.subarray(0, end)))[0] ?? [];
  return header.some((cell) => BIB_HEADERS.includes(cell.trim()));
}

async function once(url: string, timeoutMs: number): Promise<ArrayBuffer> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { "user-agent": `sado-tracker-${EDITION_YEAR} (+${DEFAULT_SITE_URL})` },
    cache: "no-store",
  });
  const buffer = await response.arrayBuffer();
  // By 2026-12-02 the timing site answers HTTP 500 with the complete export,
  // so the body decides, not the status.
  if (!response.ok && !isExport(buffer)) {
    throw new CsvFetchError(`Result export returned HTTP ${response.status}`, url);
  }
  if (buffer.byteLength === 0) {
    throw new CsvFetchError("Result export returned an empty body", url);
  }
  if (!response.ok) {
    logOnce(`export-status:${response.status}`, "Result export came with an error status", {
      url,
      status: response.status,
    });
  }
  return buffer;
}

interface FetchOptions {
  readonly timeoutMs?: number;
  readonly retryDelayMs?: number;
}

/** Fetch the result export, retrying once before giving up. */
export async function fetchCsv(url: string, options: FetchOptions = {}): Promise<ArrayBuffer> {
  const timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
  try {
    return await once(url, timeoutMs);
  } catch (error) {
    logger.warn("Result export fetch failed, retrying", { url, error: String(error) });
    await new Promise((resolve) => setTimeout(resolve, options.retryDelayMs ?? RETRY_DELAY_MS));
    try {
      return await once(url, timeoutMs);
    } catch (retryError) {
      throw new CsvFetchError("Result export fetch failed twice", url, retryError);
    }
  }
}
