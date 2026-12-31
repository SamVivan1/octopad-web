The firmware lives in [octopad-firmware](https://github.com/SamVivan1/octopad-firmware) and targets the ESP32-C3 with `arduino-cli` and `NimBLE-Arduino`.

## Repository layout

| Path | Contents |
| :--- | :--- |
| `octopad/octopad.ino` | Main Arduino sketch: GPIO debounce, trigger state machine, USB CDC + BLE services, NVS persistence, standalone HID replay. |
| `octopad/ota.cpp`, `octopad/ota.h` | Signed BLE OTA updater with double-buffered writer task and rollback confirmation. |
| `octopad/ota_version.h` | Semver validation and downgrade comparison helper (tested on host). |
| `octopad/firmware_version.h` | Current version macro (`FIRMWARE_VERSION`). |
| `octopad/firmware_public_key.h` | Embedded DER public key (`fw-2027`) used to verify OTA firmware signatures. |
| `scripts/build_firmware.sh` | Compiles (and optionally uploads) the sketch with pinned core and library versions. |
| `scripts/firmware_manifest.py` | Generates and verifies `firmware.json` and `firmware.json.sig`. |
| `scripts/set_version.py` | Synchronizes `VERSION` into `octopad/firmware_version.h`. |
| `scripts/gen_signing_keys.py` | Key generation utility for offline signing keys. |
| `vectors/padtype.vec` | Contract test vectors for the `padtype` capability. |
| `tests/` | Host-side pytest tests for manifest signing and key tooling. |

## Build and flash

`scripts/build_firmware.sh` pins the build toolchain:

- **Board FQBN:** `esp32:esp32:esp32c3:CDCOnBoot=cdc`
- **ESP32 Arduino core:** `3.3.5`
- **NimBLE-Arduino:** `2.5.2`

```sh
scripts/build_firmware.sh                        # compile build/octopad.ino.bin and build/octopad.ino.factory.bin
scripts/build_firmware.sh --upload               # compile and flash auto-detected port
scripts/build_firmware.sh --upload --port /dev/ttyACM0
```

Each build produces both `build/octopad.ino.bin` (app-only image used for BLE OTA updates) and `build/octopad.ino.factory.bin` (trimmed full merged image starting at `0x0`, including bootloader and partition table). Release builds also publish `octopad-<version>-merged.bin` and record it under the optional `factory` entry in `firmware.json`.

> [!WARNING]
> Never flash or write to a serial port that has not answered `WHO` with `HELLO:OCTOPAD:...`. Other ESP32-C3 boards share the Espressif USB vendor ID (`0x303A`). If you flash while the desktop app is open, release the USB port from the tray menu first.

## Browser Web Flasher

The landing page at `octopad.samvivan.my.id` includes a built-in WebSerial firmware flasher powered by `esptool-js`, so new builders can flash a blank ESP32-C3 SuperMini without installing Python, `esptool`, or the Arduino IDE.

- Open the **Flash & Test** button in the top bar (or the bottom-right dock) and switch to **Web Flasher**.
- Use the bundled official firmware (verified against its SHA-256 checksum in `public/firmware/manifest.json`) or choose a local `.bin` file.
- Local merged images flash at `0x0`; app-only images are detected automatically and flash at `0x10000`.
- Leave **Erase all flash before writing** unchecked to preserve your pad name, timing values, and Bluetooth bonds. Check it only for a clean factory wipe.
- WebSerial requires desktop Chrome, Edge, or Brave over HTTPS or `localhost`. If a blank board does not enter download mode automatically, hold **BOOT**, tap **RESET**, release **BOOT**, and flash again.

## Live Hardware Tester

The **Live Tester** tab connects to an OctoPad over USB WebSerial (`115200 8N1`), checks the `WHO` handshake, and sends `PING` every 4 seconds so the pad stays in live app mode (`app=1`).

- Physical `SINGLE`, `DOUBLE`, and `HOLD` events light up the matching key on the 3D pad and in the compact 2x4 mirror inside the drawer.
- Quick controls let you inspect `INFO`, switch layers (`MODE:DESKTOP` / `MODE:HA`), switch host slots (`HOST:1` / `HOST:2`), rename the pad (`NAME:`), adjust debounce/click/hold timings (`TIMING:`), restore defaults (`RESET`), or restart the board (`RESTART`) without installing the desktop app.
- A collapsible read-only serial log shows the last 40 TX/RX lines for quick diagnostics.

## Button 1 pad control

Starting in firmware **2.10.1**, **B1** (`GPIO 20`) is reserved by the firmware and ignores the standalone action table:

| Trigger on B1 | Firmware behavior |
| :--- | :--- |
| **Single click** | Toggles between Desktop Mode and Home Assistant Mode. Reported to the app so the window follows. |
| **Double click** | Blinks the status LED once for Host 1 or twice for Host 2. Nothing is reported over USB/BLE. |
| **Hold** | Switches to the next host slot (`HOST:NEXT`). |

## Bluetooth pairing and security (2.11.0+)

Starting in firmware **2.11.0**, the pad keeps its Bluetooth radio quiet outside intentional pairing:

| State | Advertising behavior |
| :--- | :--- |
| **Empty slot (idle)** | Radio silent. The pad never broadcasts pairing advertisements on boot or after switching to an empty slot. |
| **Bonded slot (idle)** | Non-discoverable (`BLE_GAP_DISC_MODE_NON`) with both scan-request and connection whitelisting for the active host slot only. |
| **Connected** | Advertising stopped completely. |
| **Pairing mode (60 s)** | General discoverable and unfiltered until one new host bonds or 60 seconds elapse. The LED pulses every 200 ms. |

Physical chords (detected before the normal hold timeout so neither key triggers its macro):

| Chord | Behavior |
| :--- | :--- |
| **B1 + B2** held **3 s** | Clears only the active slot's bond (preserving the other slot) and opens a 60-second pairing window (`PAIR:ON:<slot>`). |
| **B1** single click (while pairing) | Cancels pairing mode early (`PAIR:CANCELLED`). |
| **B1 + B8** held **5 s** | Deletes all BLE bonds and both host slots (`FORGET:OK`), blinks 4 times, and keeps the radio silent. |

Custom GATT `TX` (`READ_ENC`) and `RX` (`WRITE_ENC`) characteristics require a bonded and encrypted link. Outside pairing mode, connections that fail to encrypt within **5 seconds** are disconnected, and any peer that does not match the active slot has its bond deleted and is disconnected.

## Timing engine

Debounce, click timeout, and hold timeout run on the pad and persist in NVS:

| Parameter | Default | Bounds |
| :--- | :---: | :---: |
| Debounce | 25 ms | 0 to 200 ms |
| Click timeout | 250 ms | 50 to 2000 ms |
| Hold timeout | 450 ms | 100 to 3000 ms |

## Standalone HID mode

Available in firmware **2.8.0 and newer**. When the desktop app is closed or stops sending `PING` for **8 seconds** (`APP_PING_TIMEOUT_MS = 8000`, `app=0` in `INFO`), the pad replays its stored action table over its built-in Bluetooth LE HID keyboard and consumer-control reports.

| Action | Standalone support |
| :--- | :---: |
| Keyboard shortcuts | Yes |
| Volume up/down/mute and media keys | Yes |
| Lock screen, open terminal, screenshot | Yes |
| Text (ASCII, up to 64 bytes) | Yes |
| Home Assistant service calls and webhooks | No (5 LED blinks) |
| Launch application, audio output, monitor input, scripts | No (5 LED blinks) |
| Multi-step sequences and mic mute | No (5 LED blinks) |

Important constraints:

- Standalone text typing assumes the **US keyboard layout**.
- The action table syncs over **USB** using `ACTCLR:<host>`, `ACT2:...`, and `ACTSAVE`, because BLE writes are too small for the full table.
- Sync writes into a `stagingActions` buffer and only commits to `activeActions` and NVS on `ACTSAVE`, so an unplugged cable mid-sync leaves your previous keymap intact.
- Standalone mode is verified on Windows; the Linux path has not been hardware-tested yet.

## The `padtype` capability

Added in firmware **2.10.0**. On a locked Windows session, the secure desktop ignores synthetic keystrokes (`SendInput`) sent by the desktop app, so a password or unlock shortcut fails if typed by the app.

With the opt-in `padtype` capability enabled for the active connection via `CAPS:padtype`:

1. When a press maps to a stored `text` (`type 1`) or `shortcut` (`type 2`) action and the host's BLE HID link is up (`hid=1`), the pad types the action itself over Bluetooth HID.
2. The pad reports the event with a `(PAD)` suffix so the desktop app skips executing it a second time:

```text
[DESKTOP] Button 1 -> HOLD (PAD)
```

3. If `hid=0` or the capability is not granted, the event is sent unmarked and the app runs it as usual.
4. Any grant ends automatically when the app disconnects, when any app sends `WHO`, or when the pad reboots.

> [!WARNING]
> Text actions synced to the pad are stored in flash as hex and are **not encrypted** (maximum 64 ASCII bytes per slot). Anyone with physical access to the pad can read stored text from flash.

## Signed OTA updates

`octopad/ota.cpp` implements signed over-the-air firmware updates over Bluetooth LE using ESP-IDF dual OTA partitions.

### Security properties

- **Bonding and encryption required:** BLE OTA characteristics reject writes unless the connection is bonded and encrypted (`ERR:AUTH`). Only the connection that called `BEGIN` may send chunks.
- **Cryptographic verification:** the pad computes SHA-256 over `"<version>\n<image>"` and verifies the signature against the embedded `FIRMWARE_PUBLIC_KEY_DER` (`fw-2027`) before switching the boot partition (`ERR:SIG` on mismatch).
- **Downgrade protection:** compares the incoming version against both `FIRMWARE_VERSION` and `min_version` stored in the `otameta` NVS namespace (`ERR:VERSION`).
- **Automatic rollback:** `verifyRollbackLater()` leaves a newly booted image in `ESP_OTA_IMG_PENDING_VERIFY` state. Only after staying alive for **3 seconds** in `ota::loop()` does the firmware call `esp_ota_mark_app_valid_cancel_rollback()` and advance `min_version`. If the new image crashes early, the bootloader rolls back automatically.

### BLE OTA service and flow

| Role | UUID | Properties |
| :--- | :--- | :--- |
| OTA Service | `6f63746f-7061-4430-8001-000000000006` | GATT service |
| OTA Control | `6f63746f-7061-4430-8001-000000000004` | Read/Write (encrypted) |
| OTA Data | `6f63746f-7061-4430-8001-000000000005` | Write (encrypted) |

Control commands:

- `MTU`: returns `MTU:<bytes>`.
- `BEGIN <size> <sha256-hex> <version> <keyId> <sig-base64>`: validates request, initializes sequential flash write, replies `READY` (or `ERR:BUSY`, `ERR:BADREQ`, `ERR:VERSION`, `ERR:SIZE`, `ERR:FLASH`).
- Stream raw firmware bytes to **OTA Data**. A dedicated writer task flushes 4096-byte sectors from two alternating buffers and updates control status to `RECV:<bytes>`.
- `END`: verifies exact size, image validity, signature, switches boot partition, replies `OK`, waits 500 ms, and reboots.
- `ABORT`: cancels the session and returns `ABORTED`.
- **Timeouts:** idle sessions abort after **30 seconds** (`ERR:TIMEOUT`); dropped links abort with `ERR:LINK`.

> [!NOTE]
> Pads running firmware **2.8.0 or older** must be updated over USB (`esptool`) once before they can receive BLE OTA updates. BLE OTA hardware upgrades have been verified from 2.9.0 to 2.9.2.
