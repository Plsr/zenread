import { getHealthRoute } from "@/data/services/pages/healthRoute.service";

// For an uptime monitor. Public, so it says nothing about the cause.
export const GET = async () => {
  const { error } = await getHealthRoute();
  if (!error) return new Response("ok");

  console.error("Health check failed:", error);
  return new Response("unavailable", { status: 503 });
};
