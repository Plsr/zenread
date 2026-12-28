import { cache } from "react";
import * as settings from "@/data/repositories/settings.repo";

// Once per request, though several layouts and pages ask.
export const getSettings = cache(settings.getSettings);
