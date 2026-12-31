import { getFeedIconRoute } from "@/data/services/pages/feedIconRoute.service";

export const GET = async (
  _request: Request,
  { params }: { params: Promise<{ channelId: string }> }
) => {
  const { data: icon, error } = await getFeedIconRoute((await params).channelId);

  if (error) {
    return new Response(null, {
      status: error === "unauthenticated" ? 401 : 404,
      headers: { "cache-control": "private, no-store" },
    });
  }

  return new Response(new Uint8Array(icon.body), {
    headers: {
      "content-type": icon.type,
      // The address has the icon's version, see readerLayout.service.ts.
      "cache-control": "private, max-age=31536000, immutable",
      // The file comes from a stranger. An SVG opened on its own could run scripts.
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "x-content-type-options": "nosniff",
    },
  });
};
