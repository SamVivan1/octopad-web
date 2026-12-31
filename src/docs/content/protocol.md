The source of truth for the pad protocol is [`octopad-firmware/docs/protocol.md`](https://github.com/SamVivan1/octopad-firmware/blob/main/docs/protocol.md). Both the Rust and Python apps speak this exact line protocol over USB serial and Bluetooth LE.

## Transports and framing

- Lines end with `\n`; `\r` is stripped and blank lines are ignored.
- Maximum line length accepted by the firmware is **200 bytes**; longer lines are dropped whole.
- UTF-8 is decoded leniently because packets may split multi-byte characters.
- Commands are case-sensitive prefixes (`WHO`, `TIMING:`, etc.); reply keywords are matched case-insensitively by the app.
- The pad replies on **both** USB and BLE (`respond()`), so the app arbitrates and deduplicates within 300 ms.
- Only `PING` refreshes the pad's 8-second app-presence timer (`TIMING` and `INFO` do not).

### USB CDC

| Property | Value |
| :--- | :--- |
| Vendor ID filter | `0x303A` (Espressif) |
| Serial format | `115200` baud, 8N1 |
| Identify probe | Open with 0.3 s timeout, flush input, send `WHO\n`, wait up to 2 s for `HELLO:OCTOPAD:...` |
| Backoff | After 3 failed probes on a port, ignore it until unplugged |
| Persistence | Port's USB serial number saved in `pad_usb_serial` |

### Bluetooth LE GATT

| Role | UUID | Properties |
| :--- | :--- | :--- |
| Service | `6f63746f-7061-4430-8001-000000000001` | Advertised during pairing or whitelisted reconnect |
| `TX` (pad to host) | `6f63746f-7061-4430-8001-000000000002` | Notify + Read + `READ_ENC` (bonded and encrypted peer required) |
| `RX` (host to pad) | `6f63746f-7061-4430-8001-000000000003` | Write / Write without response + `WRITE_ENC` (bonded and encrypted peer required) |
| OTA Control | `6f63746f-7061-4430-8001-000000000004` | Read/Write encrypted |
| OTA Data | `6f63746f-7061-4430-8001-000000000005` | Write encrypted |
| OTA Service | `6f63746f-7061-4430-8001-000000000006` | GATT service |

> [!WARNING]
> Watch the naming direction: firmware `TX` (`...0002`) is the pad's **output** (host subscribes/reads), and `RX` (`...0003`) is the host's **output** (host writes). Legacy Nordic UART fallback uses the opposite numbers (`6e400001` service, `6e400003` notify, `6e400002` write).

### BLE connect sequence

1. Read `TX` once and split into lines (catches cached greeting lines).
2. Subscribe to `TX` notifications.
3. Write `TIMING:<debounce>,<click>,<hold>`.
4. Write `INFO` to learn the host slot, capabilities, and firmware version.

Reconnect backoff starts at **3 s** and doubles up to a **15 s** ceiling. Note that BLE replies may omit a trailing newline, so the Rust transport treats each `TX` notification as a complete line (still splitting if `\n` is present).

## Commands (host to pad)

| Command | Reply | Notes |
| :--- | :--- | :--- |
| `WHO` | `HELLO:OCTOPAD:<name>:v<version>` | Identification probe. Clears active capability grants. |
| `VERSION` | `VERSION:OCTOPAD:<version>` | Firmware version only. |
| `INFO` | `INFO:name=...,mode=DESKTOP\|HA,link=...,host=1..2,hosts=2,proto=2,app=0\|1,hid=0\|1,actions=<n>,debounce=<ms>,click=<ms>,hold=<ms>,version=...,caps=...,capson=...,pair=0\|1` | Full state snapshot in one line. Capability lists use `|` as separator; `pair=` was added in firmware 2.11.0. |
| `HELP` | `HELP:WHO,NAME,...` | Lists supported commands. |
| `NAME:<text>` | `NAME:OK:<text>` / `NAME:ERR:length` | 1 to 24 characters, persisted in NVS. |
| `TIMING:<d>,<c>,<h>` | `TIMING:OK:<d>,<c>,<h>` / `TIMING:ERR` | `d` 0-200, `c` 50-2000, `h` 100-3000 ms, persisted. |
| `MODE:DESKTOP` / `MODE:HA` | `MODE: DESKTOP` / `MODE: HOME ASSISTANT` / `MODE:ERR` | Also accepts `MODE:HOME ASSISTANT` and `MODE:HOME_ASSISTANT`. |
| `LINK:AUTO` / `USB` / `BLE` | `LINK:OK:<name>` / `LINK:ERR` | Also accepts `WIRED` and `BLUETOOTH`. |
| `HOST:<1\|2\|NEXT>` | `HOST:OK:<n>` / `HOST:ERR` | Switches keymap and host slot. `HOST:NEXT` wraps 1 -> 2 -> 1. |
| `ACT2:<host>,<m>,<b>,<t>,<type>,<mods>,<key>,<hex>` | Silent on success, `ACT:ERR` on failure | Stage one standalone action. Max 64 bytes of hex-encoded text. |
| `ACT:<m>,<b>,<t>,<type>,<mods>,<key>,<hex>` | Silent / `ACT:ERR` | Legacy form targeting the current host (firmware 2.8+). |
| `ACTCLR[:<host>]` | Silent / `ACTCLR:ERR` | Clears staging table for one host, or both if omitted. |
| `ACTSAVE` | `ACTSAVED` | Commits staging table to active table and NVS. |
| `CAPS:<name>[,<name>...]` | `CAPS:OK:<granted>` | Opt-in capabilities for the current connection (firmware 2.10+). Empty `CAPS:` clears. |
| `PING` | *(no reply)* | Fire-and-forget keep-alive for the 8 s app-presence timer. |
| `PAIR` | `PAIR:ON:<n>` | Replaces only the active slot's bond and opens a 60 s general-discoverable pairing window (firmware 2.11.0+). |
| `PAIR:CANCEL` | `PAIR:CANCELLED` / `PAIR:OFF` | Exits pairing mode early (firmware 2.11.0+). |
| `FORGET` | `FORGET:OK` | Deletes all BLE bonds and both host slots; radio stays silent until pairing mode is triggered (firmware 2.11.0+). |
| `SAVE` | `SAVED` | Persists name, mode, link, host, and timings. |
| `RESET` | `RESET:OK` | Restores default timings, Auto link, and Desktop Mode (keeps bonds). |
| `RESTART` | `REBOOTING` | Reboots the ESP32-C3; link drops. |

## Events (pad to host)

| Line | Meaning |
| :--- | :--- |
| `[DESKTOP] Button <n> -> SINGLE` | Single click on Desktop layer (1-based button). |
| `[HA] Button <n> -> DOUBLE` | Double click on Home Assistant layer. |
| `... -> HOLD` | Long press. |
| `... -> <trigger> (PAD)` | Already typed by the pad under `padtype`; app must skip executing it. |
| `HELLO:OCTOPAD:<name>:v<version>` | Identification line (also emitted on boot/connect). |
| `INFO:...` | Full pad state line. |
| `HOST:OK:<n>` | Host switch confirmed. |
| `PAIR:ON:<n>`, `PAIR:OK:<n>`, `PAIR:CANCELLED`, `PAIR:TIMEOUT`, `PAIR:OFF` | Pairing mode state updates (firmware 2.11.0+). |
| `ACT:ERR`, `HOST:ERR`, `PAIR:ERR`, `TIMING:ERR`, `MODE:ERR`, `LINK:ERR`, `ERR:UNKNOWN` | Command refusals. |

Strip trailing `\x00` bytes from GATT reads and ignore decorative suffixes like `(LED Feedback Processed)`.

## Standalone action table (`ACT2`)

Format (0-based indices for `host`, `mode`, `button`, `trigger`):

```text
ACT2:<host 0-1>,<mode 0=Desktop 1=HA>,<button 0-7>,<trigger 0=single 1=double 2=hold>,<type>,<mods>,<key>,<text as hex>
```

### Action type codes

| Code | Meaning | App action equivalent |
| :---: | :--- | :--- |
| `0` | none | Empty slot |
| `1` | text | `text` (ASCII, max 64 bytes) |
| `2` | shortcut | `shortcut` |
| `3` | volume up | `system_action: volume_up_5` |
| `4` | volume down | `system_action: volume_down_5` |
| `5` | volume mute | `system_action: volume_toggle_mute` |
| `6` | screenshot (Linux) | `system_action: screenshot_interactive` (Linux) |
| `7` | lock screen | `system_action: lock_screen` |
| `8` | terminal (Linux) | `system_action: open_terminal` (Linux) |
| `9` | app only | Any action the pad cannot execute standalone |
| `10` | Home Assistant | `home_assistant` / `ha_webhook` |
| `11` | media play/pause | `media: PLAY_PAUSE` |
| `12` | media next | `media: NEXT_TRACK` |
| `13` | media previous | `media: PREV_TRACK` |
| `14` | host switch | `host_switch` |
| `15` | screenshot (Windows) | `system_action: screenshot_interactive` (Windows) |
| `16` | terminal (Windows) | `system_action: open_terminal` (Windows) |

### Modifiers and HID keycodes

- **`mods` bitmask:** `ctrl = 0x01`, `shift = 0x02`, `alt = 0x04`, `super = 0x08`.
- **USB HID usage codes:** `A`-`Z` = `0x04`-`0x1D`, `1`-`9` = `0x1E`-`0x26`, `0` = `0x27`, `F1`-`F12` = `0x3A`-`0x45`, `F13`-`F24` = `0x68`-`0x73`, named keys from `ENTER` (`0x28`) through `DELETE` (`0x4C`).

### Atomic sync sequence

1. Send `ACTCLR:<this host>` so the other computer's keymap is untouched.
2. Send one `ACT2` line per slot for that host (2 layers x 8 buttons x 3 triggers; unused slots sent as type `0`).
3. Send one `ACTSAVE` to commit staging to NVS. Do not resend on a slow reply.

## Contract test vectors

`octopad-firmware/vectors/padtype.vec` defines expected transcripts for `CAPS:padtype` and `(PAD)` event markers so firmware and apps stay aligned across releases.
