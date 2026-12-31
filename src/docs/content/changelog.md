Current documented baseline across the OctoPad repositories (synced automatically by `scripts/sync-docs.mjs` into `src/docs/versions.json`):

| Component | Documented version | Commit / Tag | Details |
| :--- | :--- | :--- | :--- |
| **Desktop app (`octopad-rs`)** | `1.3.0` | `Cargo.toml` / `v*.*.*` | Tag-driven SemVer 2.0 release (`scripts/set_version.py`). |
| **Firmware (`octopad-firmware`)** | `2.11.0` | `v2.11.0` | Tag-driven signed release (`v2.11.0`). |
| **Protocol** | `proto=2` | `docs/protocol.md` | Line protocol with additive `CAPS:` handshake. |
| **Config schema** | `schemaVersion: 3` | `config.rs` | Shared with the earlier Python app. |

> [!NOTE]
> The sidebar version card also checks the GitHub Releases API live when reachable, so published release tags appear automatically.

## Signed release feeds

App and firmware updates use separate signed feeds so a compromised app release cannot sign firmware:

| Feed | Carries | Signing key ID |
| :--- | :--- | :--- |
| `octopad-rs/releases/latest/download/latest.json` | Windows installer, Linux `.deb`, Linux `.tar.gz` | `rust-app-2026` |
| `octopad-firmware/releases/latest/download/firmware.json` | Signed ESP32-C3 `.bin` image | `fw-2027` |

## Recent `octopad-rs` updates

- **Silent BLE reconnect and pairing controls (`v1.3.0`):** saves the pad's BLE address in `pad_ble_addr` (preferring it over the `pad_usb_serial` fallback), checks cached OS paired peripherals before scanning so the app reconnects when the pad stops advertising after HID connect, parses `pair=` and `PAIR:*` lines in `protocol` and `DeviceState`, and adds an **Enter Bluetooth pairing mode** / **Cancel pairing mode** button with chord guidance in **Settings > Pad**.

- **UI/UX overhaul, icon-first visual editor, and idle efficiency (`v1.2.0`):** reorganized the sidebar into four pages (**Buttons**, **Presets & Ideas**, **Integrations**, **Settings**), simplified the title bar into two clickable smart status pills (**Pad** and **HA** with full tooltip details), added quick Cheat Sheet and theme toggle buttons, refined Light and Dark mode palettes with live OS theme following, and redesigned the macropad canvas with icon-first category-colored keycaps (matte charcoal in Dark Mode, ceramic white in Light Mode). Replaced the stacked cards beneath the pad with a single slim utility bar (**Recipes**, **Cheat Sheet**, and **Guide** opening the Quick Start Guide modal), upgraded every action card into a 3-zone layout (header with `34 px` category-colored icon badge, separated form body using neutral segmented controls, soft-tinted chips, and chevron **More options** disclosures, plus a dedicated footer bar with **Test** and **Change**), aligned segmented toggles and soft chips across **Integrations**, **Settings**, and **Console**, added an unsaved changes bar, 8 one-click action recipes, and 2 new built-in presets (**Dual-Monitor & KVM** and **Creator & Automation**). Also switched the UI poll loop to adaptive idle intervals (`16 ms` active HUD, `50 ms` idle window, `150 ms` tray), capped console history, cleared removed header form widgets to keep CPU, GPU, and RAM usage low, and fixed an empty-button selection panic when opening the action picker.

- **New action kinds and Focus-or-Launch (`v1.2.0`, `18` action kinds):** added `monitor_brightness` (DDC/CI VCP `0x10` brightness and `0x12` contrast with Step, Set, Cycle, and All-monitors support), `open_url` (websites and safe app deep links), `http_request` (GET/POST/PUT/PATCH/DELETE with optional JSON/text body, custom headers, timeout, and secret redaction), and `clipboard_paste` (multiline/emoji clipboard paste with automatic clipboard restore and optional Enter). Updated `launch_app` to default to Focus or Launch (`focusIfRunning: true`), preferring open windows on the cursor's monitor and restoring minimized windows.

- **BLE reconnect leak and backoff fix (`v1.1.1`):** reused the BLE `Manager` across reconnect cycles to prevent Linux D-Bus Unix socket file-descriptor leaks, increased maximum reconnect backoff to 60 seconds, and capped consecutive failed `connect()` retries per cycle to reduce BlueZ daemon load.
- **Home Assistant service data, live state, and OS keyring:** added structured parameter fields and an advanced JSON editor for `home_assistant` service `data` (lights, fans, covers, climate, humidifiers, water heaters, media players, numbers, selects, text, remotes, TTS, and alarm panels), added live entity state indicators with detail readouts on key cards (refreshing every 15 seconds and 0.8 seconds after a service call), and moved the Home Assistant access token to Windows Credential Manager / Linux Secret Service via `keyring` with automatic migration and a plain-file fallback in `ha_config.json` when no keyring is available.
- **`1.0.0` versioning and naming cleanup:** switched to strict tag-driven SemVer 2.0 (`scripts/set_version.py`, separate `ci.yml` and `release.yml` workflows), renamed the executable from `octopad-app` to `octopad` (keeping a `/usr/bin/octopad-app` compatibility symlink on Linux), changed the default Windows install folder to `%LOCALAPPDATA%\Programs\OctoPad`, and refreshed the app and system tray icons.
- **Linux dock and overview icon fix:** set `app_id: Some("octopad")` in `WindowOptions`, aligned `StartupWMClass=octopad` in `octopad.desktop`, and refreshed icon/desktop caches on install so Wayland and X11 docks display the OctoPad icon.
- **On-screen HUD (`osd` and 2x4 cheat sheet):** added a minimalist icon-led OSD pill (236x44 px) for actions, host switches, presets, and errors, plus a compact 2x4 layer cheat-sheet overlay (464x196 px) with smooth enter/update/exit animations. Both follow the user's chosen screen position, remove decorative chrome, and never show raw `text` payloads. Triggered on layer switch, `Ctrl+/`, tray menu, or `octopad --cheat-sheet`. Settings are stored per machine in `ui.json` under `hud`. Linux uses Wayland layer-shell when supported, transparent XWayland GTK3 popup windows with crisp Cairo vector icons on GNOME Wayland (falling back to `notify-send -u normal` if XWayland is unavailable), and X11 popups; Windows uses topmost non-activating tool windows positioned within the visible workarea.
- **Linux CSD and window polish (`5c4e4ad`, `d74e2df`):** fixed title bar drag, double-click, and window menu on Linux CSD; added rounded Linux window corners.
- **DDC/CI monitor input switching (`d74e2df`, `65ef556`):** added `monitor_input` action (VCP `0x60`) with native Win32 `dxva2` and Linux `ddcutil` backends, plus machine-local auto-switching (`monitorAutoSwitch` in `ui.json`).
- **Linux `.deb` self-updates (`48c6119` / `m8-27`):** installed `.deb` builds update themselves via `pkexec apt-get install` after checksum and signature verification.
- **UI and editor improvements (`v0.1.80` to `v0.1.96`):**
  - Embedded icons and menus kept inside viewport bounds (`m8-26`).
  - Console and Updates moved into a tabbed Settings page (`m8-25`).
  - Layer-mismatch alert when the pad and window are on different layers (`m8-24`).
  - Keyboard navigation for selecting keys and pages (`m8-23`).
  - Copy, swap, and clear keys; open a trigger from its status dot (`m8-22`).
  - Press a key on the physical pad to locate it in the editor (`m8-21`).
  - Visual markers for actions that require the app running (`m8-20`).
  - Test an action directly from the editor and undo edits (`m8-19`).
  - Searchable action kind picker (`m8-18`) and empty starting rows (`m8-17`).
  - Press-to-record keyboard shortcuts (`m8-16`).
  - Safe unsaved-edit guards (`m8-15`), live press mirroring (`m8-14`), B1 lock (`m8-13`), automatic keymap sync (`m8-12`), and update notifications (`m8-11`).

## Recent `octopad-web` updates

- **Web Flasher and Live Hardware Tester:** added a floating Hardware Drawer on the landing page with two WebSerial tabs. **Web Flasher** uses `esptool-js` to flash the bundled verified ESP32-C3 merged image (`public/firmware/`) or a local `.bin` file without installing Python or Arduino tools. **Live Tester** mirrors physical `SINGLE`, `DOUBLE`, and `HOLD` events onto the 3D pad and provides quick controls for `INFO`, layer/host switching, pad rename, timings, `RESET`, `RESTART`, and a collapsible serial log.

## Recent `octopad-firmware` updates

- **`v2.11.0`:** hardened BLE security and added explicit button-combo pairing. Custom GATT `TX`/`RX` now require a bonded and encrypted link (`READ_ENC` / `WRITE_ENC`). Advertising follows a 3-state machine: empty slots stay silent, bonded slots advertise non-discoverably with scan and connect whitelisting for the active host only, and advertising stops completely while connected. Hold **B1 + B2** for **3 seconds** (or send `PAIR`) to clear only the active slot's bond and open a 60-second pairing window (LED pulses every 200 ms); press **B1** once (or send `PAIR:CANCEL`) to cancel; hold **B1 + B8** for **5 seconds** (or send `FORGET`) to clear all bonds and stay silent. Outside pairing mode, unencrypted links disconnect after 5 seconds and mismatched peers have their bond deleted.
- **Merged factory image support:** updated `scripts/build_firmware.sh`, `scripts/firmware_manifest.py`, and CI/release workflows to validate and trim `octopad.ino.merged.bin` into a compact `octopad-<version>-merged.bin` full-flash image (`0x0`) and record it under the optional `factory` field in `firmware.json`.
- **`v2.10.1` (`67e88f7`):** B1 is fixed as the pad's own control (single toggles layer, double blinks 1x for Host 1 or 2x for Host 2, hold switches host).
- **`v2.10.0` (`076cdd8`, `72dba70`, `66fbd72`):** added the `CAPS:` handshake, `padtype` capability for typing locked-session text/shortcuts over BLE HID, and `capson=` reporting with `|` separator in `INFO`. Stale grants drop on `WHO` or app disconnect.
- **`v2.9.3` (`8b4d309`, `9f7e45d`):** rotated firmware signing key to `fw-2027` and added tag-driven signed manifest release workflow.
- **`v2.8.0`:** introduced standalone HID mode with USB action table sync (`ACT2` / `ACTCLR` / `ACTSAVE`) and 8-second `PING` presence timeout.

## Keeping docs up to date

Every feature change in `octopad-rs` or `octopad-firmware` updates these docs in the same pass:

```sh
cd octopad-web
npm run docs:sync     # refresh src/docs/versions.json from sibling repos
npm run docs:check    # fail if versions, pinout, timings, or action kinds drifted
npm test              # validate markdown, links, zero em dashes, and coverage
npm run build         # build both / and /docs/
```

`npm run docs:check` compares `appVersion`, `appCommit`, `firmwareVersion`, `firmwareCommit`, `protocolVersion`, `configSchemaVersion`, `pinout`, `timings`, and `actionKinds` against the live sibling repositories so silent documentation drift is caught immediately.
