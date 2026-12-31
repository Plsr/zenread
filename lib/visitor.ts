import { isIPv6 } from "node:net";

// The address to limit by, from an X-Forwarded-For header. Only the last entry
// counts: our proxy adds it, everything before it can be made up by the client.
// Behind a second proxy (a CDN) this is that proxy's address, shared by many.
export const visitorFrom = (forwardedFor: string | null) => {
  const ip = (forwardedFor?.split(",").at(-1)?.trim() ?? "").replace(/^::ffff:(?=[\d.]+$)/i, "");

  if (!isIPv6(ip)) return ip || "unknown";

  // One IPv6 customer gets at least a /64, so the first four groups identify them.
  const [head = [], tail] = new URL(`http://[${ip.split("%")[0]}]`).hostname
    .slice(1, -1)
    .split("::")
    .map((part) => part.split(":").filter(Boolean));
  const zeros = tail ? Array.from({ length: 8 - head.length - tail.length }, () => "0") : [];
  return [...head, ...zeros, ...(tail ?? [])].slice(0, 4).join(":") + "::/64";
};
