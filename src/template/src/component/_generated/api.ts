/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as reviewV2 from "../reviewV2.js";
import type * as ticking from "../ticking.js";
import type * as workforce from "../workforce.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";
import { anyApi, componentsGeneric } from "convex/server";

const fullApi: ApiFromModules<{
  reviewV2: typeof reviewV2;
  ticking: typeof ticking;
  workforce: typeof workforce;
}> = anyApi as any;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
> = anyApi as any;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
> = anyApi as any;

export const components = componentsGeneric() as unknown as {
  orderedQueue: import("@jive-sh/workflow-platform/component/_generated/component.js").ComponentApi<"orderedQueue">;
  budgeted: import("@jive-sh/workflow-platform/component/_generated/component.js").ComponentApi<"budgeted">;
  review: import("@jive-sh/workflow-platform/component/_generated/component.js").ComponentApi<"review">;
  raceQueue: import("@jive-sh/workflow-platform/component/_generated/component.js").ComponentApi<"raceQueue">;
  watched: import("@jive-sh/workflow-platform/component/_generated/component.js").ComponentApi<"watched">;
  ticking: import("@jive-sh/workflow-platform/component/_generated/component.js").ComponentApi<"ticking">;
  priced: import("@jive-sh/workflow-platform/component/_generated/component.js").ComponentApi<"priced">;
  twoStage: import("@jive-sh/workflow-platform/component/_generated/component.js").ComponentApi<"twoStage">;
  merging: import("@jive-sh/workflow-platform/component/_generated/component.js").ComponentApi<"merging">;
  built: import("@jive-sh/workflow-platform/component/_generated/component.js").ComponentApi<"built">;
  named: import("@jive-sh/workflow-platform/component/_generated/component.js").ComponentApi<"named">;
  echoing: import("@jive-sh/workflow-platform/component/_generated/component.js").ComponentApi<"echoing">;
  noting: import("@jive-sh/workflow-platform/component/_generated/component.js").ComponentApi<"noting">;
  requeued: import("@jive-sh/workflow-platform/component/_generated/component.js").ComponentApi<"requeued">;
  flaky: import("@jive-sh/workflow-platform/component/_generated/component.js").ComponentApi<"flaky">;
  listed: import("@jive-sh/workflow-platform/component/_generated/component.js").ComponentApi<"listed">;
  locked: import("@jive-sh/workflow-platform/component/_generated/component.js").ComponentApi<"locked">;
  related: import("@jive-sh/workflow-platform/component/_generated/component.js").ComponentApi<"related">;
  holdable: import("@jive-sh/workflow-platform/component/_generated/component.js").ComponentApi<"holdable">;
  holding: import("@jive-sh/workflow-platform/component/_generated/component.js").ComponentApi<"holding">;
  sender: import("@jive-sh/workflow-platform/component/_generated/component.js").ComponentApi<"sender">;
  gated: import("@jive-sh/workflow-platform/component/_generated/component.js").ComponentApi<"gated">;
};
