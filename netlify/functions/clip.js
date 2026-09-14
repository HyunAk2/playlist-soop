const clipCache = new Map();
const CACHE_TTL_MS = 60 * 60 * 1000;
const CACHE_MAX_ITEMS = 200;
const inFlight = new Map();

function pruneCache() {
  if (clipCache.size <= CACHE_MAX_ITEMS) return;
  const sorted = Array.from(clipCache.entries()).sort((a, b) => a[1].createdAt - b[1].createdAt);
  sorted.slice(0, clipCache.size - CACHE_MAX_ITEMS).forEach(([key]) => clipCache.delete(key));
}

exports.handler = async (event) => {
  const id = String(event.queryStringParameters?.id || "").replace(/\D/g, "");
  if (!id) {
    return json({ error: "missing id" }, 400);
  }

  const now = Date.now();
  const cached = clipCache.get(id);
  if (cached && now < cached.expiresAt) {
    return json(cached.payload);
  }

  const inFlightPromise = inFlight.get(id);
  if (inFlightPromise) return inFlightPromise;

  const fetchWork = (async () => {
    try {
      const body = new URLSearchParams({ nTitleNo: id, nApiLevel: "10" });
      const response = await fetch("https://api.m.afreecatv.com/station/video/a/view", {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          "referer": `https://vod.sooplive.com/player/${id}`,
          "user-agent": "Mozilla/5.0",
        },
        body,
      });

      if (!response.ok) {
        return json({ error: "soop api failed", status: response.status }, 502);
      }

      const apiPayload = await response.json();
      const data = apiPayload?.data;
      const file = data?.files?.[0];
      const quality = file?.quality_info || [];
      const best =
        quality.find((item) => item.name === "hd4k") ||
        quality.find((item) => item.name === "original") ||
        quality.find((item) => item.file) ||
        null;
      const hls = best?.file || file?.file || "";
      const mp4 = String(file?.mp4_path || "").replace(/^http:\/\//, "https://");

      if (!hls && !mp4) {
        return json({ error: "no playable file" }, 404);
      }

      const clipPayload = {
        id,
        title: data?.title || data?.full_title || "SOOP 클립",
        creator: data?.copyright_nickname || data?.writer_nick || "SOOP",
        duration: Math.max(1, Math.round(Number(data?.total_file_duration || file?.duration || 0) / 1000)),
        thumb: data?.thumb || "",
        hls,
        mp4,
      };

    clipCache.set(id, { payload: clipPayload, expiresAt: now + CACHE_TTL_MS, createdAt: now });
      pruneCache();

      return json(clipPayload);
    } catch (error) {
      return json({ error: String(error?.message || error) }, 500);
    }
  })();
  inFlight.set(id, fetchWork);

  try {
    return await fetchWork;
  } finally {
    inFlight.delete(id);
  }

};

function json(data, statusCode = 200) {
  return {
    statusCode,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      "cache-control": "public, max-age=3600",
    },
    body: JSON.stringify(data),
  };
}
