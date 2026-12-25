Download prebuilt packages from the [octopad-rs releases page](https://github.com/SamVivan1/octopad-rs/releases/latest). Windows is the primary verified platform; Linux builds and runs as a preview.

## Packages

| Platform | File | Install and updates |
| :--- | :--- | :--- |
| Windows | `OctoPad-Setup-<version>.exe` | Per-user installer (no admin required). Updates itself from the signed feed. |
| Debian / Ubuntu | `octopad_<version>_amd64.deb` | Run `sudo apt install ./octopad_<version>_amd64.deb`. Updates itself via `pkexec apt-get install` and asks for your password. |
| Other Linux | `octopad-<version>-linux-x86_64.tar.gz` | Unpack and run `./install.sh`. Shows available updates, then links to the release page for manual download. |

## Verify downloads

Each release includes `SHA256SUMS.txt`. Check your download before installing:

```sh
sha256sum -c SHA256SUMS.txt
```

The release manifest (`latest.json` and `latest.json.sig`) can also be verified with the repository script:

```sh
python3 packaging/release/release_manifest.py --verify /path/to/release
```

## Linux setup

### USB serial permissions

Add your user to the `dialout` group so the app can open `/dev/ttyACM0`, then log out and back in:

```sh
sudo usermod -a -G dialout $USER
```

### Runtime packages

| Needed for | Debian / Ubuntu package |
| :--- | :--- |
| Window (X11 or Wayland) | `libxkbcommon-x11-0`, `libwayland-client0`, `libvulkan1` (or Mesa GL), `libfontconfig1` |
| System tray icon | `libgtk-3-0`, `libayatana-appindicator3-1` (GNOME also needs the AppIndicator extension) |
| Bluetooth | `bluez` (with the `bluetooth` service running) |
| Keyboard and text actions | `wtype` (Wayland), `ydotool` (GNOME Wayland, requires `ydotoold`), or `xdotool` (X11) |
| Volume, mute, audio output | `wpctl` (PipeWire) or `pactl` (PulseAudio) |
| Media keys | `playerctl` |
| Lock, terminal, screenshot | `loginctl`, a terminal emulator, `gnome-screenshot` |
| Monitor input switching | `ddcutil` (plus `i2c` group access if required by your distro) |
| USB firmware recovery | `esptool` (`pip install --user esptool`) |

If an action needs a missing helper tool, the app reports which package is missing instead of failing silently.

## Startup flags

Start the app minimized to the system tray with:

```sh
octopad-app --hidden
```

The Linux installer creates an autostart entry that passes `--hidden` automatically.

## Updating

- **App updates:** checked once a day and on demand from **Settings > Updates**. The app verifies the signed manifest (`latest.json` with key `rust-app-2026`) and SHA-256 checksums before installing. Windows and `.deb` installs update in place; older `.deb` copies predating self-update need one manual `sudo apt install ./octopad_...deb`.
- **Firmware updates:** offered in the same **Settings > Updates** tab, flashing over USB (`esptool`) or Bluetooth LE OTA. Pads on firmware **2.8.0 or older** must update over USB first before BLE OTA is available.

## Building from source

Requires **Rust 1.90 or newer** (edition 2024).

- **Windows:** MSVC toolchain and Visual Studio C++ build tools.
- **Linux:** install the build dependencies first:

```sh
sudo apt install build-essential pkg-config libdbus-1-dev libgtk-3-dev \
  libayatana-appindicator3-dev libxdo-dev libxkbcommon-x11-dev libwayland-dev \
  libvulkan-dev libfontconfig-dev libssl-dev cmake clang
```

Run tests and start the app:

```sh
cargo test                 # core unit tests, no hardware required
cargo run -p octopad-app   # launch the GPUI desktop app
```

Before submitting a change, these three commands must pass:

```sh
cargo fmt --all
cargo clippy --all-targets -- -D warnings
cargo test
```

### Packaging scripts

| Target | Script / File |
| :--- | :--- |
| Windows installer | `packaging/windows/octopad.iss` (Inno Setup 6) |
| Debian / Ubuntu `.deb` | `packaging/linux/build-deb.sh` |
| Generic Linux archive | `packaging/linux/build-archive.sh` |

Tests that require a physical pad are marked `#[ignore]`. See `docs/testing.md` in `octopad-rs` for the hardware checklist.
