function firstForwardedIp(value) {
  if (typeof value !== "string" || value.trim() === "") return "";
  const first = value.split(",")[0]?.trim() || "";
  return first.replace(/^\[|\]$/g, "");
}

function normalizeIp(raw) {
  if (typeof raw !== "string") return "";
  const ip = raw.trim();
  if (!ip) return "";
  if (ip.startsWith("::ffff:")) return ip.slice(7);
  return ip;
}

function getClientIp(req) {
  if (!req) return "";

  // Cloud/CDN
  const cfIp = normalizeIp(req.headers["cf-connecting-ip"]);
  if (cfIp) return cfIp;

  // Standard proxy headers
  const xff = normalizeIp(firstForwardedIp(req.headers["x-forwarded-for"]));
  if (xff) return xff;

  const realIp = normalizeIp(req.headers["x-real-ip"]);
  if (realIp) return realIp;

  // Some providers
  const trueClient = normalizeIp(req.headers["true-client-ip"]);
  if (trueClient) return trueClient;

  // Express fallbacks
  const expressIp = normalizeIp(req.ip);
  if (expressIp) return expressIp;

  const socketIp = normalizeIp(req.socket && req.socket.remoteAddress);
  if (socketIp) return socketIp;

  const connIp = normalizeIp(req.connection && req.connection.remoteAddress);
  return connIp || "";
}

module.exports = { getClientIp };

