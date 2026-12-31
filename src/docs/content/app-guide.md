The desktop app (`octopad-rs`) is built with Rust and GPUI. It mirrors live key presses from the pad, manages both layers and host slots, runs desktop and Home Assistant actions, and updates both itself and the pad firmware.

## Pages and keyboard shortcuts

The sidebar switches between four top-level pages (`Ctrl+1` to `Ctrl+4`):

- **Buttons** (`Ctrl+1`): select keys (opens directly on editable B2), switch between Desktop and Home Assistant layers, edit single/double/hold triggers, and test actions. Keycaps are icon-first with category-colored icon tiles, a single concise label, and adaptive surfaces (matte charcoal in Dark Mode, ceramic white in Light Mode); full action details stay in hover tooltips and the inspector. Below the pad sits a single slim utility bar with the trigger legend and compact **Recipes**, **Cheat Sheet**, and **Guide** buttons (opening the Quick Start Guide dialog).
- **Presets & Ideas** (`Ctrl+2`): drop 1-click action recipes (with category-colored icons) onto the selected key, apply built-in keymap presets (5 total), save custom presets, and import/export JSON profiles.
- **Integrations** (`Ctrl+3`): dedicated tabs for **Monitor & Display** (DDC/CI input, brightness, contrast, and USB switcher auto-switch) and **Home Assistant**.
- **Settings** (`Ctrl+4`): focused tabs for **General** (appearance following your OS theme by default, on-screen HUD, and Quick Start Guide launcher), **Pad** (connection, timings, host slot), **Updates**, and **Console**.

Key header and workflow features:

- **Clickable smart status pills:** the title bar shows two compact status pills. Click the **Pad** pill (`Pad Offline`, `USB`, `Bluetooth`, or `USB + BT` with optional host tag) to jump to Pad connection settings, or click **HA** to open **Integrations > Home Assistant**. Full USB/BT/input-policy/entity details appear in hover tooltips.
- **Quick controls:** open the **Cheat Sheet** (`Ctrl+/`) from the title bar or switch Light/Dark mode from the sidebar footer.
- **Unsaved changes bar:** appears across the bottom whenever edits are unsaved, with **Undo** and **Save & Sync**.
- **Press to locate:** pressing a key on the physical pad selects and lights it up in the editor.
- **Layer indicator:** if the physical pad is on a different layer than the one you are viewing, the app alerts you instead of silently showing the wrong layer.
- **Copy, swap, and clear:** drag keys to swap them, right-click to copy/paste/clear, and click a trigger dot to jump directly to that trigger.
- **Visual-first action editor:** selecting a button with a single action opens its form immediately, displaying a category-colored icon badge, compact **Test** and **Change** buttons, and progressive disclosure (**More options...** hides secondary fields like monitor target and custom numeric inputs). Use **Add another action (macro)** to chain multiple steps.
- **App-required badges:** actions that cannot run in standalone mode display a compact inline **App** pill in the inspector header with details in the tooltip.
- **Adaptive idle polling:** the app backs off its UI poll loop when idle or hidden to the system tray and follows OS light/dark theme changes live when set to **System**.

## On-screen HUD

OctoPad can display two lightweight overlays while you work, even when the main window is minimized to the tray:

- **Action & status OSD:** a minimalist floating pill (236x44 px) at your chosen screen position with a semantic icon, a single sentence-case status line, and a quiet key hint (`B4`, `B4 2x`, `B4` hold) only when triggered by a pad key. Rapid actions replace the pill immediately with a subtle settle pulse and reset its timer (identical consecutive presses show a quiet repeat count like `x2`, `x3`). Slides and fades smoothly in and out. Raw `text` action payloads are never shown (they appear as `Text typed` or the key label).
- **Quick 2x4 cheat sheet:** a compact tactile keycap grid (464x196 px) placed at your chosen screen position with the OctoPad mark, layer name, action icons for each key, dimmed slots for unbound keys, and smooth enter/exit motion. It opens automatically for a few seconds when the pad switches layers (if enabled), and raw `text` payloads are shown only as `Text`.

Controls:

- Press **`Ctrl+/`** inside the OctoPad window, or pick **Show Cheat Sheet (`Ctrl+/`)** in the **Menu** dropdown.
- Choose **Show cheat sheet** from the system tray menu.
- Run **`octopad --cheat-sheet`** from an OS global keyboard shortcut to toggle the cheat sheet on the running instance.
- Configure toggles, screen position (six corners/edges), durations, and preview buttons in **Settings > General > On-screen HUD**.

Platform notes:

- On **Linux Wayland** compositors that support `zwlr_layer_shell_v1`, overlays render on the compositor overlay layer. On compositors without layer-shell (such as GNOME Wayland), overlays render as transparent XWayland GTK3 popup windows (`WindowType::Popup`) at the exact chosen corner inside the primary monitor workarea, without stealing focus even when the main window is closed to the tray. If XWayland (`DISPLAY`) is unavailable, background OSD pills fall back to `notify-send` (`-u normal`).
- On **Linux X11**, overlays use notification popup windows.
- On **Windows**, overlays use topmost non-activating tool windows (`WS_EX_TOPMOST`, `WS_EX_NOACTIVATE`, `WS_EX_TOOLWINDOW`), and the OSD pill is click-through (`WS_EX_TRANSPARENT`).

All HUD preferences are stored per machine under the `hud` key in **`ui.json`**, never in the shared `config.json`.

## Profiles and presets

- **Save:** persists your changes to `config.json` and syncs the action table to the pad over USB if connected.
- **Save as preset:** stores the active profile in `presets/<slug>.json`.
- **Built-in presets:**
  1. `Default (Desktop and Native HA)`: system actions on B2 to B7, shortcuts on B8, empty HA slots.
  2. `Windows Productivity`: terminal, screenshot, lock screen, and VS Code launcher (Focus or Launch).
  3. `Media and Streaming`: play/pause, volume, and mute controls.
  4. `Dual-Monitor & KVM`: brightness day/night toggle, brightness/contrast steps, monitor input switch, and audio output switcher.
  5. `Creator & Automation`: mute mic, play/pause, Obsidian deep link, VS Code Focus or Launch, clipboard paste snippet, HTTP webhook, and brightness toggle.
- **Import / Export:** uses native file dialogs and matches the JSON schema of the earlier Python app. The machine-local `hostSlot` is never overwritten by an import or preset.

## Input link policies

In **Settings > Pad**, choose which transport is allowed to trigger actions:

| Policy | Behavior |
| :--- | :--- |
| **Auto** | Uses USB when connected and falls back to Bluetooth when unplugged. |
| **Wired** | Runs presses received over USB serial only. |
| **Bluetooth** | Runs presses received over BLE only. |

Because the pad can be reachable over both links at once, `LinkManager` drops duplicate presses arriving on the second link within a **300 ms** window so a single tap never fires twice.

## Two computers (Host 1 and Host 2)

The pad stores two complete keymaps in flash, one per paired computer. Editing a key on Linux never overwrites the Windows keymap.

1. Pair the first computer: hold **B1 + B2** for **3 seconds** on the pad (or click **Enter Bluetooth pairing mode** in **Settings > Pad** over USB) to open a 60-second pairing window, pair in OS Bluetooth settings, and confirm its slot is **Host 1**.
2. Hold **B1** on the pad to switch to **Host 2**. Empty slots stay silent until you start pairing mode.
3. Hold **B1 + B2** for **3 seconds** on **Host 2**, pair the second computer, set its app to **Host 2**, and sync.
4. Hold **B1** (or trigger a `host_switch` action on another key) to switch computers. The inactive computer keeps its bond but drops its live link until you switch back.
5. Hold **B1 + B8** for **5 seconds** on the pad (or run `FORGET` in **Settings > Console**) to clear all bonds and both host slots when you want to re-pair from scratch.

Outside pairing mode, empty slots never advertise, bonded slots advertise non-discoverably with scan and connect whitelisting for the active host only, and advertising stops completely while connected. Only a bonded, encrypted peer may claim a slot or access the custom GATT service.

## Configuration folder

Settings live in one folder shared with the earlier Python app:

| Platform | Path |
| :--- | :--- |
| Windows | `%APPDATA%\OctoPad` |
| Linux | `~/.config/octopad` |

| File | Contents |
| :--- | :--- |
| `config.json` | Active profile: schema v3, both layers, 8 keys, and timings. |
| `presets/*.json` | Saved custom presets. |
| `ha_config.json` | Home Assistant URL, plain-text access token, and cache settings. |
| `ha_entities_cache.json` | Cached list of controllable Home Assistant entities. |
| `ui.json` | Machine-local UI state, including theme, `followPad`, `welcomeDismissed`, `monitorAutoSwitch`, and `hud` settings. |
| `pad_usb_serial` | USB serial number of the remembered OctoPad. |
| `pad_ble_addr` | Bluetooth address of the remembered OctoPad for silent-when-connected reconnects. |
| `update.json` | App and firmware update check bookkeeping. |

> [!TIP]
> Do not run the Python and Rust apps at the same time while editing settings, or one may overwrite the other's changes to `config.json`.

### Config compatibility rules

- **Schema version 3:** older configs are migrated automatically when loaded.
- **Byte-order preservation:** `serde_json` runs with `preserve_order` and fields match Python's order so untouched files round-trip cleanly.
- **Trigger slot shapes:** untouched legacy single-object slots stay objects (`{...}`); edited slots are written as lists (`[...]`).
- **Unknown fields preserved:** newer action fields are kept intact instead of being stripped on save.
- **Dirty comparison:** `activeModeIndex`, `activePreset`, and `hostSlot` are excluded from dirty tracking (`signature_eq`).
- **Atomic writes:** saves write to a temporary file and rename into place so a crash cannot truncate `config.json`.

## Software architecture

`octopad-rs` enforces a strict boundary between rules and rendering:

```text
+----------------------------------+
|          octopad-app             |
|  GPUI window, pages, theme, tray |
+--------^----------------|--------+
         | Snapshot       | Command
         | + Event        v
+----------------------------------+
|          octopad-core            |
|  config, protocol, link, storage |
|  firmware, actions, ha, update   |
+----------------------------------+
```

- `octopad-core` owns every rule and runs on a dedicated worker thread. No UI crate may appear in its `Cargo.toml`.
- `octopad-app` renders immutable `Arc<Snapshot>` values and sends `Command` messages over a non-blocking channel. It never reads config files or opens serial/BLE ports directly.
- One-off notifications (console lines, toasts, errors, export results) travel as `Event` values so repaints never replay them.
- Unimplemented commands honestly emit `Event::Unsupported { command }` instead of faking success.
- OS-specific code lives under `octopad-core/src/platform/` (`windows/`, `linux/`, `fallback.rs`) and `octopad-app/src/shell/`. On Linux, closing the window closes and reopens it on the same `OctoPadApp` state because Wayland cannot hide windows to the tray.

### Module map (`octopad-core`)

| Module | Responsibility |
| :--- | :--- |
| `config` | Schema v3 types, defaults, normalization, migrations, presets, `Action::KINDS`. |
| `protocol` | Line parsers (`HELLO`, `INFO`, `HOST:OK`, button events) and command builders. |
| `link` | Transport policy arbitration and 300 ms duplicate suppression. |
| `firmware` | `ACT2` encoding, USB HID usage codes, and per-host sync payload generation. |
| `actions` | Action execution engine, chaining, delays, scripts, and monitor switching. |
| `ha` | Home Assistant REST API client, entity scanning, and webhook caller. |
| `update` | Signed update feeds (`latest.json`, `firmware.json`), checksums, USB and BLE OTA. |
| `storage` | Shared config paths, atomic JSON persistence, `ui.json`, preset slugs. |
| `platform` | OS integrations for input injection, audio, apps, and DDC/CI monitor control. |
