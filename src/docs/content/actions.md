Every trigger slot (single click, double click, or hold) can run one action or a sequence of actions in order, with optional delays between them.

## All 18 action kinds

This table matches `Action::KINDS` in `octopad-rs/crates/octopad-core/src/config.rs`:

| Action ID | Label | What it does | Works standalone? |
| :--- | :--- | :--- | :---: |
| `none` | None / Off | Leaves the trigger slot empty. | - |
| `shortcut` | Keyboard Shortcut | Sends modifier keys plus a key combination. | Yes |
| `text` | Text / Auto String | Types a text string. | Yes (ASCII, up to 64 bytes) |
| `clipboard_paste` | Paste Text (Clipboard) | Pastes long, multiline, or emoji text via the clipboard with optional restore. | No |
| `media` | Media Control | Sends media transport or volume keys. | Play/Pause, Next, Prev, Vol, Mute |
| `audio_output` | Audio Output (Switch) | Switches or cycles the default audio output device. | No |
| `monitor_input` | Monitor Input (DDC/CI) | Switches or cycles a display's input over DDC/CI VCP `0x60`. | No |
| `monitor_brightness` | Monitor Brightness / Contrast | Steps, sets, or cycles monitor brightness (`0x10`) or contrast (`0x12`) over DDC/CI. | No |
| `launch_app` | Launch Application | Focuses an open window (default) or launches an installed application. | No |
| `open_url` | Open URL / Deep Link | Opens a website (`https://...`) or app deep link (`obsidian://`, `vscode://`, etc.). | No |
| `system_action` | System Action (Preset) | Runs one of the 10 built-in system presets below. | Partial (see table) |
| `bash_script` | Script / Command | Runs a Bash script (Linux) or PowerShell script (Windows). | No |
| `home_assistant` | Home Assistant (Native) | Calls a Home Assistant service on a selected entity, with optional `data` parameters. | No |
| `ha_webhook` | HA Webhook | Sends an HTTP POST to a Home Assistant webhook URL. | No |
| `http_request` | HTTP Request | Sends a GET, POST, PUT, PATCH, or DELETE request with optional body and headers. | No |
| `delay` | Delay / Wait | Pauses before running the next action in a chain. | No |
| `mode_toggle` | Toggle Mode (Layer) | Switches between Desktop Mode and Home Assistant Mode. | Handled locally on B1 |
| `host_switch` | Switch Host | Switches to `next`, Host 1, or Host 2. | Yes |

## System action presets

`SYSTEM_ACTION_PRESETS` defines 10 portable IDs shared across Windows and Linux:

| Preset ID | Name | Category | Standalone? |
| :--- | :--- | :--- | :---: |
| `mic_toggle_mute` | Toggle Microphone Mute | Audio | No (needs app) |
| `volume_up_5` | Volume Up (+5%) | Audio | Yes |
| `volume_down_5` | Volume Down (-5%) | Audio | Yes |
| `volume_toggle_mute` | Toggle Speaker Mute | Audio | Yes |
| `lock_screen` | Lock Windows Session | System | Yes |
| `open_terminal` | Open New Terminal | System | Yes |
| `screenshot_interactive` | Screenshot (Area) | System | Yes |
| `media_play_pause` | Media Play / Pause | Media | Yes |
| `media_next` | Media Next Track | Media | Yes |
| `media_prev` | Media Previous Track | Media | Yes |

> [!NOTE]
> The preset label `Lock Windows Session` is shared in the config schema, and on Linux it locks the session via `loginctl`.

## Media keys

The `media` action supports six keys (`MEDIA_KEYS`):

| Key ID | Label |
| :--- | :--- |
| `PLAY_PAUSE` | Play / Pause |
| `NEXT_TRACK` | Next track |
| `PREV_TRACK` | Previous track |
| `VOL_UP` | Volume up |
| `VOL_DOWN` | Volume down |
| `MUTE` | Mute |

## Chaining and delays

Add multiple actions to a single trigger slot to run them sequentially. Insert `delay` actions between steps when a window needs time to focus or open.

When synced to the pad for standalone mode, multi-step sequences are stored as `type 9` (app only), so the pad blinks its LED 5 times if pressed while the app is closed.

## Monitor input switching (DDC/CI)

The `monitor_input` action switches external monitor inputs using DDC/CI VCP code **`0x60`** (Input Select). No capture card or HDMI switch software is needed if your display supports DDC/CI.

### Action behavior

Each `monitor_input` action stores an optional target monitor ID and a list of `{code, label}` input entries:

- **1 input entry:** switches the monitor directly to that VCP `0x60` code (for example, DisplayPort `0x0F` or HDMI 1 `0x11`).
- **2 or more input entries:** queries the monitor's current input and cycles to the next entry in the list.

### Auto-switch across a USB switcher

If your OctoPad moves between two PCs via a USB switcher or host switch, configure automatic monitor switching in **Settings > Monitor**:

- Stored as `monitorAutoSwitch` inside the machine-local **`ui.json`** file (not in `config.json`), because each computer points at the opposite computer's video input.
- Lets each PC automatically pull or hand off the monitor input when OctoPad connects or disconnects on that machine.

### Platform backends

| Platform | Backend | Notes |
| :--- | :--- | :--- |
| Windows | Native Win32 `dxva2` | No external tools required. Uses `PHYSICAL_MONITOR` handles directly. |
| Linux | `ddcutil` | Caches the detected I2C `--bus` number for faster switching. Install `ddcutil` and ensure your user has permission to access `/dev/i2c-*`. |

> [!TIP]
> Some monitors label inputs differently or use vendor-specific VCP `0x60` codes. On Linux, run `ddcutil capabilities` to inspect the exact input codes your monitor advertises.

## Monitor brightness and contrast (DDC/CI)

The `monitor_brightness` action adjusts external monitor luminance (VCP **`0x10`**) or contrast (VCP **`0x12`**) using the same Win32 `dxva2` and Linux `ddcutil` backends:

- **Targets:** Auto (first supporting monitor), All monitors, or a specific detected monitor.
- **Modes:**
  - `step`: relative adjustment (`-100` to `+100`, non-zero), clamped to `0%` to `100%`.
  - `set`: sets an exact level (`0%` to `100%`).
  - `cycle`: toggles across two or more presets (for example, `20%` and `80%`, or `15%`, `50%`, and `90%`). When targeting All monitors, all displays sync to the same next preset based on the first monitor.
- Raw monitor ranges (for example `0..200` or `0..255`) are normalized automatically to `0%` through `100%`.

> [!NOTE]
> DDC/CI brightness and contrast controls apply to external displays with DDC/CI enabled in the monitor OSD, not built-in laptop panels.

## Focus or launch (`launch_app`)

By default, `launch_app` enables **`focusIfRunning: true`**. Pressing the button looks for an open window of that app first instead of spawning duplicates:

- Prefers a matching window on the monitor where your mouse cursor currently is, falling back to any other monitor.
- Restores minimized windows before bringing them to the foreground.
- Launches the application normally if no window is found (including apps hidden to the system tray).
- Switch **When already open** to **Always launch new** (`focusIfRunning: false`) when you want a fresh window every press.

On Windows, `.lnk` shortcuts are resolved with Squirrel `--processStart` support (for apps like Discord and Slack). On Linux, window focus tries `wmctrl` (with cursor geometry via `xdotool`), `xdotool`, `kdotool` (KDE Wayland), `hyprctl` (Hyprland), and `swaymsg` (Sway), falling back to a normal launch on compositors that restrict window activation.

## Clipboard paste (`clipboard_paste`)

Use `clipboard_paste` for long snippets, multiline text, and emoji where simulated typing (`text`) is slow or unreliable:

- **`restoreClipboard` (default `true`):** saves the previous clipboard text, pastes the snippet, and restores the previous content automatically.
- **`pressEnter` (default `false`):** sends `Enter` right after pasting.
- **`pasteShortcut` (`ctrl_v` default or `ctrl_shift_v`):** switch to `Ctrl+Shift+V` for terminal windows.
- Raw pasted text is never displayed on key cards, cheat-sheet tiles, console logs, or HUD notifications.

On Linux, install `wl-clipboard` (Wayland), `xclip`, or `xsel` (X11) alongside your keyboard injector (`wtype`, `ydotool`, or `xdotool`).

## Open URL / deep link (`open_url`)

The `open_url` action opens web addresses and application deep links directly through the OS handler (`ShellExecuteW` on Windows, `xdg-open` or `gio open` on Linux):

- Bare web domains such as `github.com` automatically receive `https://`.
- Supports deep links such as `obsidian://`, `vscode://`, `notion://`, `spotify:`, `discord://`, `slack://`, `steam://`, `mailto:`, and `ms-settings:`.
- Blocks local file paths and unsafe schemes (`file:`, `javascript:`, `data:`, `vbscript:`, `cmd:`, `powershell:`, `pwsh:`, `ms-msdt:`, `search-ms:`, `shell:`).
- Key cards and HUD notifications show only the host or scheme name (query strings and fragments are stripped).

## Generic HTTP request (`http_request`)

The `http_request` action sends requests to services such as n8n, Discord or Slack webhooks, WLED, and homelab APIs:

- **Methods:** `POST` (default), `GET`, `PUT`, `PATCH`, and `DELETE`.
- **URL:** accepts `https://` and local `http://` addresses.
- **Body (`POST`, `PUT`, `PATCH`):** optional JSON (validated before sending) or plain text.
- **Advanced:** custom header key/value pairs and request timeout (`1` to `60` seconds, default `10`).
- Header values and URL query strings are redacted from logs, debug output, and HUD messages. Existing `ha_webhook` actions remain supported unchanged.
