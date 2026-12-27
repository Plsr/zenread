import { getOperator } from "@/data/context/operator";
import { getUserId } from "@/data/context/session";
import type { Operator, Result } from "@/lib/types";

export const getLandingPage = async (): Promise<
  Result<{ signedIn: boolean; operator: Operator }>
> => ({
  data: { signedIn: Boolean(await getUserId()), operator: await getOperator() },
});
