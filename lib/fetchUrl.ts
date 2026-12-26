import dns from "node:dns/promises";
import http, { type IncomingHttpHeaders, type IncomingMessage } from "node:http";
import https from "node:https";
import { BlockList, type LookupFunction } from "node:net";
import { pipeline } from "node:stream/promises";
import { createBrotliDecompress, createGunzip } from "node:zlib";

const TIMEOUT = 8_000;
const MAX_REDIRECTS = 5;
const MAX_BYTES = 10 * 1024 * 1024;

// The message is written for the person who entered the URL.
export class LoadError extends Error {}

export type Response = {
  url: string; // after redirects
  movedTo: string | null; // where permanent redirects lead, before any other
  status: number;
  headers: IncomingHttpHeaders;
  body: Buffer; // decompressed; empty unless the status is 2xx
};

// https://www.iana.org/assignments/iana-ipv4-special-registry
const blocked4 = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8], // unspecified, "this network"
  ["10.0.0.0", 8],
  ["100.64.0.0", 10], // carrier-grade NAT
  ["127.0.0.0", 8],
  ["169.254.0.0", 16], // link-local, cloud metadata
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24], // documentation
  ["192.88.99.0", 24], // 6to4 relays
  ["192.168.0.0", 16],
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // documentation
  ["203.0.113.0", 24], // documentation
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved, broadcast
] as const) {
  blocked4.addSubnet(network, prefix, "ipv4");
}

// Only 2000::/3 is public. That leaves out loopback, link-local, unique local,
// multicast, IPv4-mapped (::ffff:0:0/96) and NAT64 (64:ff9b::/96) addresses.
const global6 = new BlockList();
global6.addSubnet("2000::", 3, "ipv6");
const blocked6 = new BlockList();
blocked6.addSubnet("2001::", 23, "ipv6"); // Teredo and other special uses
blocked6.addSubnet("2001:db8::", 32, "ipv6"); // documentation
blocked6.addSubnet("2002::", 16, "ipv6"); // 6to4, wraps any IPv4 address
blocked6.addSubnet("3fff::", 20, "ipv6"); // documentation

export const isPublicAddress = (address: string, family: number) =>
  family === 4
    ? !blocked4.check(address, "ipv4")
    : global6.check(address, "ipv6") && !blocked6.check(address, "ipv6");

// Resolves once and returns a lookup that can only give those answers, so DNS
// cannot change between the check and the connection. IP literals pass through
// here too: Node would connect to them without calling a lookup.
const checkedLookup = async (hostname: string): Promise<LookupFunction> => {
  const addresses = await dns.lookup(hostname.replace(/^\[|\]$/g, ""), {
    all: true,
  });

  if (
    process.env.ALLOW_PRIVATE_FEEDS !== "true" &&
    !addresses.every((a) => isPublicAddress(a.address, a.family))
  ) {
    throw new LoadError("This address is not on the public internet");
  }

  return (_hostname, options, callback) =>
    options.all
      ? callback(null, addresses)
      : callback(null, addresses[0].address, addresses[0].family);
};

const request = async (
  url: URL,
  headers: Record<string, string>,
  signal: AbortSignal
) => {
  const lookup = await checkedLookup(url.hostname);

  return new Promise<IncomingMessage>((resolve, reject) => {
    (url.protocol === "https:" ? https : http)
      .get(
        url,
        {
          // A new connection each time: a pooled one would skip the lookup.
          agent: false,
          lookup,
          signal,
          headers: {
            accept:
              "application/atom+xml, application/rss+xml, application/xml;q=0.9, */*;q=0.8",
            "accept-encoding": "gzip, br",
            "user-agent": "zenread (RSS reader)",
            ...headers,
          },
        },
        resolve
      )
      .on("error", reject);
  });
};

const readBody = async (res: IncomingMessage, signal: AbortSignal) => {
  const chunks: Buffer[] = [];
  let size = 0;
  const collect = async (source: AsyncIterable<Buffer>) => {
    for await (const chunk of source) {
      size += chunk.length;
      if (size > MAX_BYTES) throw new Error("Too large");
      chunks.push(chunk);
    }
  };

  const encoding = res.headers["content-encoding"]?.trim().toLowerCase();
  try {
    if (!encoding || encoding === "identity") {
      await pipeline(res, collect, { signal });
    } else if (encoding === "gzip" || encoding === "x-gzip") {
      await pipeline(res, createGunzip(), collect, { signal });
    } else if (encoding === "br") {
      await pipeline(res, createBrotliDecompress(), collect, { signal });
    } else {
      throw new Error(`Unsupported content encoding: ${encoding}`);
    }
  } catch (error) {
    // Checked here because pipeline can replace the error thrown in collect.
    throw size > MAX_BYTES
      ? new LoadError("This page or feed is too large")
      : error;
  }

  return Buffer.concat(chunks);
};

const follow = async (
  start: string,
  headers: Record<string, string>,
  signal: AbortSignal
): Promise<Response> => {
  let url = URL.parse(start);
  let movedTo: string | null = null;
  let permanent = true;

  for (let hops = 0; hops <= MAX_REDIRECTS; hops++) {
    if (
      !url ||
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password
    ) {
      throw new LoadError("Only plain http:// and https:// URLs can be loaded");
    }

    const res = await request(url, headers, signal);
    const status = res.statusCode ?? 0;
    const { location } = res.headers;

    if ([301, 302, 303, 307, 308].includes(status) && location) {
      res.destroy();
      url = URL.parse(location, url);
      permanent &&= status === 301 || status === 308;
      if (permanent) movedTo = url?.href ?? null;
      continue;
    }

    const ok = status >= 200 && status < 300;
    if (!ok) res.destroy();

    return {
      url: url.href,
      movedTo,
      status,
      headers: res.headers,
      body: ok ? await readBody(res, signal) : Buffer.alloc(0),
    };
  }

  throw new LoadError("This URL redirects too many times");
};

// The only way to request a URL that came from a user or a feed: it refuses
// addresses outside the public internet, on every redirect. Returns whatever
// status the server gave and throws a LoadError for everything else.
export const fetchUrl = async (
  url: string,
  headers: Record<string, string> = {}
): Promise<Response> => {
  // One deadline for DNS, all redirects and the whole body.
  const signal = AbortSignal.timeout(TIMEOUT);

  try {
    return await Promise.race([
      follow(url, headers, signal),
      // DNS lookups cannot be aborted, so stop waiting for them instead.
      new Promise<never>((_resolve, reject) =>
        signal.addEventListener("abort", () => reject(signal.reason))
      ),
    ]);
  } catch (error) {
    if (error instanceof LoadError) throw error;
    throw new LoadError(
      signal.aborted
        ? "The server took too long to respond"
        : "Could not get a response from this address",
      { cause: error }
    );
  }
};
