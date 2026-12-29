import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defaultLayout } from "./board.js";
import { loadConfig, profileFrom } from "./config.js";
import { DEMO_READING } from "./demo.js";
import { pageFrames, shuffle } from "./frames.js";
import { createHomeAssistant } from "./ha.js";
import { createImmich, imageType } from "./immich.js";
import { pickCell } from "./layout.js";
import { createSettings, forecastLength } from "./settings.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = path.join(root, "public");
const config = loadConfig(root);
const settings = createSettings(path.join(config.dataDir, "settings.json"));
const immich = createImmich(config);
const home = createHomeAssistant(config);

function activeRoles() {
  return settings.getRoles() || config.roles;
}

home.setRoles(activeRoles());

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
};

function send(response, status, body, type = "application/json; charset=utf-8") {
  const payload = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === "string" ? body : JSON.stringify(body));
  response.writeHead(status, {
    "Content-Type": type,
    "Content-Length": payload.length,
    "Cache-Control": type.startsWith("application/json") ? "no-store" : "public, max-age=3600",
  });
  response.end(payload);
}

function sendJson(response, status, body) {
  send(response, status, body, "application/json; charset=utf-8");
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > 256_000) {
        reject(new Error("body"));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => {
      if (!chunks.length) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(new Error("json"));
      }
    });
    request.on("error", reject);
  });
}

function reading() {
  if (config.demoHome) return { ...DEMO_READING, stale: false };
  return home.snapshot();
}

async function albumList() {
  try {
    return { albums: await immich.listAlbums(), failed: false };
  } catch {
    return { albums: [], failed: true };
  }
}

function effectiveSettings(profile, albums, failed) {
  const stored = settings.get(profile);
  let albumIds = stored.albumIds;
  if (!failed) {
    const known = new Set(albums.map((album) => album.id));
    albumIds = albumIds.filter((id) => known.has(id));
    if (!albumIds.length && config.demoPhotos && known.has("demo")) albumIds = ["demo"];
  }
  return { ...stored, albumIds, albumId: albumIds[0] || null };
}

async function photosForAlbums(ids) {
  const lists = await Promise.all(
    ids.map(async (id) => {
      try {
        return await immich.photosFor(id);
      } catch {
        return null;
      }
    }),
  );
  if (lists.every((list) => list == null)) throw new Error("albums");
  const seen = new Set();
  const photos = [];
  for (const list of lists) {
    if (!list) continue;
    for (const photo of list) {
      if (!photo?.id || seen.has(photo.id)) continue;
      seen.add(photo.id);
      photos.push(photo);
    }
  }
  return photos;
}

async function stateFor(profile) {
  const listed = await albumList();
  const current = effectiveSettings(profile, listed.albums, listed.failed);
  const needsSetup = !current.albumIds.length;
  return {
    demoPhotos: config.demoPhotos,
    demoHome: config.demoHome,
    profile,
    settings: current,
    defaults: defaultLayout(),
    needsSetup,
    roles: activeRoles(),
    albums: listed.albums,
    albumsFailed: listed.failed,
    reading: reading(),
    forecastLengths: {
      portrait: forecastLength(current.forecast, true),
      landscape: forecastLength(current.forecast, false),
    },
  };
}

function withUrl(cell) {
  return {
    ...cell,
    url: config.demoPhotos || cell.photoId === "demo" ? `/photos/${cell.photoId}.svg` : `/api/photo/${cell.photoId}`,
  };
}

function idList(value) {
  return (value || "")
    .split(",")
    .map((id) => id.trim())
    .filter((id) => /^[\w-]+$/.test(id));
}

function screenFrom(url) {
  const width = Number(url.searchParams.get("width"));
  const height = Number(url.searchParams.get("height"));
  if (!(width >= 200) || !(height >= 200) || width > 8000 || height > 8000) return null;
  const screen = { width, height };
  const reserved = coverRegions(url.searchParams.get("cover"));
  if (reserved) screen.reserved = reserved;
  return screen;
}

function withUrls(frame) {
  return {
    id: frame.id,
    fit: frame.fit,
    name: frame.name,
    cells: frame.cells.map(withUrl),
  };
}

// One new photo for one cell of a grid that is already up. A null cell means
// nothing in the album fits there.
async function cellFor(url, profile) {
  const screen = screenFrom(url);
  const [x, y, w, h] = (url.searchParams.get("cell") || "").split(",").map(Number);
  const inside = [x, y, w, h].every((number) => number >= 0 && number <= 1) && w > 0 && h > 0;
  if (!screen || !inside) return { status: 400, body: { error: "size" } };
  const listed = await albumList();
  const current = effectiveSettings(profile, listed.albums, listed.failed);
  if (!current.albumIds.length) return { status: 200, body: { cell: null } };
  let photos;
  try {
    photos = await photosForAlbums(current.albumIds);
  } catch {
    return { status: 200, body: { cell: null, failed: true } };
  }
  const cell = pickCell(shuffle(photos, Math.random), screen, { x, y, w, h }, {
    crop: Number(url.searchParams.get("crop")),
    skip: idList(url.searchParams.get("skip")),
    shown: idList(url.searchParams.get("shown")),
  });
  return { status: 200, body: { cell: cell && withUrl(cell) } };
}

async function framesFor(url, profile) {
  const screen = screenFrom(url);
  if (!screen) return { status: 400, body: { error: "size" } };
  const listed = await albumList();
  const current = effectiveSettings(profile, listed.albums, listed.failed);
  if (!current.albumIds.length) {
    return { status: 200, body: { frames: [], empty: false, needsSetup: true, cursor: 0, seed: 1, total: 0 } };
  }
  let photos;
  try {
    photos = await photosForAlbums(current.albumIds);
  } catch {
    return { status: 200, body: { frames: [], failed: true, cursor: 0, seed: 1, total: 0 } };
  }
  const skip = new Set(idList(url.searchParams.get("skip")));
  const usable = photos.filter((photo) => !skip.has(photo.id));
  if (!usable.length) {
    return {
      status: 200,
      body: { frames: [], empty: photos.length === 0, failed: photos.length > 0 && usable.length === 0, cursor: 0, seed: 1, total: 0 },
    };
  }
  const seed = Math.max(1, Number(url.searchParams.get("seed")) || 1);
  const cursor = Math.max(0, Number(url.searchParams.get("cursor")) || 0);
  const count = Math.min(20, Math.max(1, Number(url.searchParams.get("count")) || 10));
  const page = pageFrames({
    photos: usable,
    screen,
    seed,
    cursor,
    count,
  });
  return {
    status: 200,
    body: {
      ...page,
      empty: false,
      failed: false,
      frames: page.frames.map(withUrls),
    },
  };
}

function coverRegions(value) {
  if (value == null || value === "") return undefined;
  if (value === "none") return [];
  const regions = [];
  for (const part of value.split(";")) {
    const nums = part.split(",").map(Number);
    if (nums.length !== 4 || nums.some((number) => !Number.isFinite(number))) continue;
    const [x, y, w, h] = nums.map((number) => Math.min(1, Math.max(0, number)));
    if (w <= 0 || h <= 0) continue;
    regions.push({ x, y, w, h });
    if (regions.length >= 12) break;
  }
  return regions;
}

function safePublic(urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?")[0]);
  const relative = decoded.replace(/^\/+/, "");
  const file = path.resolve(publicDir, relative);
  if (!file.startsWith(publicDir + path.sep) && file !== publicDir) return null;
  return file;
}

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
    const profile = profileFrom(url.searchParams.get("tablet"));

    if (request.method === "GET" && url.pathname === "/api/health") {
      sendJson(response, 200, { ok: true, demoPhotos: config.demoPhotos, demoHome: config.demoHome });
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/state") {
      sendJson(response, 200, await stateFor(profile));
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/reading") {
      sendJson(response, 200, reading());
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/entities") {
      sendJson(response, 200, await home.listRoleChoices());
      return;
    }

    if (request.method === "PUT" && url.pathname === "/api/settings") {
      const patch = await readBody(request);
      const listed = await albumList();
      if (!listed.failed) {
        const known = new Set(listed.albums.map((album) => album.id));
        const requested = Array.isArray(patch.albumIds)
          ? patch.albumIds
          : Object.prototype.hasOwnProperty.call(patch, "albumId") && patch.albumId
            ? [patch.albumId]
            : [];
        if (requested.some((id) => id && !known.has(id))) {
          sendJson(response, 400, { error: "album" });
          return;
        }
      }
      try {
        if (Object.prototype.hasOwnProperty.call(patch, "roles")) {
          home.setRoles(settings.setRoles(patch.roles));
        }
        const profileKeys = ["albumId", "albumIds", "intervalSec", "forecast", "transition", "transitions", "transitionMs", "confettiSize", "layout"];
        const saved = profileKeys.some((key) => Object.prototype.hasOwnProperty.call(patch, key))
          ? settings.set(profile, patch)
          : settings.get(profile);
        const current = effectiveSettings(profile, listed.albums, listed.failed);
        sendJson(response, 200, {
          settings: { ...saved, albumId: current.albumId, albumIds: current.albumIds },
          roles: activeRoles(),
          needsSetup: !current.albumIds.length,
          forecastLengths: {
            portrait: forecastLength(current.forecast, true),
            landscape: forecastLength(current.forecast, false),
          },
        });
      } catch {
        sendJson(response, 400, { error: "settings" });
      }
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/frames") {
      const result = await framesFor(url, profile);
      sendJson(response, result.status, result.body);
      return;
    }

    if (request.method === "GET" && url.pathname === "/api/cell") {
      const result = await cellFor(url, profile);
      sendJson(response, result.status, result.body);
      return;
    }

    if (request.method === "GET" && url.pathname.startsWith("/api/photo/")) {
      const id = url.pathname.slice("/api/photo/".length);
      if (config.demoPhotos || !/^[\w-]+$/.test(id)) {
        sendJson(response, 404, { error: "photo" });
        return;
      }
      try {
        const file = await immich.photoPath(id);
        if (!file) {
          sendJson(response, 404, { error: "photo" });
          return;
        }
        send(response, 200, fs.readFileSync(file), imageType(file));
      } catch {
        sendJson(response, 404, { error: "photo" });
      }
      return;
    }

    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
      send(response, 200, fs.readFileSync(path.join(publicDir, "index.html")), TYPES[".html"]);
      return;
    }

    if (request.method === "GET" && (url.pathname === "/setup" || url.pathname === "/setup.html")) {
      send(response, 200, fs.readFileSync(path.join(publicDir, "setup.html")), TYPES[".html"]);
      return;
    }

    if (request.method === "GET" && (url.pathname === "/edit" || url.pathname === "/edit.html")) {
      send(response, 200, fs.readFileSync(path.join(publicDir, "edit.html")), TYPES[".html"]);
      return;
    }

    if (request.method === "GET") {
      const file = safePublic(url.pathname);
      if (file && fs.existsSync(file) && fs.statSync(file).isFile()) {
        const ext = path.extname(file).toLowerCase();
        send(response, 200, fs.readFileSync(file), TYPES[ext] || "application/octet-stream");
        return;
      }
    }

    sendJson(response, 404, { error: "not-found" });
  } catch {
    sendJson(response, 500, { error: "server" });
  }
});

home.start();
server.listen(config.port, "0.0.0.0", () => {
  const photos = config.demoPhotos ? "demo photos" : "Immich";
  const weather = config.demoHome ? "demo weather" : "Home Assistant";
  console.log(`Screensaver listening on http://0.0.0.0:${config.port} (${photos}, ${weather})`);
});
