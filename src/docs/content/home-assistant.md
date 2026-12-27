The desktop app talks to your Home Assistant instance directly over HTTP. You do not need `curl`, helper scripts, or a local bridge server.

## Status pill

The header includes an **HA** status pill that refreshes every **30 seconds**:

- **Green:** connected and authenticated.
- **Amber:** checking connectivity.
- **Red:** disconnected, invalid URL, or rejected token.

## Setup

1. Create a **Long-Lived Access Token** in Home Assistant under **Profile > Security > Long-Lived Access Tokens**.
2. In OctoPad, open **Settings > Home Assistant** (or click the **HA** pill in the header).
3. Enter your Home Assistant base URL (for example `http://homeassistant.local:8123`) and paste the access token.
4. Click **Save and test** (or **Test connection**). The app fetches your list of controllable entities and caches them locally.
5. In the **Buttons** page (usually on the **Home Assistant** layer), add a `home_assistant` action, pick an entity and a service (`toggle`, `turn_on`, `turn_off`, `trigger`, `press`, and more), fill in any optional or required service data fields, and click **Test** to verify before using the key.

## Service data

When you choose a service that accepts parameters, OctoPad shows typed fields right below the service chips and writes them into the action's `data` object. Changing the entity or service clears previous `data` fields so invalid parameters are not sent by mistake.

| Domain | Service | Fields |
| :--- | :--- | :--- |
| `light` | `turn_on`, `toggle` | `brightness_pct` (0 to 100), `color_temp_kelvin` (1000 to 12000), `rgb_color` (`R,G,B`), `transition` (0 to 300 s) |
| `fan` | `set_percentage`, `turn_on` | `percentage` (0 to 100, required on `set_percentage`) |
| `cover` | `set_cover_position` | `position` (0 to 100, required) |
| `climate` | `set_temperature` | `temperature` (-50 to 100, required) |
| `climate` | `set_hvac_mode` | `hvac_mode` (`off`, `heat`, `cool`, `heat_cool`, `auto`, `dry`, `fan_only`, required) |
| `climate` | `set_fan_mode` | `fan_mode` (text, required) |
| `humidifier` | `set_humidity` | `humidity` (0 to 100, required) |
| `water_heater` | `set_temperature` | `temperature` (required) |
| `media_player` | `volume_set` | `volume_level` (0 to 1, required) |
| `media_player` | `volume_mute` | `is_volume_muted` (`true` / `false`, required) |
| `number`, `input_number` | `set_value` | `value` (number, required) |
| `text` | `set_value` | `value` (text, required) |
| `select`, `input_select` | `select_option` | `option` (text, required) |
| `remote` | `send_command` | `command` (text, required) |
| `tts` | `speak` | `message` (required), `media_player_entity_id` (required), `language` |
| `alarm_control_panel` | `disarm`, `arm_home`, `arm_away`, `arm_night` | `code` |

Open **Advanced** in the action form to edit the full **Service data (JSON)** object directly for any parameter not listed above. Required fields that are still empty are called out under the form.

## Live state on keys

Keys whose first action is a `home_assistant` service call show a compact status row at the bottom of the key card when Home Assistant is configured:

- A **green dot** marks active states (`on`, `open`, `playing`, `unlocked`, `heat`, `cool`, `armed_*`, and similar).
- A **grey dot** marks inactive states (`off`, `closed`, `paused`, `locked`) or any state while disconnected.
- A **red dot** marks `unavailable` or `unknown`.
- Extra details appear when reported by Home Assistant, such as brightness percentage on lights, fan percentage, cover position, current and target temperature on climate entities, humidity, or media player volume.

States refresh every **15 seconds** while connected and **0.8 seconds** after a successful service call triggered from OctoPad.

## Webhooks

For automations triggered without an entity or access token, choose **HA Webhook** (`ha_webhook`) and paste the full webhook URL.

## Timeouts and offline cache

| Operation | Behavior |
| :--- | :--- |
| Service call (`home_assistant`) | Times out after **5 seconds**. |
| Webhook (`ha_webhook`) | Times out after **4 seconds**. |
| State refresh | Runs every **15 seconds** while connected and **0.8 seconds** after a service call. |
| Entity list cache | Saved in `ha_entities_cache.json` so entities remain browsable when Home Assistant is temporarily offline. |

Because Home Assistant calls originate from the desktop app, they do not work in standalone mode when the app is closed. The pad blinks its LED 5 times to indicate an app-only action.

## Token storage and security

By default, OctoPad stores your Long-Lived Access Token in your operating system keyring:

- **Windows:** Windows Credential Manager.
- **Linux:** Secret Service (such as GNOME Keyring or KWallet) via D-Bus.

When the token is kept in the keyring, `ha_config.json` only stores the URL, an empty `token` field, and `"tokenStorage": "keyring"`. Existing plain-text tokens in `ha_config.json` are automatically migrated into the keyring on load when one is available.

> [!NOTE]
> If no system keyring is available (for example in a headless Linux session without Secret Service), OctoPad falls back to storing the token as plain text in `ha_config.json` (owner-only permissions `0600` on Linux) and shows a warning when saving.

- The older Python app treats an empty `token` field in `ha_config.json` as not configured after migration to the keyring.
- The token is never stored in `config.json`, never included in UI snapshots or logs, and never displayed back in the application window after saving.
