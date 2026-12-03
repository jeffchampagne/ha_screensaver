# Screensaver

One local page for two tablets. Fully Kiosk loads the same address in portrait or landscape. The page composes a frame from an Immich album so a photo is not cover-cropped just because the next file is the wrong shape, and it draws the clock, indoor temperature, and weather from Home Assistant.

With no Immich key and no Home Assistant token, the page runs in demo mode: an America/New_York clock, a sample indoor reading and sample weather, and original stand-in drawings.

## Run

```bash
node src/server.js
```

Open http://127.0.0.1:8787/ . Setup is http://127.0.0.1:8787/setup . Arrange is http://127.0.0.1:8787/edit . `?tablet=kitchen` keeps a separate album, interval, forecast, and layout for that name. The bare address uses the shared profile.

The editor drags the clock, date, indoor temperature, weather strip, and photo fields, and resizes them from the corners. Each element has an edit button and a delete button. Add inserts another one of those same elements. Portrait and landscape are stored separately in `data/settings.json` with the other slideshow settings, so a reboot keeps the layout.

```bash
npm test
```

## Configure

Copy `config.example.json` to `config.json`, or set environment variables. Leave a role blank to omit it. Moon phase is computed from the date when no moon entity is set. The tablet never receives the Immich key or the Home Assistant token.

| Variable | Role |
| --- | --- |
| `IMMICH_URL` | Immich base URL |
| `IMMICH_API_KEY` | Immich API key |
| `HA_URL` | Home Assistant base URL |
| `HA_TOKEN` | Long-lived access token |
| `HA_INDOOR_TEMPERATURE` | Indoor temperature entity |
| `HA_WEATHER` | Weather entity |
| `HA_SUN` | Sun entity |
| `HA_MOON` | Moon entity, optional |
| `PORT` | Listen port, default 8787 |

`config.json` and `data/` are not committed. Saved slideshow settings live in `data/settings.json`.

## Docker

The container is meant to run beside Home Assistant. This repo does not install it.

```bash
docker build -t ha-screensaver .
docker run --rm -p 8787:8787 -v ha-screensaver-data:/app/data --env-file .env ha-screensaver
```

## Frames

The page looks ahead and tries, in order: one photo, two equal cells, two unequal cells, three equal cells, one wide photo plus a pair, then a two-by-two. It keeps the first arrangement where every photo loses at most about 8% and no Immich face box is cut. Otherwise it keeps the smallest crop still under about 15% with the faces intact. Past that, the photos are shown whole on a black mat. A slide is one composed frame. The default interval is 15 seconds.
