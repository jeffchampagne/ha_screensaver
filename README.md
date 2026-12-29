# Screensaver

One local page for two tablets. Fully Kiosk loads the same address in portrait or landscape. The page fills the photo area from the selected Immich albums at a uniform scale, using a collage when that crops less, and it draws the clock, indoor temperature, and weather from Home Assistant.

With no Immich key and no Home Assistant token, the page runs in demo mode: an America/New_York clock, a sample indoor reading and sample weather, and original stand-in drawings.

The Home Assistant app store reads `repository.yaml` here and the add-on in `screensaver/`.

## Run

```bash
cd screensaver
node src/server.js
```

Open http://127.0.0.1:8787/ . Setup is http://127.0.0.1:8787/setup . Arrange is http://127.0.0.1:8787/edit . `?tablet=kitchen` keeps a separate album, interval, forecast, and layout for that name. The bare address uses the shared profile.

The editor drags the clock, date, indoor temperature, weather strip, and photo fields, and resizes them from the corners. Each element has an edit button and a delete button. Add inserts another one of those same elements. Portrait and landscape are stored separately in `data/settings.json` with the other slideshow settings, so a reboot keeps the layout.

```bash
cd screensaver
npm test
```

## Configure

From `screensaver/`, copy `example-config.json` to `config.json`, or set environment variables. The tablet never receives the Immich key or the Home Assistant token.

The Immich API key is created in Immich under Account Settings, API Keys. It needs album read, asset read, and asset view. Asset view is what returns the picture. Album read and asset read alone are not enough. No upload, edit, delete, share, download, or admin.

Indoor temperature, weather, sun, moon, and climate are chosen on the setup page and saved in `data/settings.json` with the other server settings. Moon starts blank, and the page computes the phase until a moon entity is chosen. Climate starts blank. A chip under the indoor temperature shows only while that climate entity is heating or cooling. With a Home Assistant token, the page lists the live entities for each role. Without one, type an entity id. Generic placeholders are `sensor.indoor_temperature`, `weather.local`, and `sun.local`.

The environment variables below can seed those roles until the setup page saves a choice. A saved choice replaces them, including a blank moon.

| Variable | Role |
| --- | --- |
| `IMMICH_URL` | Immich base URL |
| `IMMICH_API_KEY` | Immich API key |
| `HA_URL` | Home Assistant base URL |
| `HA_TOKEN` | Long-lived access token |
| `HA_INDOOR_TEMPERATURE` | Indoor temperature entity |
| `HA_WEATHER` | Weather entity |
| `HA_SUN` | Sun entity |
| `HA_MOON` | Moon entity, optional. Leave blank and the page computes the phase |
| `HA_CLIMATE` | Climate entity, optional. Leave blank and no heating or cooling chip is shown |
| `PORT` | Listen port, default 8787 |

`config.json` and `data/` are not committed. Saved slideshow settings live in `data/settings.json`. Once the sun entity's next setting rolls to tomorrow, the page keeps the sunset clock it learned for today. A process that starts after that roll shows the clock time still on the sun entity instead of dropping the line. The remembered time is stored in `data/sunset.json`.

## Docker

The image is the same one the add-on builds. This repo does not install or start it.

```bash
docker build -t ha-screensaver screensaver
docker run --rm -p 8787:8787 -v ha-screensaver-data:/app/data --env-file .env ha-screensaver
```

## Home Assistant add-on

`repository.yaml` is the app-store manifest. The add-on itself is the `screensaver` folder: `config.yaml`, the `Dockerfile`, and the server. The slug is `screensaver` and the page is published on port 8787. The configuration panel has the Home Assistant URL, the token, the Immich URL, the Immich key, and the port. All of the secrets start blank, which leaves the page in demo mode. The editor stays at `/edit`.

In Home Assistant, open Settings, then Apps (Add-ons), then the store menu, then Repositories, and add `https://github.com/jeffchampagne/ha_screensaver`. Screensaver shows up in that store. Start it from that page. Nothing in this repo installs it or restarts Home Assistant.

To install it as a local add-on instead, copy the `screensaver` folder to `/addons/screensaver` on the Home Assistant machine so `config.yaml` and the `Dockerfile` are in that folder, then reload the store.

The panel port is the port the server listens on. The add-on publishes 8787 on the host. If you change the port, set the add-on network port to the same number. The page is `http://<home-assistant-host>:8787/`. Entity ids are not part of the add-on config. Choose them on the setup page.

## Frames

The page looks ahead and tries, in order: one photo, two equal cells, two unequal cells, three equal cells, one wide photo plus a pair, then a two-by-two. It keeps the first arrangement where every photo loses at most about 8% and no Immich face box is cut. Otherwise it keeps the smallest crop still under about 15% with the faces intact. Past that, the photos are shown whole on a black mat. A slide is one composed frame. The default interval is 15 seconds.

While a slide holds more than one photo, its photos are replaced one at a time. A photo slides out of its cell and a new one is already underneath. The order and the timing are random, and each photo stays up for about one interval. The slide directions come from the selected transitions, or any direction when none of those is a slide. A new photo has to suit the cell with its faces intact. After each photo has been replaced four times, or sooner when nothing else in the album fits, the page moves on to the next slide so photos of other shapes get a turn.

## Google TV

`tv/` is a screensaver for a Google TV Streamer. Android starts it when the television is idle, and it loads this same page in a full-screen WebView. The address is typed on the device. The add-on is unchanged. See `tv/README.md`. The debug APK is `tv/ha-screensaver-debug.apk`.
