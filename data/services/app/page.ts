import { getUserId } from "@/data/context/session";

export const getLandingPage = async () => ({ signedIn: Boolean(await getUserId()) });
