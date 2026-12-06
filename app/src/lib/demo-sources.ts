// Re-export of the shared simulated sources (shared/src/demo.ts), typed for the app's
// extra-sources merge.
import { SIMULATED_ITEMS, SIMULATED_SOURCES as SHARED } from "@viberater/shared";
import type { ExtraSourceResult } from "./integrations-api";

export const SIMULATED_SOURCES: ExtraSourceResult[] = SHARED;
export const SIMULATED_ITEM_NAMES: string[] = SIMULATED_ITEMS.map((i) => i.name);
