import { mockApi } from "./mock";
import type { SpaceApi } from "./types";

/** Swap this for a real adapter once the API ships auth and dashboard endpoints. */
export const getApi = (): SpaceApi => mockApi;
export * from "./types";
