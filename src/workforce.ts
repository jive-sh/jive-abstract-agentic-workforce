import {
  actionGeneric,
  createFunctionHandle,
  internalMutationGeneric,
  makeFunctionReference,
  mutationGeneric,
  paginationOptsValidator,
  type GenericDataModel,
  type GenericQueryCtx,
  queryGeneric,
} from "convex/server"
import { ConvexError, v } from "convex/values"
import { Result } from "effect"
import type { ComponentApi } from "@jive-sh/workflow-platform/component/_generated/component.js"
import type { Workflow } from "@jive-sh/workflow-platform"
import {
  budgetsValidator,
  parentRefValidator,
  placeRefValidator,
  resumableEndsOf,
  type StepAccessGraph,
  stepMeasurementsValidator,
  taskFileValidator,
} from "@jive-sh/workflow-platform"
import { resourceConnectionValidator, unboundResourceValidator, WorkforceResources } from "./resources"
import { encodedTaskFields } from "./task-fields"

export { encodedTaskFields } from "./task-fields"

/** One workflow a workforce runs: its definition, and its component installed in the workforce app under the workflow's name. */
export interface InstalledWorkflow {
  readonly definition: Workflow.WorkflowDefinition<any, any>
  readonly component: ComponentApi<any>
}

const stepsValidator = v.array(v.object({ workflow: v.string(), step: v.string() }))

/** A place of a workflow, as the platform stores it (`step:`, `end:` or `line:`), in words. */
const placeInWords = (place: string): string =>
  place.startsWith("step:")
    ? `in step ${place.slice("step:".length)}`
    : place.startsWith("end:")
      ? `waits at its end state "${place.slice("end:".length)}"`
      : `waiting on line ${place.slice("line:".length)}`

/**
 * The Convex functions of a workforce: the app that installs the components of the workflows it runs. Clients and
 * workers call only these; each call is routed to the component of the workflow it names. The workforce also carries
 * tasks between workflows: a sub-workflow step in one component schedules `startSubWorkflowTasks`, which creates the
 * tasks in the sub-workflow's component, and a sub-workflow task's end schedules `subWorkflowTaskEnded`, which tells
 * the parent's component. `module` is the app module that exports these functions, so their handles can be made.
 * Task fields are checked against each workflow's task schema here, at the boundary.
 */
/** How many sub-workflow tasks one transaction makes: each costs two component calls, about 50 ms each on a loaded machine. */
const SUB_WORKFLOW_TASKS_PER_TRANSACTION = 5

export const workforceFunctions = (input: { readonly module: string; readonly workflows: ReadonlyArray<InstalledWorkflow> }) => {
  const byName = new Map(input.workflows.map((workflow) => [workflow.definition.name, workflow]))
  const installed = (name: string): InstalledWorkflow => {
    const workflow = byName.get(name)
    if (workflow === undefined) throw new ConvexError({ tag: "WorkflowNotRegistered", message: `workflow ${name} is not installed in this workforce` })
    return workflow
  }
  const resources = new WorkforceResources(byName)
  const checkedFields = (workflow: string, fields: unknown) => {
    const result = encodedTaskFields({ workflow: installed(workflow).definition, fields })
    if (Result.isFailure(result)) throw new ConvexError({ tag: "InvalidTaskFields", message: result.failure })
    return result.success
  }
  /** A running run of `workflow`, with its step's declared access as the workflow's definition states it. */
  const runOfStep = async (ctx: GenericQueryCtx<GenericDataModel>, input: { readonly workflow: string; readonly run: string }) => {
    const run = await ctx.runQuery(installed(input.workflow).component.worker.runOf, { run: input.run })
    if (run === null || run.status !== "running") {
      throw new ConvexError({ tag: "StepRunNotRunning", message: `run ${input.run} of ${input.workflow} is ${run === null ? "missing" : run.status}, not running` })
    }
    const step = installed(input.workflow).definition.graph.steps.find((candidate) => candidate.id === run.step)
    return { workflow: input.workflow, step: run.step, task: run.task, access: step?.access ?? { services: [] } }
  }
  /** Refuses a read or write of `workflow`'s tasks that the run's step does not declare, saying which step and which workflow. */
  const refuseOutsideAccess = (input: {
    readonly run: { readonly workflow: string; readonly step: string; readonly access: StepAccessGraph }
    readonly workflow: string
    readonly writes: boolean
  }) => {
    const allowed = (input.writes ? input.run.access.tasks?.write : input.run.access.tasks?.read) ?? []
    if (allowed.includes(input.workflow)) return
    const verb = input.writes ? "write" : "read"
    const lists = allowed.length === 0 ? `lists no workflow to ${verb}` : `lets it ${verb} only ${allowed.join(", ")}`
    throw new ConvexError({
      tag: "AccessRefused",
      message: `step ${input.run.step} of ${input.run.workflow} may not ${verb} tasks of ${input.workflow}: its access ${lists}`,
    })
  }
  const hook = (name: "startSubWorkflowTasks" | "subWorkflowTaskEnded") =>
    createFunctionHandle(makeFunctionReference<"mutation">(`${input.module}:${name}`))

  return {
    /**
     * Registers every workflow of the workforce with the hooks that connect it to the others, each in a transaction of its
     * own, so a workforce of many workflows never nears Convex's one-second limit on one transaction.
     */
    register: actionGeneric({
      args: {},
      returns: v.null(),
      handler: async (ctx) => {
        const hooks = { startSubWorkflowTasks: await hook("startSubWorkflowTasks"), subWorkflowTaskEnded: await hook("subWorkflowTaskEnded") }
        for (const workflow of input.workflows) {
          await ctx.runMutation(workflow.component.workflows.register, { graph: workflow.definition.graph, hooks })
        }
        return null
      },
    }),
    /** Deletes the workforce's workflows with all their tasks and records, each in a transaction of its own. */
    remove: actionGeneric({
      args: {},
      returns: v.null(),
      handler: async (ctx) => {
        for (const workflow of input.workflows) await ctx.runMutation(workflow.component.workflows.remove, { workflow: workflow.definition.name })
        return null
      },
    }),
    setBudgets: mutationGeneric({
      args: { workflow: v.string(), budgets: budgetsValidator },
      returns: v.null(),
      handler: (ctx, args) => ctx.runMutation(installed(args.workflow).component.workflows.setBudgets, args),
    }),
    /**
     * Makes these the organization's only connections that a resource can be bound to. The organization's deploy calls it
     * with what Jive's server answers for the deploy's own organization, so another organization's is never among them.
     */
    setConnections: mutationGeneric({
      args: { connections: v.array(resourceConnectionValidator) },
      returns: v.null(),
      handler: async (ctx, args) => {
        await resources.setConnections(ctx, args.connections)
        return null
      },
    }),
    /** Binds a resource a workflow declares to one resource (`instance`) of one of the organization's connections. */
    bindResource: mutationGeneric({
      args: { workflow: v.string(), resource: v.string(), connection: v.string(), instance: v.string() },
      returns: v.null(),
      handler: async (ctx, args) => {
        await resources.bind(ctx, args)
        return null
      },
    }),
    unbindResource: mutationGeneric({
      args: { workflow: v.string(), resource: v.string() },
      returns: v.null(),
      handler: async (ctx, args) => {
        await resources.unbind(ctx, args)
        return null
      },
    }),
    /** Every declared resource that is unbound, with why. A workflow with one, or running one with one, starts nothing. */
    unboundResources: queryGeneric({
      args: {},
      returns: v.array(unboundResourceValidator),
      handler: async (ctx) => [...(await resources.unbound(ctx))],
    }),
    createTask: mutationGeneric({
      args: { workflow: v.string(), event: v.optional(v.string()), fields: v.any(), files: v.optional(v.array(taskFileValidator)) },
      returns: v.string(),
      handler: async (ctx, args) => {
        await resources.refuseUnbound(ctx, args.workflow)
        return ctx.runMutation(installed(args.workflow).component.tasks.create, { ...args, fields: checkedFields(args.workflow, args.fields) })
      },
    }),
    /**
     * Sends a task back through one of its workflow's task or request events, from the end state it stopped at, with
     * `note` as why; `fields`, when given, change some of its fields first.
     */
    /** Moves these tasks of `workflow` to the front of the queues they wait in, in this order, with `note` as why. */
    moveToFront: mutationGeneric({
      args: { workflow: v.string(), tasks: v.array(v.string()), note: v.string() },
      handler: (ctx, args) => ctx.runMutation(installed(args.workflow).component.tasks.moveToFront, args),
    }),
    requeueTask: mutationGeneric({
      args: { workflow: v.string(), task: v.string(), event: v.string(), fields: v.optional(v.any()), note: v.string() },
      returns: v.null(),
      handler: async (ctx, args) => {
        const component = installed(args.workflow).component
        await resources.refuseUnbound(ctx, args.workflow)
        const task = await ctx.runQuery(component.tasks.get, { task: args.task })
        if (task === null) throw new ConvexError({ tag: "TaskNotFound", message: `task ${args.task} of ${args.workflow} does not exist` })
        return ctx.runMutation(component.tasks.requeue, {
          task: args.task,
          event: args.event,
          note: args.note,
          ...(args.fields !== undefined ? { fields: checkedFields(args.workflow, { ...task.fields, ...args.fields }) } : {}),
        })
      },
    }),
    /** Changes some fields of a task; the rest stay as they were. */
    setTaskFields: mutationGeneric({
      args: { workflow: v.string(), task: v.string(), fields: v.any() },
      returns: v.null(),
      handler: async (ctx, args) => {
        const component = installed(args.workflow).component
        const task = await ctx.runQuery(component.tasks.get, { task: args.task })
        if (task === null) throw new ConvexError({ tag: "TaskNotFound", message: `task ${args.task} of ${args.workflow} does not exist` })
        return ctx.runMutation(component.tasks.setFields, { task: args.task, fields: checkedFields(args.workflow, { ...task.fields, ...args.fields }) })
      },
    }),
    task: queryGeneric({
      args: { workflow: v.string(), task: v.string() },
      handler: (ctx, args) => ctx.runQuery(installed(args.workflow).component.tasks.get, { task: args.task }),
    }),
    /** The tasks a task's sub-workflow steps created, by list entry, each read from its own workflow's component. */
    subWorkflowTasks: queryGeneric({
      args: { workflow: v.string(), task: v.string() },
      handler: async (ctx, args) => {
        const rows = await ctx.runQuery(installed(args.workflow).component.tasks.subWorkflowTasks, { task: args.task })
        const tasks = []
        for (const row of rows) {
          const task = row.task === undefined ? null : await ctx.runQuery(installed(row.workflow).component.tasks.get, { task: row.task })
          tasks.push({ entryIndex: row.entryIndex, workflow: row.workflow, task })
        }
        return tasks
      },
    }),
    counts: queryGeneric({
      args: { workflow: v.string() },
      handler: (ctx, args) => ctx.runQuery(installed(args.workflow).component.workflows.counts, args),
    }),
    /**
     * Every workflow the workforce installs, in install order, for an overview of them all: the workflows its steps run,
     * whether it has agent steps and code steps (which its agent and CPU budgets limit), and, once registered, its
     * version, its tasks queued on lines and in steps, its tasks at each end state and its budgets with what runs on
     * them now. A task waiting at an end state counts only there, never also on the line out of it.
     */
    installedWorkflows: queryGeneric({
      args: {},
      handler: async (ctx) => {
        const rows = []
        for (const workflow of input.workflows) {
          const graph = workflow.definition.graph
          const name = workflow.definition.name
          const registered = await ctx.runQuery(workflow.component.workflows.get, { workflow: name })
          const counts = registered === null ? null : await ctx.runQuery(workflow.component.workflows.counts, { workflow: name })
          const queuedLines = new Set(graph.lines.filter((line) => !("end" in line.from) && !("end" in line.to)).map((line) => line.id))
          rows.push({
            name,
            runs: graph.steps.flatMap((step) => (step.workflow === undefined ? [] : [step.workflow.name])),
            usesAgents: graph.steps.some((step) => step.kind === "agent"),
            usesCode: graph.steps.some((step) => step.kind === "code"),
            registered:
              registered === null || counts === null
                ? null
                : {
                    version: registered.version,
                    queued: counts.lines.filter((line) => queuedLines.has(line.line)).reduce((sum, line) => sum + line.tasks, 0),
                    inSteps: counts.steps.reduce((sum, step) => sum + step.tasks, 0),
                    ends: counts.ends,
                    budgets: counts.budgets,
                  },
          })
        }
        return rows
      },
    }),
    /** The tasks at one place of a workflow's diagram (a line, a step or an end state), oldest first, a page at a time. */
    tasksAt: queryGeneric({
      args: { workflow: v.string(), place: placeRefValidator, paginationOpts: paginationOptsValidator },
      handler: async (ctx, args) => {
        const tasks = await ctx.runQuery(installed(args.workflow).component.places.tasksAt, args)
        const place = args.place
        const subWorkflow = "step" in place ? installed(args.workflow).definition.graph.steps.find((step) => step.id === place.step)?.workflow : undefined
        if (subWorkflow === undefined) return tasks
        // A task in a sub-workflow step says where its tasks there are now, such as parked at an end a change resumes.
        const child = installed(subWorkflow.name).component
        const page = []
        for (const entry of tasks.page) {
          const children = await ctx.runQuery(installed(args.workflow).component.tasks.subWorkflowTasks, { task: entry.task })
          const inside: Array<string> = []
          for (const row of children) {
            const found = row.task === undefined ? null : await ctx.runQuery(child.tasks.get, { task: row.task })
            const places: ReadonlyArray<{ readonly startedBy: string; readonly place: string }> = found?.places ?? []
            const arrival = places.find((flow) => installed(subWorkflow.name).definition.graph.events.some((event) => event.id === flow.startedBy && event.kind !== "change"))
            inside.push(`${subWorkflow.name}: ${arrival === undefined ? "not started yet" : placeInWords(arrival.place)}`)
          }
          page.push(inside.length === 0 ? entry : { ...entry, inside: inside.join("; ") })
        }
        return { ...tasks, page }
      },
    }),
    /**
     * One step's runs, spend, end states and per-task time over the runs that started in `[since, until)`. A
     * sub-workflow step runs nothing itself, so its spend and per-task tokens are those of the sub-workflow tasks it
     * started, read from the sub-workflow's component.
     */
    stepStats: queryGeneric({
      args: { workflow: v.string(), step: v.string(), since: v.number(), until: v.optional(v.number()) },
      handler: async (ctx, args) => {
        const workflow = installed(args.workflow)
        const stats = await ctx.runQuery(workflow.component.steps.stepStats, args)
        const subWorkflow = workflow.definition.graph.steps.find((step) => step.id === args.step)?.workflow
        if (subWorkflow === undefined) return stats
        const subWorkflowSpend = await ctx.runQuery(installed(subWorkflow.name).component.steps.subWorkflowSpend, {
          parent: { workflow: args.workflow, step: args.step },
          since: args.since,
          ...(args.until !== undefined ? { until: args.until } : {}),
        })
        return { ...stats, spend: subWorkflowSpend.spend, perTask: { ...stats.perTask, tokens: subWorkflowSpend.perParentTaskTokens } }
      },
    }),
    /** The graph a workflow runs now and its `version`, as registered, so a diagram can be matched to the version running. */
    workflow: queryGeneric({
      args: { workflow: v.string() },
      handler: (ctx, args) => ctx.runQuery(installed(args.workflow).component.workflows.get, args),
    }),
    /**
     * Each installed workflow's budget limits, or null for one not registered, so a worker asks `take` only for steps a
     * budget can admit (`@jive-sh/workflow-platform` 1.4.2's `WorkerFunctions.budgets`). It reads only the workflow
     * rows, which change only on registration and `setBudgets`, so Convex answers it from its cache; `installedWorkflows`
     * reads the task counts too, which every timer tick changes.
     */
    budgets: queryGeneric({
      args: {},
      handler: async (ctx) => {
        const rows = []
        for (const workflow of input.workflows) {
          const name = workflow.definition.name
          const registered = await ctx.runQuery(workflow.component.workflows.get, { workflow: name })
          rows.push({ workflow: name, budgets: registered === null ? null : registered.budgets })
        }
        return rows
      },
    }),

    /**
     * Gives a worker the task that has waited longest in front of any of its steps, across every workflow of the
     * workforce: each component says when its candidate entered its queue, and the oldest is taken, in one transaction.
     * A workflow with an unbound resource is passed over rather than refused, so the others' tasks are still taken.
     */
    take: mutationGeneric({
      args: { worker: v.string(), steps: stepsValidator, leaseMs: v.number() },
      handler: async (ctx, args) => {
        let oldest: { readonly workflow: InstalledWorkflow; readonly enteredAt: number } | null = null
        for (const name of new Set(args.steps.map((step) => step.workflow))) {
          const workflow = installed(name)
          if ((await resources.unboundFor(ctx, name)).length > 0) continue
          const enteredAt = await ctx.runMutation(workflow.component.worker.oldestTakeable, {
            steps: args.steps.filter((step) => step.workflow === name),
          })
          if (enteredAt !== null && (oldest === null || enteredAt < oldest.enteredAt)) oldest = { workflow, enteredAt }
        }
        if (oldest === null) return null
        const name = oldest.workflow.definition.name
        const taken = await ctx.runMutation(oldest.workflow.component.worker.take, { ...args, steps: args.steps.filter((step) => step.workflow === name) })
        if (taken === null) return null
        // The notes on the tasks above it, whose sub-workflow steps made it, join its own in time order: a function's
        // Decompile task reads what its Match a function task was told.
        const above = []
        let maybeParent = (await ctx.runQuery(oldest.workflow.component.tasks.get, { task: taken.task.id }))?.parent
        while (maybeParent !== undefined) {
          const parent = installed(maybeParent.workflow).component
          above.push(...(await ctx.runQuery(parent.tasks.notes, { task: maybeParent.task })))
          maybeParent = (await ctx.runQuery(parent.tasks.get, { task: maybeParent.task }))?.parent
        }
        const bound = await resources.boundFor(ctx, { workflow: taken.workflow, step: taken.step })
        return {
          ...taken,
          task: { ...taken.task, notes: [...above, ...taken.task.notes].sort((a, b) => a.at - b.at) },
          ...(bound !== undefined ? { resources: bound } : {}),
        }
      },
    }),
    complete: mutationGeneric({
      args: {
        workflow: v.string(),
        run: v.string(),
        endState: v.string(),
        fields: v.optional(v.any()),
        files: v.optional(v.array(taskFileValidator)),
        measurements: v.optional(stepMeasurementsValidator),
        note: v.optional(v.string()),
        /** From a step that syncs a declared item list: every item on it, each checked like a task's fields. */
        listed: v.optional(v.array(v.any())),
        /** Writes to other tasks (`StepOutcome.others`), applied with the run's own result in this one transaction. */
        others: v.optional(
          v.array(
            v.object({
              workflow: v.string(),
              task: v.string(),
              fields: v.optional(v.any()),
              files: v.optional(v.array(taskFileValidator)),
              note: v.string(),
              requeue: v.optional(v.object({ event: v.string() })),
            }),
          ),
        ),
      },
      returns: v.null(),
      handler: async (ctx, args) => {
        const { others, ...own } = args
        const skippedOthers: Array<{ workflow: string; task: string; reason: string }> = []
        if (others !== undefined && others.length > 0) {
          const run = await runOfStep(ctx, { workflow: args.workflow, run: args.run })
          for (const other of others) refuseOutsideAccess({ run, workflow: other.workflow, writes: true })
          for (const other of others) {
            const skip = (reason: string) => skippedOthers.push({ workflow: other.workflow, task: other.task, reason })
            if (other.workflow === args.workflow && other.task === run.task) {
              skip("it is the run's own task, whose result is the run's own outcome")
              continue
            }
            const target = installed(other.workflow).component
            const current = await ctx.runQuery(target.tasks.get, { task: other.task })
            if (current === null) {
              skip(`there is no such task in ${other.workflow}`)
              continue
            }
            const fields = other.fields === undefined ? undefined : checkedFields(other.workflow, { ...current.fields, ...other.fields })
            const files =
              other.files === undefined
                ? undefined
                : [...current.files.filter((file: { name: string }) => !other.files!.some((added) => added.name === file.name)), ...other.files]
            const reason = await ctx.runMutation(target.tasks.writeOther, {
              task: other.task,
              note: other.note,
              by: { workflow: args.workflow, step: run.step, task: run.task },
              ...(fields !== undefined ? { fields } : {}),
              ...(files !== undefined ? { files } : {}),
              ...(other.requeue !== undefined ? { requeue: other.requeue } : {}),
            })
            if (reason !== null) skip(reason)
          }
        }
        return ctx.runMutation(installed(args.workflow).component.worker.complete, {
          ...own,
          ...(args.fields !== undefined ? { fields: checkedFields(args.workflow, args.fields) } : {}),
          ...(args.listed !== undefined ? { listed: args.listed.map((item) => checkedFields(args.workflow, item)) } : {}),
          ...(skippedOthers.length > 0 ? { skippedOthers } : {}),
        })
      },
    }),
    /**
     * Tasks of `in` that a running step's run asks for (`Tasks.find`): those whose fields equal `where`, narrowed by
     * `at`, at most `limit`, with their fields, files, notes and place. Refused unless the step's access lists `in`.
     */
    findTasks: queryGeneric({
      args: { workflow: v.string(), run: v.string(), in: v.string(), where: v.optional(v.any()), at: v.optional(placeRefValidator), limit: v.number() },
      handler: async (ctx, args) => {
        const run = await runOfStep(ctx, { workflow: args.workflow, run: args.run })
        refuseOutsideAccess({ run, workflow: args.in, writes: false })
        const found = await ctx.runQuery(installed(args.in).component.tasks.find, {
          workflow: args.in,
          limit: args.limit,
          ...(args.where !== undefined ? { where: args.where } : {}),
          ...(args.at !== undefined ? { at: args.at } : {}),
        })
        return found.map((task: Record<string, unknown>) => ({ ...task, workflow: args.in }))
      },
    }),
    /**
     * A retention pass over every workflow now, or as if at `now` (unix milliseconds): each deletes the records it no
     * longer keeps (`retentionOf`). The same pass runs on its own once a day; this one is for a person or a test.
     */
    prune: actionGeneric({
      args: { now: v.optional(v.number()) },
      handler: async (ctx, args) => {
        const passes = []
        for (const workflow of input.workflows) {
          const pass = await ctx.runAction(workflow.component.retention.pruneNow, { workflow: workflow.definition.name, ...(args.now !== undefined ? { now: args.now } : {}) })
          passes.push({ workflow: workflow.definition.name, ...pass })
        }
        return passes
      },
    }),
    /** One step's runs, newest first, a page at a time, from `since` when given: each with its task, try, times, end, agent, spend and transcripts. */
    stepRuns: queryGeneric({
      args: { workflow: v.string(), step: v.string(), since: v.optional(v.number()), paginationOpts: paginationOptsValidator },
      handler: (ctx, args) => ctx.runQuery(installed(args.workflow).component.steps.stepRuns, args),
    }),
    fail: mutationGeneric({
      args: { workflow: v.string(), run: v.string(), error: v.string(), measurements: v.optional(stepMeasurementsValidator) },
      returns: v.null(),
      handler: (ctx, args) => {
        const { workflow, ...failure } = args
        return ctx.runMutation(installed(workflow).component.worker.fail, failure)
      },
    }),
    heartbeat: mutationGeneric({
      args: { workflow: v.string(), run: v.string(), leaseMs: v.number() },
      returns: v.null(),
      handler: (ctx, args) => ctx.runMutation(installed(args.workflow).component.worker.heartbeat, { run: args.run, leaseMs: args.leaseMs }),
    }),

    /**
     * Scheduled by a parent's component: creates one task in the sub-workflow's component per entry, and tells the
     * parent their ids. A few entries per transaction, the rest scheduled after them: each entry costs two component
     * calls, and a parent listing every function of a game (2,779 on 2026-11-29) would pass Convex's one-second limit in
     * one, so none would ever be made.
     */
    startSubWorkflowTasks: internalMutationGeneric({
      args: {
        parent: v.object({ workflow: v.string(), step: v.string(), task: v.string(), flow: v.string() }),
        workflow: v.string(),
        entries: v.array(v.object({ entryIndex: v.number(), fields: v.any(), files: v.array(taskFileValidator) })),
      },
      returns: v.null(),
      handler: async (ctx, args) => {
        const child = installed(args.workflow).component
        const parent = installed(args.parent.workflow).component
        for (const entry of args.entries.slice(0, SUB_WORKFLOW_TASKS_PER_TRANSACTION)) {
          // The sweep schedules a hook again for an entry it thinks lost (`sweepSubWorkflowTasks`); read in this
          // transaction, the record says whether the first one made it after all, or the parent has left the step.
          const recorded = await ctx.runQuery(parent.tasks.subWorkflowTaskOf, { flow: args.parent.flow, entryIndex: entry.entryIndex })
          if (recorded === null || recorded.task !== undefined) continue
          const task = await ctx.runMutation(child.tasks.create, {
            workflow: args.workflow,
            fields: checkedFields(args.workflow, entry.fields),
            files: entry.files,
            parent: { ...args.parent, entryIndex: entry.entryIndex },
          })
          await ctx.runMutation(parent.tasks.recordSubWorkflowTask, { flow: args.parent.flow, entryIndex: entry.entryIndex, task })
        }
        const rest = args.entries.slice(SUB_WORKFLOW_TASKS_PER_TRANSACTION)
        if (rest.length > 0) {
          await ctx.scheduler.runAfter(0, makeFunctionReference<"mutation">(`${input.module}:startSubWorkflowTasks`), { ...args, entries: rest })
        }
        return null
      },
    }),
    /**
     * Sends again what a sub-workflow step lost, in every workflow with one, each in a transaction of its own: an entry
     * whose task a timed-out hook never made, or a fan-out whose next batch was lost (the component's
     * `sweepSubWorkflowSteps`). Only what has waited `olderThanMs` is sent; nothing is made twice. A supervisor runs it
     * every few minutes.
     */
    sweepSubWorkflowTasks: actionGeneric({
      args: { olderThanMs: v.number() },
      returns: v.array(v.object({ workflow: v.string(), restarted: v.number(), continued: v.number() })),
      handler: async (ctx, args) => {
        const swept = []
        for (const workflow of input.workflows.filter((w) => w.definition.graph.steps.some((step) => step.workflow !== undefined))) {
          const result = await ctx.runMutation(workflow.component.tasks.sweepSubWorkflowSteps, { workflow: workflow.definition.name, olderThanMs: args.olderThanMs, upTo: 100 })
          swept.push({ workflow: workflow.definition.name, ...result })
        }
        return swept
      },
    }),
    /** Scheduled by a sub-workflow's component when one of its tasks ends: tells the parent's component. */
    subWorkflowTaskEnded: internalMutationGeneric({
      args: {
        parent: parentRefValidator,
        task: v.string(),
        workflow: v.string(),
        endState: v.string(),
        fields: v.any(),
      },
      returns: v.null(),
      handler: async (ctx, args) => {
        // A child at an end one of its change events resumes is parked, not done: its parent's step waits on.
        if (resumableEndsOf(installed(args.workflow).definition.graph).has(args.endState)) return null
        return ctx.runMutation(installed(args.parent.workflow).component.tasks.subWorkflowTaskEnded, {
          flow: args.parent.flow,
          entryIndex: args.parent.entryIndex,
          endState: args.endState,
          fields: args.fields,
          task: args.task,
          workflow: args.workflow,
        })
      },
    }),
  }
}
