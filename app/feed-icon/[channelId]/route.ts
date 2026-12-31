import { getUser } from "@/server/auth";
import { getIcon } from "@/server/icons";

const nothing = (status: number) =>
  new Response(null, { status, headers: { "cache-control": "private, no-store" } });

type Context = { params: Promise<{ channelId: string }> };

export const GET = async (_request: Request, { params }: Context) => {
  const user = await getUser();
  if (!user) return nothing(401);

  const { channelId } = await params;
  // Postgres raises an error for anything else.
  const icon = /^\d{1,9}$/.test(channelId) && (await getIcon(user.id, Number(channelId)));
  if (!icon) return nothing(404);

  return new Response(new Uint8Array(icon.body), {
    headers: {
      "content-type": icon.type,
      // The address has the icon's version, see getSidebar.
      "cache-control": "private, max-age=31536000, immutable",
      // The file comes from a stranger. An SVG opened on its own could run scripts.
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      "x-content-type-options": "nosniff",
    },
  });
};
