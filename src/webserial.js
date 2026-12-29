// WebSerial live client for OctoPad USB CDC (115200 8N1, newline framed).
import {
  BAUD_RATE,
  ESPRESSIF_VID,
  PING_INTERVAL_MS,
  createLineSplitter,
  parseLine,
} from './serial-protocol.js';

export function isWebSerialSupported() {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

export function createPadSerial({ onLog, onMessage, onDisconnect } = {}) {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { fatal: false });

  let port = null;
  let reader = null;
  let readTask = null;
  let pingTimer = null;
  let connected = false;
  let closing = false;
  let writeChain = Promise.resolve();
  let waiters = [];
  let onSerialDisconnect = null;

  const splitter = createLineSplitter((raw) => {
    const msg = parseLine(raw);
    if (msg.type === 'empty') return;
    onLog?.('rx', raw);
    for (let i = waiters.length - 1; i >= 0; i--) {
      const w = waiters[i];
      if (w.match(msg)) {
        waiters.splice(i, 1);
        clearTimeout(w.timer);
        w.resolve(msg);
      }
    }
    onMessage?.(msg);
  });

  function rejectWaiters(err) {
    const pending = waiters;
    waiters = [];
    for (const w of pending) {
      clearTimeout(w.timer);
      w.reject(err);
    }
  }

  function stopPing() {
    if (pingTimer !== null) {
      clearInterval(pingTimer);
      pingTimer = null;
    }
  }

  async function startReadLoop(activePort) {
    while (activePort.readable && !closing) {
      let localReader;
      try {
        localReader = activePort.readable.getReader();
        reader = localReader;
        while (!closing) {
          const { value, done } = await localReader.read();
          if (done) break;
          if (value) splitter.push(decoder.decode(value, { stream: true }));
        }
      } catch (err) {
        if (!closing) {
          onLog?.('sys', `Serial read error: ${err?.message || err}`);
        }
        break;
      } finally {
        if (reader === localReader) reader = null;
        try {
          localReader?.releaseLock();
        } catch {}
      }
    }
  }

  async function send(line, { silent = false } = {}) {
    if (!port || !port.writable) {
      throw new Error('Pad is not connected.');
    }
    const payload = encoder.encode(`${line}\n`);
    writeChain = writeChain.catch(() => {}).then(async () => {
      if (!port || !port.writable) {
        throw new Error('Pad is not connected.');
      }
      const writer = port.writable.getWriter();
      try {
        await writer.write(payload);
        if (!silent) onLog?.('tx', line);
      } finally {
        writer.releaseLock();
      }
    });
    return writeChain;
  }

  function request(line, { match, timeoutMs = 2500 } = {}) {
    return new Promise((resolve, reject) => {
      const waiter = {
        match,
        resolve,
        reject,
        timer: setTimeout(() => {
          const idx = waiters.indexOf(waiter);
          if (idx >= 0) waiters.splice(idx, 1);
          reject(new Error(`Timed out waiting for reply to ${line}.`));
        }, timeoutMs),
      };
      waiters.push(waiter);
      send(line).catch((err) => {
        const idx = waiters.indexOf(waiter);
        if (idx >= 0) {
          waiters.splice(idx, 1);
          clearTimeout(waiter.timer);
        }
        reject(err);
      });
    });
  }

  async function disconnect(reason = '') {
    if (closing) return;
    closing = true;
    const wasConnected = connected;
    connected = false;
    stopPing();
    rejectWaiters(new Error(reason || 'Disconnected from pad.'));

    if (onSerialDisconnect && isWebSerialSupported()) {
      navigator.serial.removeEventListener('disconnect', onSerialDisconnect);
      onSerialDisconnect = null;
    }

    const activeReader = reader;
    if (activeReader) {
      try {
        await activeReader.cancel();
      } catch {}
    }

    if (readTask) {
      await Promise.race([
        readTask.catch(() => {}),
        new Promise((r) => setTimeout(r, 400)),
      ]);
      readTask = null;
    }

    const activePort = port;
    port = null;
    if (activePort) {
      try {
        await activePort.close();
      } catch {}
    }

    splitter.reset();
    closing = false;
    if (wasConnected) {
      onDisconnect?.(reason);
    }
  }

  async function connect({ allPorts = false } = {}) {
    if (!isWebSerialSupported()) {
      throw new Error('WebSerial is not supported in this browser. Use desktop Chrome, Edge, or Brave.');
    }
    if (connected) {
      await disconnect();
    }

    const opts = allPorts ? {} : { filters: [{ usbVendorId: ESPRESSIF_VID }] };
    const selectedPort = await navigator.serial.requestPort(opts);

    try {
      await selectedPort.open({
        baudRate: BAUD_RATE,
        dataBits: 8,
        stopBits: 1,
        parity: 'none',
      });
    } catch (err) {
      throw new Error(
        `Could not open USB serial port (${err?.message || err}). Close the OctoPad desktop app or any serial monitor using this port, then try again.`
      );
    }

    port = selectedPort;
    closing = false;
    splitter.reset();

    onSerialDisconnect = (event) => {
      if (event.target === selectedPort) {
        disconnect('USB cable unplugged.');
      }
    };
    navigator.serial.addEventListener('disconnect', onSerialDisconnect);

    readTask = startReadLoop(selectedPort);

    let hello;
    try {
      hello = await request('WHO', {
        match: (msg) => msg.type === 'hello',
        timeoutMs: 2500,
      });
    } catch {
      await disconnect();
      throw new Error(
        'No OctoPad handshake received. Flash the firmware first, or close the desktop app if it is using the USB port.'
      );
    }

    connected = true;
    send('PING', { silent: true }).catch(() => {});
    pingTimer = setInterval(() => {
      if (!connected) return;
      send('PING', { silent: true }).catch(() => {});
    }, PING_INTERVAL_MS);

    let info = null;
    try {
      const reply = await request('INFO', {
        match: (msg) => msg.type === 'info',
        timeoutMs: 2500,
      });
      info = reply.info;
    } catch {
      // Old firmware may respond slowly right after connect; keep session alive.
    }

    return { hello, info };
  }

  return {
    connect,
    disconnect,
    send,
    request,
    isConnected: () => connected,
  };
}
