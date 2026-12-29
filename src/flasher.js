// Browser ESP32-C3 firmware flasher powered by esptool-js (lazy-loaded).
import { ESPRESSIF_VID, toHex } from './serial-protocol.js';

export async function loadBundledManifest() {
  const res = await fetch(`${import.meta.env.BASE_URL}firmware/manifest.json`, {
    cache: 'no-cache',
  });
  if (!res.ok) {
    throw new Error(`Could not load firmware manifest (HTTP ${res.status}).`);
  }
  return res.json();
}

export async function loadBundledFirmware(manifest) {
  const res = await fetch(`${import.meta.env.BASE_URL}firmware/${manifest.file}`, {
    cache: 'no-cache',
  });
  if (!res.ok) {
    throw new Error(`Could not download firmware image (HTTP ${res.status}).`);
  }
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  if (manifest.size && bytes.length !== manifest.size) {
    throw new Error(
      `Firmware size mismatch (expected ${manifest.size} bytes, got ${bytes.length} bytes).`
    );
  }
  if (manifest.sha256 && globalThis.crypto?.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', buf);
    const hex = toHex(new Uint8Array(digest));
    if (hex !== manifest.sha256.toLowerCase()) {
      throw new Error('Firmware checksum verification failed.');
    }
  }
  return bytes;
}

export async function flashEsp32C3({
  bytes,
  address = 0,
  eraseAll = false,
  allPorts = false,
  onProgress,
  onLog,
  onStage,
}) {
  if (typeof navigator === 'undefined' || !('serial' in navigator)) {
    throw new Error('WebSerial is not supported in this browser. Use desktop Chrome, Edge, or Brave.');
  }
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) {
    throw new Error('Firmware image is empty.');
  }

  onStage?.('Selecting USB serial port...');
  const port = await navigator.serial.requestPort(
    allPorts ? {} : { filters: [{ usbVendorId: ESPRESSIF_VID }] }
  );

  onStage?.('Loading flasher engine...');
  const { ESPLoader, Transport } = await import('esptool-js');

  const transport = new Transport(port, false);
  const terminal = {
    clean() {},
    writeLine(data) {
      onLog?.(String(data));
    },
    write(data) {
      const text = String(data).trim();
      if (text) onLog?.(text);
    },
  };

  const loader = new ESPLoader({
    transport,
    baudrate: 115200,
    romBaudrate: 115200,
    terminal,
    debugLogging: false,
  });

  try {
    onStage?.('Connecting to ESP32-C3 bootloader...');
    const chipName = await loader.main();
    const chip = String(chipName || '');
    onLog?.(`Detected chip: ${chip}`);

    if (!/esp32[-_ ]?c3/i.test(chip)) {
      throw new Error(
        `Connected board is "${chip}", not an ESP32-C3. Flashing stopped before writing.`
      );
    }

    onStage?.(eraseAll ? 'Erasing flash and writing firmware...' : 'Writing firmware...');
    onProgress?.(0, bytes.length);

    await loader.writeFlash({
      fileArray: [{ data: bytes, address }],
      flashSize: 'keep',
      flashMode: 'keep',
      flashFreq: 'keep',
      eraseAll,
      compress: true,
      reportProgress(_fileIndex, written, total) {
        onProgress?.(written, total || bytes.length);
      },
    });

    onProgress?.(bytes.length, bytes.length);
    onStage?.('Restarting pad...');
    try {
      await loader.after('hard_reset');
    } catch {
      // Native USB CDC disconnects immediately on ESP32-C3 hard reset.
      onLog?.('Board reset triggered (USB port disconnected as expected).');
    }

    onStage?.('Flash complete.');
    return { chip };
  } finally {
    try {
      await transport.disconnect();
    } catch {}
  }
}
