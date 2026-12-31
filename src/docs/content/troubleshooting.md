Common issues across USB, Bluetooth LE, standalone mode, Linux desktop tools, and updates.

## Quick fixes

| Symptom | Cause and fix |
| :--- | :--- |
| App does not find the pad over USB | On Linux, add your user to the `dialout` group (`sudo usermod -a -G dialout $USER`) and log out/in. On a self-built firmware image, verify **USB CDC On Boot** (`CDCOnBoot=cdc`) is enabled. Unplug and replug the cable. |
| Keys fire twice | Both USB and BLE links are running actions. Set the input link policy in **Settings > Pad** to **Auto**, **Wired**, or **Bluetooth**. |
| Status LED blinks 5 times in standalone mode | The pressed slot requires the desktop app (Home Assistant, launch app, audio/monitor switch, script, mic mute, or a multi-step sequence), or the text is non-ASCII or longer than 64 bytes. |
| Pad does not appear in Bluetooth pairing scan | Starting in firmware **2.11.0**, the pad never broadcasts pairing advertisements by default. Hold **B1 + B2** for **3 seconds** (or click **Enter Bluetooth pairing mode** in **Settings > Pad** over USB) to open a 60-second pairing window; the LED pulses every 200 ms. Press **B1** once to cancel. |
| Bluetooth does not reconnect after pairing | Hold **B1 + B8** for **5 seconds** (or send `FORGET` in **Settings > Console**), remove the device from OS Bluetooth settings, then hold **B1 + B2** for **3 seconds** to pair again. If problems persist, update firmware over USB. |
| Desktop app cannot access BLE `TX`/`RX` service | Firmware **2.11.0+** requires a bonded and encrypted Bluetooth link (`READ_ENC` / `WRITE_ENC`). Pair the pad in your OS Bluetooth settings first instead of connecting directly as an unbonded client. |
| Firmware flash fails while app is open | The app holds the USB serial port. Release the USB port from the tray menu, flash the board, then reconnect. Bluetooth stays up while you flash. |
| Key presses do not light up in the app | Live mirroring only happens while the app is connected to the pad. With the app closed, the pad runs in standalone mode. |
| Pad shows wrong layer in the editor | Click the layer toggle or press **B1** on the pad. Recent `octopad-rs` builds display a notice when the pad and window are on different layers. |
| Locked Windows session ignores password key | Enable `padtype` support (firmware **2.10.0+**), sync your action table over USB, and verify BLE HID is connected (`hid=1` in `INFO`). |
| Browser Web Flasher or Live Tester says WebSerial is unavailable | WebSerial requires desktop Chrome, Edge, or Brave over HTTPS or `localhost`. Firefox and Safari do not support WebSerial. |
| Web Flasher cannot open or detect the ESP32-C3 | Close the OctoPad desktop app or any serial monitor holding the port. On Linux, check `dialout` group membership. On a blank SuperMini, hold **BOOT**, tap **RESET**, release **BOOT**, and try again. |

## Linux helper tool errors

On Linux, `octopad-rs` checks for helper binaries and reports whichever package is missing:

| Feature | Required tool |
| :--- | :--- |
| Keyboard shortcuts and text | `wtype` (Wayland), `ydotool` + `ydotoold` (GNOME Wayland), or `xdotool` (X11) |
| Volume, mute, audio output switch | `wpctl` (PipeWire) or `pactl` (PulseAudio) |
| Media playback controls | `playerctl` |
| Lock screen and screenshot | `loginctl`, `gnome-screenshot` |
| Monitor input switching (DDC/CI) | `ddcutil` (plus I2C permissions if `/dev/i2c-*` denies access) |
| System tray icon on GNOME | `libayatana-appindicator3-1` plus the AppIndicator GNOME extension |
| USB firmware recovery | `esptool` (`pip install --user esptool`) |

## Updates and verification

- **Debian/Ubuntu `.deb` does not self-update:** `.deb` copies installed before self-update support (`m8-27`) show the new version but cannot apply it automatically. Install the latest `.deb` once with `sudo apt install ./octopad_<version>_amd64.deb`; later updates will use `pkexec apt-get install`.
- **Generic Linux `.tar.gz`:** does not self-update by design. Download the new archive from the releases page and rerun `./install.sh`.
- **BLE OTA fails with `ERR:AUTH`:** make sure the computer is paired and encrypted with the pad, not just scanning it.
- **BLE OTA fails on firmware 2.8.0 or older:** update over USB once first so the board gets the OTA partition and service.
- **Verify release checksums:** run `sha256sum -c SHA256SUMS.txt` in the folder containing your downloaded installer or package.
