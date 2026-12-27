Every trigger slot (single click, double click, or hold) can run one action or a sequence of actions in order, with optional delays between them.

## All 14 action kinds

This table matches `Action::KINDS` in `octopad-rs/crates/octopad-core/src/config.rs`:

| Action ID | Label | What it does | Works standalone? |
| :--- | :--- | :--- | :---: |
| `none` | None / Off | Leaves the trigger slot empty. | - |
| `shortcut` | Keyboard Shortcut | Sends modifier keys plus a key combination. | Yes |
| `text` | Text / Auto String | Types a text string. | Yes (ASCII, up to 64 bytes) |
| `media` | Media Control | Sends media transport or volume keys. | Play/Pause, Next, Prev, Vol, Mute |
| `audio_output` | Audio Output (Switch) | Switches or cycles the default audio output device. | No |
| `monitor_input` | Monitor Input (DDC/CI) | Switches or cycles a display's input over DDC/CI VCP `0x60`. | No |
| `launch_app` | Launch Application | Launches an app picked from installed applications. | No |
| `system_action` | System Action (Preset) | Runs one of the 10 built-in system presets below. | Partial (see table) |
| `bash_script` | Script / Command | Runs a Bash script (Linux) or PowerShell script (Windows). | No |
| `home_assistant` | Home Assistant (Native) | Calls a Home Assistant service on a selected entity, with optional `data` parameters. | No |
| `ha_webhook` | HA Webhook | Sends an HTTP POST to a Home Assistant webhook URL. | No |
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
