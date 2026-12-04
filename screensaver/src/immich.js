import { Resolver } from "node:dns/promises";
import fs from "node:fs";
import path from "node:path";
import { DEMO_ALBUM, DEMO_PHOTOS } from "./demo.js";

const HOUR = 60 * 60 * 1000;
const HTTP_NAMES = {
  401: "unauthorized",
  403: "forbidden",
  404: "not-found",
  408: "timeout",
  429: "too-many",
};

export function isEnotfound(error) {
  return error?.code === "ENOTFOUND" || error?.cause?.code === "ENOTFOUND";
}

export function urlForAddress(url, address) {
  const next = new URL(url);
  next.hostname = address;
  return next.toString();
}

export async function magicDnsAddress(hostname) {
  const resolvers = ["100.100.100.100", "[fd7a:115c:a1e0::53]"];
  for (const server of resolvers) {
    const resolver = new Resolver();
    resolver.setServers([server]);
    try {
      const addresses = server.startsWith("[")
        ? await resolver.resolve6(hostname)
        : await resolver.resolve4(hostname);
      if (addresses[0]) return addresses[0];
    } catch {
      // This resolver is not on the tailnet, or it has no record.
    }
  }
  return null;
}

export async function missingPermission(response) {
  try {
    const payload = await response.json();
    const message = typeof payload?.message === "string" ? payload.message : "";
    const match = message.match(/permission:\s*([a-z][a-z.]*)/i);
    return match ? match[1].toLowerCase() : "";
  } catch {
    return "";
  }
}

export function immichFailure(url, error) {
  let host = "unknown";
  try {
    host = new URL(url).hostname || host;
  } catch {
    host = "unknown";
  }
  const status = Number.isInteger(error?.status) ? error.status : "none";
  const code = error?.cause?.code || error?.code;
  const permission = typeof error?.permission === "string" ? error.permission : "";
  let name = "request-failed";
  if (typeof code === "string" && /^[A-Za-z0-9_]+$/.test(code)) name = code;
  else if (error?.name === "AbortError") name = "timeout";
  else if (/^[a-z][a-z.]*$/.test(permission)) name = permission;
  else if (status !== "none") name = HTTP_NAMES[status] || "http";
  return `Immich request failed host=${host} status=${status} error=${name}`;
}

function faceFrom(raw) {
  if (!raw) return null;
  const width = Number(raw.imageWidth) || 0;
  const height = Number(raw.imageHeight) || 0;
  const x1 = Number(raw.boundingBoxX1);
  const y1 = Number(raw.boundingBoxY1);
  const x2 = Number(raw.boundingBoxX2);
  const y2 = Number(raw.boundingBoxY2);
  if (![x1, y1, x2, y2].every(Number.isFinite)) return null;
  const normalized = Math.max(x2, y2) <= 1.5;
  const x = normalized ? x1 : width ? x1 / width : null;
  const y = normalized ? y1 : height ? y1 / height : null;
  const w = normalized ? x2 - x1 : width ? (x2 - x1) / width : null;
  const h = normalized ? y2 - y1 : height ? (y2 - y1) / height : null;
  if (![x, y, w, h].every((value) => Number.isFinite(value) && value >= 0)) return null;
  if (w <= 0 || h <= 0) return null;
  return { x, y, w, h };
}

function facesFromAsset(asset) {
  const people = Array.isArray(asset?.people) ? asset.people : [];
  const faces = [];
  for (const person of people) {
    const boxes = Array.isArray(person?.faces) ? person.faces : [];
    for (const box of boxes) {
      const face = faceFrom(box);
      if (face) faces.push(face);
    }
  }
  return faces;
}

function positive(value) {
  const number = Number(value);
  return number > 0 ? number : 0;
}

export function photoFromAsset(asset) {
  if (!asset?.id || asset.type === "VIDEO") return null;
  const exif = asset.exifInfo || {};
  const width = positive(asset.width) || positive(exif.exifImageWidth) || positive(exif.imageWidth);
  const height = positive(asset.height) || positive(exif.exifImageHeight) || positive(exif.imageHeight);
  if (!(width > 0) || !(height > 0)) return null;
  return {
    id: asset.id,
    width,
    height,
    faces: facesFromAsset(asset),
  };
}

export function assetsFromSearch(payload) {
  const bucket = payload?.assets;
  const items = Array.isArray(bucket?.items) ? bucket.items : Array.isArray(bucket) ? bucket : [];
  const next = bucket?.nextPage;
  const nextPage = typeof next === "number" && next > 0 ? next : typeof next === "string" && /^\d+$/.test(next) ? Number(next) : null;
  return { items, nextPage };
}

export function createImmich(config) {
  const cacheDir = path.join(config.dataDir, "cache");
  let albums = [];
  let albumsAt = 0;
  const collections = new Map();

  async function request(urlPath, options = {}) {
    const accept = typeof options === "string" ? options : options.accept;
    const method = typeof options === "string" ? "GET" : options.method || "GET";
    const payload = typeof options === "string" || options.body == null ? undefined : JSON.stringify(options.body);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    const target = `${config.immichUrl}${urlPath}`;
    const headers = {
      "x-api-key": config.immichApiKey,
      Accept: accept || "application/json",
    };
    if (payload) headers["Content-Type"] = "application/json";
    const init = { method, body: payload, signal: controller.signal, headers };
    try {
      let response;
      try {
        response = await fetch(target, init);
      } catch (error) {
        if (!isEnotfound(error)) throw error;
        const hostname = new URL(config.immichUrl).hostname;
        const address = hostname ? await magicDnsAddress(hostname) : null;
        if (!address) throw error;
        response = await fetch(urlForAddress(target, address), init);
      }
      if (!response.ok) {
        const error = new Error(`status ${response.status}`);
        error.status = response.status;
        error.permission = await missingPermission(response);
        console.error(immichFailure(config.immichUrl, error));
        throw error;
      }
      return response;
    } catch (error) {
      if (!Number.isInteger(error?.status)) console.error(immichFailure(config.immichUrl, error));
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async function listAlbums() {
    if (config.demoPhotos) return [DEMO_ALBUM];
    const stale = Date.now() - albumsAt > HOUR;
    if (albums.length && !stale) return albums;
    try {
      const response = await request("/api/albums");
      const body = await response.json();
      const next = (Array.isArray(body) ? body : [])
        .map((album) => ({
          id: album.id,
          name: album.albumName || album.name || "Album",
          count: album.assetCount ?? null,
        }))
        .filter((album) => album.id);
      albums = next;
      albumsAt = Date.now();
      return albums;
    } catch (error) {
      if (albums.length) return albums;
      throw error;
    }
  }

  async function searchAlbumAssets(albumId) {
    const assets = [];
    let page = 1;
    for (let guard = 0; guard < 100; guard += 1) {
      const response = await request("/api/search/metadata", {
        method: "POST",
        body: { albumIds: [albumId], size: 1000, page },
      });
      const parsed = assetsFromSearch(await response.json());
      assets.push(...parsed.items);
      if (!parsed.nextPage || parsed.nextPage === page || !parsed.items.length) break;
      page = parsed.nextPage;
    }
    return assets;
  }

  async function photosFor(albumId) {
    if (config.demoPhotos || albumId === "demo") return DEMO_PHOTOS.map((photo) => ({ ...photo, faces: [] }));
    const cached = collections.get(albumId);
    if (cached && Date.now() - cached.at < HOUR) return cached.photos;
    try {
      const response = await request(`/api/albums/${encodeURIComponent(albumId)}`);
      const body = await response.json();
      // Current Immich album responses omit assets. Older ones still embed them.
      let assets = Array.isArray(body.assets) ? body.assets : await searchAlbumAssets(albumId);
      if (assets.some((asset) => asset?.type !== "VIDEO" && asset?.id && !photoFromAsset(asset))) {
        assets = await attachFaces(assets);
      }
      const photos = assets.map(photoFromAsset).filter(Boolean);
      collections.set(albumId, { at: Date.now(), photos });
      return photos;
    } catch (error) {
      if (cached) return cached.photos;
      throw error;
    }
  }

  async function attachFaces(assets) {
    const out = [];
    for (const asset of assets) {
      if (asset?.type === "VIDEO" || (Array.isArray(asset?.people) && photoFromAsset(asset))) {
        out.push(asset);
        continue;
      }
      try {
        const response = await request(`/api/assets/${encodeURIComponent(asset.id)}`);
        const detail = await response.json();
        out.push({ ...asset, ...detail, exifInfo: detail.exifInfo || asset.exifInfo });
      } catch {
        out.push(asset);
      }
    }
    return out;
  }

  async function photoPath(id) {
    if (!/^[\w-]+$/.test(id)) return null;
    fs.mkdirSync(cacheDir, { recursive: true });
    const file = path.join(cacheDir, id);
    if (fs.existsSync(file) && fs.statSync(file).size > 0) return file;
    const response = await request(`/api/assets/${encodeURIComponent(id)}/thumbnail?size=preview`, "*/*");
    const bytes = Buffer.from(await response.arrayBuffer());
    const temp = `${file}.tmp`;
    fs.writeFileSync(temp, bytes);
    fs.renameSync(temp, file);
    return file;
  }

  return { listAlbums, photosFor, photoPath };
}

export function imageType(file) {
  const fd = fs.openSync(file, "r");
  const header = Buffer.alloc(12);
  fs.readSync(fd, header, 0, 12, 0);
  fs.closeSync(fd);
  if (header[0] === 0xff && header[1] === 0xd8) return "image/jpeg";
  if (header[0] === 0x89 && header[1] === 0x50) return "image/png";
  if (header.toString("ascii", 0, 4) === "RIFF") return "image/webp";
  if (header.toString("ascii", 0, 5) === "<svg " || header.toString("ascii", 0, 5) === "<?xml") return "image/svg+xml";
  return "application/octet-stream";
}
