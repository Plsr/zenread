import { getOperator } from "@/data/context/operator";
import type { Operator, Result } from "@/lib/types";

export const getPrivacyPage = async (): Promise<Result<Operator>> => ({
  data: await getOperator(),
});
