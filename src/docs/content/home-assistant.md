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
4. Click **Test connection** and **Save**. The app fetches your list of controllable entities and caches them locally.
5. In the **Buttons** page (usually on the **Home Assistant** layer), add a `home_assistant` action, pick an entity and a service (`toggle`, `turn_on`, `turn_off`, `trigger`, `press`, and more), and click **Test** to verify before using the key.

## Webhooks

For automations triggered without an entity or access token, choose **HA Webhook** (`ha_webhook`) and paste the full webhook URL.

## Timeouts and offline cache

| Operation | Behavior |
| :--- | :--- |
| Service call (`home_assistant`) | Times out after **5 seconds**. |
| Webhook (`ha_webhook`) | Times out after **4 seconds**. |
| Entity list cache | Saved in `ha_entities_cache.json` so entities remain browsable when Home Assistant is temporarily offline. |

Because Home Assistant calls originate from the desktop app, they do not work in standalone mode when the app is closed. The pad blinks its LED 5 times to indicate an app-only action.

## Token storage and security

> [!WARNING]
> Your Long-Lived Access Token is stored as **plain text** in `ha_config.json` inside your settings folder (`%APPDATA%\OctoPad` on Windows, `~/.config/octopad` on Linux).

- On **Linux**, file permissions on `ha_config.json` are restricted to your user.
- On **Windows**, the file is not restricted beyond standard user-folder permissions; anyone who can read your `%APPDATA%\OctoPad` folder can read the token.
- The token is never displayed back in the application window after saving.
