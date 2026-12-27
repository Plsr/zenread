import { headers } from "next/headers";
import { cache } from "react";
import { getSession } from "@/data/repositories/auth.repo";

export const getUser = cache(async () => (await getSession(await headers()))?.user);

export const getUserId = async () => (await getUser())?.id;
