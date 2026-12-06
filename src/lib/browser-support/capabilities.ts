/**
 * Feature detection for the browser APIs this app depends on.
 *
 * Detection is based on API presence, never on user-agent sniffing, except
 * for the purely informational `isLikelyChromium` / `isMacOS` flags used to
 * tailor recommendation copy.
 */

export interface BrowserCapabilities {
  /** HTTPS or localhost. File System Access and service workers require it. */
  readonly secureContext: boolean;
  /** `window.showOpenFilePicker` — pick files and keep re-usable handles. */
  readonly openFilePicker: boolean;
  /** `window.showDirectoryPicker` — read the Takeout folder and choose a destination folder. */
  readonly directoryPicker: boolean;
  /** `FileSystemHandle.queryPermission/requestPermission`. */
  readonly handlePermissions: boolean;
  readonly indexedDb: boolean;
  /** Dedicated Web Workers — the folder scan runs off the UI thread. */
  readonly webWorker: boolean;
  readonly serviceWorker: boolean;
  /** Native `DecompressionStream('deflate-raw')`. Only needed for ZIP input, which is currently dormant. */
  readonly deflateRawStream: boolean;
  readonly isLikelyChromium: boolean;
  readonly isMacOS: boolean;
}

/** The minimal slice of `window`/`navigator` used for detection, so tests can pass fakes. */
export interface CapabilityEnvironment {
  readonly isSecureContext?: boolean;
  readonly showOpenFilePicker?: unknown;
  readonly showDirectoryPicker?: unknown;
  readonly FileSystemHandle?: { prototype: object };
  readonly indexedDB?: unknown;
  readonly Worker?: unknown;
  readonly DecompressionStream?: new (format: CompressionFormat) => unknown;
  readonly navigator?: {
    readonly serviceWorker?: unknown;
    readonly userAgent?: string;
    readonly userAgentData?: { readonly brands?: readonly { readonly brand: string }[]; readonly platform?: string };
  };
}

function supportsDeflateRaw(env: CapabilityEnvironment): boolean {
  if (typeof env.DecompressionStream !== 'function') return false;
  try {
    new env.DecompressionStream('deflate-raw');
    return true;
  } catch {
    return false;
  }
}

export function detectCapabilities(env: CapabilityEnvironment): BrowserCapabilities {
  const nav = env.navigator;
  const uaData = nav?.userAgentData;
  const ua = nav?.userAgent ?? '';
  const handleProto = env.FileSystemHandle?.prototype;

  return {
    secureContext: env.isSecureContext === true,
    openFilePicker: typeof env.showOpenFilePicker === 'function',
    directoryPicker: typeof env.showDirectoryPicker === 'function',
    handlePermissions:
      handleProto !== undefined && 'queryPermission' in handleProto && 'requestPermission' in handleProto,
    indexedDb: env.indexedDB !== undefined && env.indexedDB !== null,
    webWorker: typeof env.Worker === 'function',
    serviceWorker: nav?.serviceWorker !== undefined,
    deflateRawStream: supportsDeflateRaw(env),
    isLikelyChromium: uaData?.brands?.some((b) => b.brand === 'Chromium') ?? /Chrome\//.test(ua),
    isMacOS: uaData?.platform === 'macOS' || /Mac OS X|Macintosh/.test(ua),
  };
}

/** True when every API required by the core backup workflow is available. */
export function supportsBackupWorkflow(c: BrowserCapabilities): boolean {
  return c.secureContext && c.directoryPicker && c.handlePermissions && c.indexedDb && c.webWorker;
}

export type CapabilityKey = keyof Omit<BrowserCapabilities, 'isLikelyChromium' | 'isMacOS'>;

export interface CapabilityDescription {
  readonly key: CapabilityKey;
  readonly label: string;
  readonly purpose: string;
  readonly required: boolean;
}

/**
 * Human-readable descriptions, in display order. `openFilePicker` and
 * `deflateRawStream` are still detected but not listed: they only matter for
 * ZIP input, which is dormant since Phase 02 switched to extracted folders.
 */
export const CAPABILITY_DESCRIPTIONS: readonly CapabilityDescription[] = [
  { key: 'secureContext', label: 'Secure context', purpose: 'Required for local file access', required: true },
  { key: 'directoryPicker', label: 'Folder access', purpose: 'Read your Takeout folder and use a destination folder', required: true },
  { key: 'handlePermissions', label: 'Folder permissions', purpose: 'Remember and re-confirm folder access', required: true },
  { key: 'indexedDb', label: 'IndexedDB', purpose: 'Store settings, scan results and history on this device', required: true },
  { key: 'webWorker', label: 'Background processing', purpose: 'Scan large folders without freezing the page', required: true },
  { key: 'serviceWorker', label: 'Service worker', purpose: 'Install the app and open it offline', required: false },
];

let cached: BrowserCapabilities | null = null;

/** Capabilities of the current browser. Computed once; they do not change at runtime. */
export function getBrowserCapabilities(): BrowserCapabilities {
  cached ??= detectCapabilities(window);
  return cached;
}
