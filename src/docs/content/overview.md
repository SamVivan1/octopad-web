OctoPad is an open source 8-key macropad built around an **ESP32-C3 SuperMini**. Every key supports three triggers (single click, double click, and hold), giving you 24 action slots per layer across two layers: **Desktop Mode** and **Home Assistant Mode**.

The pad has no battery. It runs from its USB-C cable, including when it types over Bluetooth LE.

## Ecosystem

OctoPad is split across four repositories:

| Repository | Role |
| :--- | :--- |
| [octopad-firmware](https://github.com/SamVivan1/octopad-firmware) | ESP32-C3 Arduino sketch, BLE OTA updater, protocol specification, test vectors, and signed firmware releases. |
| [octopad-rs](https://github.com/SamVivan1/octopad-rs) | Native desktop app built with Rust and GPUI for Windows and Linux (preview). |
| [octopad](https://github.com/SamVivan1/octopad) | Earlier Python desktop app. Shares the same settings folder and wire protocol as `octopad-rs`. |
| [octopad-web](https://github.com/SamVivan1/octopad-web) | Landing page with the interactive 3D pad and this documentation site. |

## Quick start

1. **Flash the firmware.** Flash directly in your browser using the **Web Flasher** on the landing page (Chrome, Edge, or Brave over USB), download the latest `.bin` from [octopad-firmware releases](https://github.com/SamVivan1/octopad-firmware/releases/latest), or compile and upload it using `scripts/build_firmware.sh` (see [Firmware, Standalone & OTA](#firmware)).
2. **Install the desktop app.** Grab the Windows installer, Debian/Ubuntu `.deb`, or Linux `.tar.gz` from [octopad-rs releases](https://github.com/SamVivan1/octopad-rs/releases/latest) (see [Installation & Building](#install)).
3. **Connect over USB.** Plug the pad into a USB port. The app discovers the pad by sending `WHO` and verifying the `HELLO:OCTOPAD:` handshake, not by port name.
4. **Pair over Bluetooth (optional).** In your OS Bluetooth settings, select **OctoPad** (or the custom name you saved) and connect. Bluetooth carries both the custom event link and the standalone HID keyboard.
5. **Edit and sync.** Configure keys in the app and save. When the USB cable is connected, the app syncs your action table to the pad's flash so standalone mode and `padtype` stay current.

## Default keymap

Only **B8** ships with keyboard shortcuts by default. **B2** to **B7** run system actions, and **B1** is reserved by the firmware to control the pad itself.

### Desktop Mode (status LED on)

| Key | Single click | Double click | Hold |
| :--- | :--- | :--- | :--- |
| **B1** | Switch to Home Assistant Mode | Show active host (LED blinks 1x or 2x) | Switch host |
| **B2** | Open terminal | Free | Free |
| **B3** | Screenshot (area) | Free | Free |
| **B4** | Toggle mic mute (needs app) | Free | Free |
| **B5** | Volume up (+5%) | Free | Free |
| **B6** | Volume down (-5%) | Free | Free |
| **B7** | Lock session | Free | Free |
| **B8** | `Ctrl+Alt+Shift+8` | `Ctrl+Alt+Shift+U` | `Ctrl+Alt+Shift+J` |

### Home Assistant Mode (status LED off)

| Key | Single click | Double click | Hold |
| :--- | :--- | :--- | :--- |
| **B1** | Switch to Desktop Mode | Show active host (LED blinks 1x or 2x) | Switch host |
| **B2 to B8** | Home Assistant key 1 to 7 (pick an entity) | Free | Free |

> [!NOTE]
> Starting with firmware **2.10.1**, **B1** is fixed in firmware and cannot be edited in the app. See [Firmware, Standalone & OTA](#firmware/button-1-pad-control) for details.

## Default timing engine

The pad measures every press locally and stores these values in non-volatile storage (NVS):

| Parameter | Default | Allowed range | Purpose |
| :--- | :---: | :---: | :--- |
| Debounce | 25 ms | 0 to 200 ms | Filters mechanical switch bounce. |
| Click timeout | 250 ms | 50 to 2000 ms | Maximum gap between two taps to count as a double click. |
| Hold timeout | 450 ms | 100 to 3000 ms | Press duration that triggers a hold. |

The app writes `TIMING:<debounce>,<click>,<hold>` on every connect and whenever you save in **Settings > Pad**, so the pad is always the authority on timing.

## Next steps

- Set up the app: [Installation & Building](#install) and [App Guide & Configuration](#app-guide).
- Explore every action type and DDC/CI monitor switching: [Actions & Monitor Switching](#actions).
- Connect smart home entities: [Home Assistant](#home-assistant).
- Wire your own board or flash firmware: [Hardware, Wiring & Case](#hardware) and [Firmware, Standalone & OTA](#firmware).
- Inspect the wire protocol: [Device Protocol](#protocol).
