import { headers } from "next/headers";
import { visitorFrom } from "@/lib/visitor";

// Who to count attempts for
export const getVisitor = async () =>
  visitorFrom((await headers()).get("x-forwarded-for"));
