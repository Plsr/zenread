import { unstable_cache, updateTag } from "next/cache";
import { supabaseServerClient } from "./supabase";

export const getChannels = async () => {
  const supabase = await supabaseServerClient();
  const userQuery = await supabase.auth.getUser();
  const userId = userQuery.data.user?.id;

  if (!userId) {
    return [];
  }

  return await unstable_cache(
    async () => {
      const res = await supabase.from("channels").select("*");

      if (res.error) {
        throw res.error;
      }

      return res.data;
    },
    ["channels", userId],
    { tags: ["channels"] }
  )();
};

export const addChannel = async (url: string, name: string) => {
  const supabase = await supabaseServerClient();
  await supabase.from("channels").insert({ url, name });
  updateTag("channels");
};
