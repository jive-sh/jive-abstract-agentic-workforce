/* eslint-disable */
/**
 * Generated `ComponentApi` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type { FunctionReference } from "convex/server";

/**
 * A utility for referencing a Convex component's exposed API.
 *
 * Useful when expecting a parameter like `components.myComponent`.
 * Usage:
 * ```ts
 * async function myFunction(ctx: QueryCtx, component: ComponentApi) {
 *   return ctx.runQuery(component.someFile.someQuery, { ...args });
 * }
 * ```
 */
export type ComponentApi<Name extends string | undefined = string | undefined> =
  {
    reviewV2: {
      complete: FunctionReference<
        "mutation",
        "internal",
        {
          endState: string;
          fields?: any;
          files?: Array<{ name: string; ref: string }>;
          listed?: Array<any>;
          measurements?: {
            agent?: string;
            files: Array<string>;
            fingerprint?: string;
            spend: {
              cacheRead: number;
              cacheWrite: number;
              compiles: number;
              costUsd: number;
              fresh: number;
              output: number;
              requests: number;
            };
            transcripts: Array<{ name: string; ref: string }>;
            used: {
              childCpuSeconds: number;
              filesWritten: number;
              ownCpuSeconds: number;
              peakMemoryMb: number;
            };
          };
          note?: string;
          others?: Array<{
            fields?: any;
            files?: Array<{ name: string; ref: string }>;
            note: string;
            requeue?: { event: string };
            task: string;
            workflow: string;
          }>;
          run: string;
          workflow: string;
        },
        null,
        Name
      >;
      fail: FunctionReference<
        "mutation",
        "internal",
        {
          error: string;
          measurements?: {
            agent?: string;
            files: Array<string>;
            fingerprint?: string;
            spend: {
              cacheRead: number;
              cacheWrite: number;
              compiles: number;
              costUsd: number;
              fresh: number;
              output: number;
              requests: number;
            };
            transcripts: Array<{ name: string; ref: string }>;
            used: {
              childCpuSeconds: number;
              filesWritten: number;
              ownCpuSeconds: number;
              peakMemoryMb: number;
            };
          };
          run: string;
          workflow: string;
        },
        null,
        Name
      >;
      findTasks: FunctionReference<
        "query",
        "internal",
        {
          at?:
            | { line: string }
            | { step: string }
            | { end: string }
            | { inFrontOf: string };
          in: string;
          limit: number;
          run: string;
          where?: any;
          workflow: string;
        },
        any,
        Name
      >;
      heartbeat: FunctionReference<
        "mutation",
        "internal",
        { leaseMs: number; run: string; workflow: string },
        null,
        Name
      >;
      register: FunctionReference<"action", "internal", {}, null, Name>;
      take: FunctionReference<
        "mutation",
        "internal",
        {
          leaseMs: number;
          steps: Array<{ step: string; workflow: string }>;
          worker: string;
        },
        any,
        Name
      >;
    };
    ticking: {
      complete: FunctionReference<
        "mutation",
        "internal",
        {
          endState: string;
          fields?: any;
          files?: Array<{ name: string; ref: string }>;
          listed?: Array<any>;
          measurements?: {
            agent?: string;
            files: Array<string>;
            fingerprint?: string;
            spend: {
              cacheRead: number;
              cacheWrite: number;
              compiles: number;
              costUsd: number;
              fresh: number;
              output: number;
              requests: number;
            };
            transcripts: Array<{ name: string; ref: string }>;
            used: {
              childCpuSeconds: number;
              filesWritten: number;
              ownCpuSeconds: number;
              peakMemoryMb: number;
            };
          };
          note?: string;
          others?: Array<{
            fields?: any;
            files?: Array<{ name: string; ref: string }>;
            note: string;
            requeue?: { event: string };
            task: string;
            workflow: string;
          }>;
          run: string;
          workflow: string;
        },
        null,
        Name
      >;
      counts: FunctionReference<
        "query",
        "internal",
        { workflow: string },
        any,
        Name
      >;
      fail: FunctionReference<
        "mutation",
        "internal",
        {
          error: string;
          measurements?: {
            agent?: string;
            files: Array<string>;
            fingerprint?: string;
            spend: {
              cacheRead: number;
              cacheWrite: number;
              compiles: number;
              costUsd: number;
              fresh: number;
              output: number;
              requests: number;
            };
            transcripts: Array<{ name: string; ref: string }>;
            used: {
              childCpuSeconds: number;
              filesWritten: number;
              ownCpuSeconds: number;
              peakMemoryMb: number;
            };
          };
          run: string;
          workflow: string;
        },
        null,
        Name
      >;
      findTasks: FunctionReference<
        "query",
        "internal",
        {
          at?:
            | { line: string }
            | { step: string }
            | { end: string }
            | { inFrontOf: string };
          in: string;
          limit: number;
          run: string;
          where?: any;
          workflow: string;
        },
        any,
        Name
      >;
      heartbeat: FunctionReference<
        "mutation",
        "internal",
        { leaseMs: number; run: string; workflow: string },
        null,
        Name
      >;
      prune: FunctionReference<
        "action",
        "internal",
        { now?: number },
        any,
        Name
      >;
      register: FunctionReference<"action", "internal", {}, null, Name>;
      remove: FunctionReference<"action", "internal", {}, null, Name>;
      take: FunctionReference<
        "mutation",
        "internal",
        {
          leaseMs: number;
          steps: Array<{ step: string; workflow: string }>;
          worker: string;
        },
        any,
        Name
      >;
      tasksAt: FunctionReference<
        "query",
        "internal",
        {
          paginationOpts: {
            cursor: string | null;
            endCursor?: string | null;
            id?: number;
            maximumBytesRead?: number;
            maximumRowsRead?: number;
            numItems: number;
          };
          place:
            | { line: string }
            | { step: string }
            | { end: string }
            | { inFrontOf: string };
          workflow: string;
        },
        any,
        Name
      >;
    };
    workforce: {
      complete: FunctionReference<
        "mutation",
        "internal",
        {
          endState: string;
          fields?: any;
          files?: Array<{ name: string; ref: string }>;
          listed?: Array<any>;
          measurements?: {
            agent?: string;
            files: Array<string>;
            fingerprint?: string;
            spend: {
              cacheRead: number;
              cacheWrite: number;
              compiles: number;
              costUsd: number;
              fresh: number;
              output: number;
              requests: number;
            };
            transcripts: Array<{ name: string; ref: string }>;
            used: {
              childCpuSeconds: number;
              filesWritten: number;
              ownCpuSeconds: number;
              peakMemoryMb: number;
            };
          };
          note?: string;
          others?: Array<{
            fields?: any;
            files?: Array<{ name: string; ref: string }>;
            note: string;
            requeue?: { event: string };
            task: string;
            workflow: string;
          }>;
          run: string;
          workflow: string;
        },
        null,
        Name
      >;
      counts: FunctionReference<
        "query",
        "internal",
        { workflow: string },
        any,
        Name
      >;
      createTask: FunctionReference<
        "mutation",
        "internal",
        {
          event?: string;
          fields: any;
          files?: Array<{ name: string; ref: string }>;
          workflow: string;
        },
        string,
        Name
      >;
      fail: FunctionReference<
        "mutation",
        "internal",
        {
          error: string;
          measurements?: {
            agent?: string;
            files: Array<string>;
            fingerprint?: string;
            spend: {
              cacheRead: number;
              cacheWrite: number;
              compiles: number;
              costUsd: number;
              fresh: number;
              output: number;
              requests: number;
            };
            transcripts: Array<{ name: string; ref: string }>;
            used: {
              childCpuSeconds: number;
              filesWritten: number;
              ownCpuSeconds: number;
              peakMemoryMb: number;
            };
          };
          run: string;
          workflow: string;
        },
        null,
        Name
      >;
      findTasks: FunctionReference<
        "query",
        "internal",
        {
          at?:
            | { line: string }
            | { step: string }
            | { end: string }
            | { inFrontOf: string };
          in: string;
          limit: number;
          run: string;
          where?: any;
          workflow: string;
        },
        any,
        Name
      >;
      heartbeat: FunctionReference<
        "mutation",
        "internal",
        { leaseMs: number; run: string; workflow: string },
        null,
        Name
      >;
      moveToFront: FunctionReference<
        "mutation",
        "internal",
        { note: string; tasks: Array<string>; workflow: string },
        any,
        Name
      >;
      prune: FunctionReference<
        "action",
        "internal",
        { now?: number },
        any,
        Name
      >;
      register: FunctionReference<"action", "internal", {}, null, Name>;
      remove: FunctionReference<"action", "internal", {}, null, Name>;
      requeueTask: FunctionReference<
        "mutation",
        "internal",
        {
          event: string;
          fields?: any;
          note: string;
          task: string;
          workflow: string;
        },
        null,
        Name
      >;
      setBudgets: FunctionReference<
        "mutation",
        "internal",
        { budgets: { agents: number; cpu: number }; workflow: string },
        null,
        Name
      >;
      setTaskFields: FunctionReference<
        "mutation",
        "internal",
        { fields: any; task: string; workflow: string },
        null,
        Name
      >;
      stepRuns: FunctionReference<
        "query",
        "internal",
        {
          paginationOpts: {
            cursor: string | null;
            endCursor?: string | null;
            id?: number;
            maximumBytesRead?: number;
            maximumRowsRead?: number;
            numItems: number;
          };
          since?: number;
          step: string;
          workflow: string;
        },
        any,
        Name
      >;
      stepStats: FunctionReference<
        "query",
        "internal",
        { since: number; step: string; until?: number; workflow: string },
        any,
        Name
      >;
      subWorkflowTasks: FunctionReference<
        "query",
        "internal",
        { task: string; workflow: string },
        any,
        Name
      >;
      take: FunctionReference<
        "mutation",
        "internal",
        {
          leaseMs: number;
          steps: Array<{ step: string; workflow: string }>;
          worker: string;
        },
        any,
        Name
      >;
      task: FunctionReference<
        "query",
        "internal",
        { task: string; workflow: string },
        any,
        Name
      >;
      tasksAt: FunctionReference<
        "query",
        "internal",
        {
          paginationOpts: {
            cursor: string | null;
            endCursor?: string | null;
            id?: number;
            maximumBytesRead?: number;
            maximumRowsRead?: number;
            numItems: number;
          };
          place:
            | { line: string }
            | { step: string }
            | { end: string }
            | { inFrontOf: string };
          workflow: string;
        },
        any,
        Name
      >;
      workflow: FunctionReference<
        "query",
        "internal",
        { workflow: string },
        any,
        Name
      >;
    };
  };
