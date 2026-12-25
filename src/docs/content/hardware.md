OctoPad uses direct GPIO wiring with no switch matrix, no diodes, and no external expander chip. Each of the 8 switches connects directly to its own pin on an **ESP32-C3 SuperMini** using the microcontroller's internal pull-up resistors.

## Parts list

| Quantity | Part | Notes |
| :---: | :--- | :--- |
| 1 | ESP32-C3 SuperMini | USB-C serial and Bluetooth LE on one board. |
| 8 | Mechanical key switches + keycaps | Any MX-compatible switches work with the plate. Mine spell `CODE BASH`. |
| 1 | USB-C cable | Powers the pad permanently; there is no battery. |
| 1 | 3D-printed case and switch plate | Print the original model from MakerWorld (see attribution below). |

Approximate bill of materials cost: Rp95,092 (about US$5) at Shopee prices in December 2026.

## Case attribution

> [!NOTE]
> The physical case design is a [model by 3Z3D on MakerWorld](https://makerworld.com/en/models/1899311-esp32-stream-cheap-deck-ble-usb-macro-keyboard). It is **not** our design. Its license forbids redistributing the STL files, so neither `octopad-web` nor `octopad-rs` includes the 3Z3D STL or extracted geometry. The interactive 3D shell on the landing page is our own lookalike model drawn in code.

## Wiring and GPIO pinout

Wire one leg of each switch to its GPIO pin below and the other leg to `GND`. Switches are active-LOW with `INPUT_PULLUP` enabled in firmware. The on-board status LED is active-HIGH on `GPIO 4`.

| Component | GPIO | Default Desktop function | Notes |
| :--- | :---: | :--- | :--- |
| Status LED | `GPIO 4` | Mode indicator and feedback blinks | Active-HIGH. |
| **B1** (system key) | `GPIO 20` | Toggle layer / host indicator / switch host | Fixed in firmware 2.10.1; not editable in the app. |
| **B2** | `GPIO 9` | Open terminal | `open_terminal` |
| **B3** | `GPIO 2` | Screenshot (area) | `screenshot_interactive` |
| **B4** | `GPIO 1` | Toggle mic mute | `mic_toggle_mute` (needs desktop app) |
| **B5** | `GPIO 21` | Volume up (+5%) | `volume_up_5` |
| **B6** | `GPIO 10` | Volume down (-5%) | `volume_down_5` |
| **B7** | `GPIO 3` | Lock session | `lock_screen` |
| **B8** | `GPIO 0` | Macro | `Ctrl+Alt+Shift+8` / `U` / `J` (1x / 2x / hold) |

## Power notes

- There is no battery inside OctoPad.
- The pad must stay plugged into USB power even when typing over Bluetooth LE.
- The most reliable setup is **USB for power and the desktop app**, and **Bluetooth LE for the keyboard link**.

## Status LED patterns

The status LED toggles non-blockingly in 80 ms steps and returns to the active layer's base state afterward:

| Pattern | Meaning |
| :--- | :--- |
| Solid **ON** | Desktop Mode is active. |
| Solid **OFF** | Home Assistant Mode is active. |
| **1 blink** (after B1 double click) | Active host slot is **Host 1**. |
| **2 blinks** (after B1 double click) | Active host slot is **Host 2**. |
| **2 blinks** (on B2 to B8) | Double click detected. |
| **3 blinks** (on B2 to B8) | Hold detected. |
| **5 blinks** (in standalone mode) | Action cannot run without the app (Home Assistant, launch app, multi-step sequence, non-ASCII text, or text over 64 bytes). |
