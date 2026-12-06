import { describe, expect, it } from 'vitest';
import { detectCapabilities, supportsBackupWorkflow, type CapabilityEnvironment } from './capabilities';

/** Minimal stand-in: constructs only for the format the app needs. */
const FakeDecompressionStream = function (this: unknown, format: CompressionFormat) {
  if (format !== 'deflate-raw') throw new TypeError('unsupported');
} as unknown as new (format: CompressionFormat) => unknown;

const chromeOnMac: CapabilityEnvironment = {
  isSecureContext: true,
  showOpenFilePicker: () => undefined,
  showDirectoryPicker: () => undefined,
  FileSystemHandle: { prototype: { queryPermission() {}, requestPermission() {} } },
  indexedDB: {},
  Worker: function Worker() {},
  DecompressionStream: FakeDecompressionStream,
  navigator: {
    serviceWorker: {},
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/142.0 Safari/537.36',
    userAgentData: { brands: [{ brand: 'Chromium' }, { brand: 'Google Chrome' }], platform: 'macOS' },
  },
};

const safariOnMac: CapabilityEnvironment = {
  isSecureContext: true,
  FileSystemHandle: { prototype: {} }, // OPFS-only handles, no permission methods
  indexedDB: {},
  DecompressionStream: FakeDecompressionStream,
  navigator: {
    serviceWorker: {},
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15',
  },
};

describe('detectCapabilities', () => {
  it('detects full support in Chrome on macOS', () => {
    const caps = detectCapabilities(chromeOnMac);
    expect(caps).toMatchObject({
      secureContext: true,
      openFilePicker: true,
      directoryPicker: true,
      handlePermissions: true,
      indexedDb: true,
      webWorker: true,
      serviceWorker: true,
      deflateRawStream: true,
      isLikelyChromium: true,
      isMacOS: true,
    });
    expect(supportsBackupWorkflow(caps)).toBe(true);
  });

  it('detects missing File System Access in Safari', () => {
    const caps = detectCapabilities(safariOnMac);
    expect(caps.directoryPicker).toBe(false);
    expect(caps.openFilePicker).toBe(false);
    expect(caps.handlePermissions).toBe(false);
    expect(caps.isLikelyChromium).toBe(false);
    expect(caps.isMacOS).toBe(true);
    expect(supportsBackupWorkflow(caps)).toBe(false);
  });

  it('requires a secure context', () => {
    const caps = detectCapabilities({ ...chromeOnMac, isSecureContext: false });
    expect(supportsBackupWorkflow(caps)).toBe(false);
  });

  it('requires Web Workers for scanning', () => {
    const caps = detectCapabilities({ ...chromeOnMac, Worker: undefined });
    expect(caps.webWorker).toBe(false);
    expect(supportsBackupWorkflow(caps)).toBe(false);
  });

  it('handles an empty environment without throwing', () => {
    const caps = detectCapabilities({});
    expect(Object.values(caps).every((v) => v === false)).toBe(true);
  });
});
