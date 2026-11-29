import { Data, Effect, Option, Schema } from "effect"
import { AgentRunner, ProgramBuild, Tasks, TaskSchema, Workflow } from "@jive-sh/workflow-platform"

/** Small workflows the tests drive, each proving one guarantee of the platform. */

const Numbered = TaskSchema.make({ fields: Schema.Struct({ n: Schema.Number }) })

/** One code step with one CPU: tasks must come out in the order they arrived. */
export const orderedQueue = Workflow.make({
  name: "orderedQueue",
  task: Numbered,
  endStates: ["done"],
  budgets: { agents: 0, cpu: 1 },
  events: { arrive: { kind: "task" } },
  steps: (step) => ({
    record: step.code({
      endStates: ["done"],
      run: function* () {
        return { endState: "done" }
      },
    }),
  }),
  lines: [
    { from: { event: "arrive" }, to: { step: "record" } },
    { from: { step: "record", endState: "done" }, to: { end: "done" } },
  ],
})

/** An agent step then a code step: two agents and one CPU between all tasks of the workflow. */
export const budgeted = Workflow.make({
  name: "budgeted",
  task: Numbered,
  endStates: ["written"],
  budgets: { agents: 2, cpu: 1 },
  events: { arrive: { kind: "task" } },
  steps: (step) => ({
    think: step.agent({
      endStates: ["thought"],
      run: function* () {
        return { endState: "thought" }
      },
    }),
    write: step.code({
      endStates: ["written"],
      run: function* () {
        return { endState: "written" }
      },
    }),
  }),
  lines: [
    { from: { event: "arrive" }, to: { step: "think" } },
    { from: { step: "think", endState: "thought" }, to: { step: "write" } },
    { from: { step: "write", endState: "written" }, to: { end: "written" } },
  ],
})

const Draft = TaskSchema.make({ fields: Schema.Struct({ title: Schema.String, good: Schema.Boolean }) })

/** Version 1 of `review`: a rejected draft ends there. */
export const reviewV1 = Workflow.make({
  name: "review",
  task: Draft,
  endStates: ["approved", "rejected"],
  budgets: { agents: 0, cpu: 2 },
  events: { arrive: { kind: "task" } },
  steps: (step) => ({
    check: step.code({
      endStates: ["approved", "rejected"],
      run: function* (task) {
        return { endState: task.fields.good ? "approved" : "rejected" } as const
      },
    }),
  }),
  lines: [
    { from: { event: "arrive" }, to: { step: "check" } },
    { from: { step: "check", endState: "approved" }, to: { end: "approved" } },
    { from: { step: "check", endState: "rejected" }, to: { end: "rejected" } },
  ],
})

/** Version 2 of `review` adds `rework`, which consumes the `rejected` end state: rejected drafts now queue for it. */
export const reviewV2 = Workflow.make({
  name: "review",
  task: Draft,
  endStates: ["approved", "rejected"],
  budgets: { agents: 0, cpu: 2 },
  events: { arrive: { kind: "task" } },
  steps: (step) => ({
    check: step.code({
      endStates: ["approved", "rejected"],
      run: function* (task) {
        return { endState: task.fields.good ? "approved" : "rejected" } as const
      },
    }),
    rework: step.code({
      endStates: ["reworked"],
      run: function* () {
        return { endState: "reworked", fields: { good: true } }
      },
    }),
  }),
  lines: [
    { from: { event: "arrive" }, to: { step: "check" } },
    { from: { step: "check", endState: "approved" }, to: { end: "approved" } },
    { from: { step: "check", endState: "rejected" }, to: { end: "rejected" } },
    { from: { end: "rejected" }, to: { step: "rework" } },
    { from: { step: "rework", endState: "reworked" }, to: { end: "approved" } },
  ],
})

/** Many CPUs, so only the transaction stops two workers taking the same task. */
export const raceQueue = Workflow.make({
  name: "raceQueue",
  task: Numbered,
  endStates: ["done"],
  budgets: { agents: 0, cpu: 1000 },
  events: { arrive: { kind: "task" } },
  steps: (step) => ({
    work: step.code({
      endStates: ["done"],
      run: function* () {
        yield* Effect.sleep("100 millis")
        return { endState: "done" }
      },
    }),
  }),
  lines: [
    { from: { event: "arrive" }, to: { step: "work" } },
    { from: { step: "work", endState: "done" }, to: { end: "done" } },
  ],
})

/** A timer event bringing a task in every second. */
export const ticking = Workflow.make({
  name: "ticking",
  task: TaskSchema.make({ fields: Schema.Struct({ n: Schema.Number.pipe(Schema.withDecodingDefaultKey(Effect.succeed(0))) }) }),
  endStates: ["ticked"],
  budgets: { agents: 0, cpu: 1 },
  retention: { keepAtLeastRuns: 1 },
  events: { everySecond: { kind: "timer", everyMs: 1000 } },
  steps: (step) => ({
    tick: step.code({
      endStates: ["ticked"],
      run: function* () {
        return { endState: "ticked" }
      },
    }),
  }),
  lines: [
    { from: { event: "everySecond" }, to: { step: "tick" } },
    { from: { step: "tick", endState: "ticked" }, to: { end: "ticked" } },
  ],
})

/** A change to `items` starts a flow into `count`; another change while that flow waits adds none. */
export const watched = Workflow.make({
  name: "watched",
  task: TaskSchema.make({ fields: Schema.Struct({ items: Schema.Array(Schema.String), counted: Schema.Number }) }),
  endStates: ["started", "counted"],
  budgets: { agents: 0, cpu: 1 },
  events: {
    arrive: { kind: "task" },
    itemsChanged: { kind: "change", field: "items" },
  },
  steps: (step) => ({
    start: step.code({
      endStates: ["started"],
      run: function* () {
        return { endState: "started" }
      },
    }),
    count: step.code({
      endStates: ["counted"],
      run: function* (task) {
        return { endState: "counted", fields: { counted: task.fields.items.length } }
      },
    }),
  }),
  lines: [
    { from: { event: "arrive" }, to: { step: "start" } },
    { from: { step: "start", endState: "started" }, to: { end: "started" } },
    { from: { event: "itemsChanged" }, to: { step: "count" } },
    { from: { step: "count", endState: "counted" }, to: { end: "counted" } },
  ],
})

/** One agent step asking the organization's agent runner once, so its run records tokens and cost, and a note. */
export const priced = Workflow.make({
  name: "priced",
  task: Numbered,
  endStates: ["priced"],
  budgets: { agents: 10, cpu: 0 },
  events: { arrive: { kind: "task" } },
  steps: (step) => ({
    price: step.agent({
      endStates: ["priced"],
      access: { services: [AgentRunner.AgentRunner] },
      run: function* (task) {
        const runner = yield* AgentRunner.AgentRunner
        yield* runner.run({ prompt: `price item ${task.fields.n}`, files: [] })
        return { endState: "priced", note: `priced item ${task.fields.n}` }
      },
    }),
  }),
  lines: [
    { from: { event: "arrive" }, to: { step: "price" } },
    { from: { step: "price", endState: "priced" }, to: { end: "priced" } },
  ],
})

/** Two sub-workflow steps in a row: each task enters a sub-workflow step twice in its life. */
export const twoStage = Workflow.make({
  name: "twoStage",
  task: Numbered,
  endStates: ["done"],
  budgets: { agents: 0, cpu: 0 },
  events: { arrive: { kind: "task" } },
  steps: (step) => ({
    first: step.workflow({ workflow: priced }),
    second: step.workflow({ workflow: priced }),
  }),
  lines: [
    { from: { event: "arrive" }, to: { step: "first" } },
    { from: { step: "first", endState: "priced" }, to: { step: "second" } },
    { from: { step: "second", endState: "priced" }, to: { end: "done" } },
  ],
})

/** Two lines into one step, from a task event and a request event: one queue the step takes from in arrival order. */
export const merging = Workflow.make({
  name: "merging",
  task: Numbered,
  endStates: ["handled"],
  budgets: { agents: 0, cpu: 1 },
  events: { arrive: { kind: "task" }, urgent: { kind: "request" } },
  steps: (step) => ({
    handle: step.code({
      endStates: ["handled"],
      run: function* () {
        return { endState: "handled" }
      },
    }),
  }),
  lines: [
    { from: { event: "arrive" }, to: { step: "handle" } },
    { from: { event: "urgent" }, to: { step: "handle" } },
    { from: { step: "handle", endState: "handled" }, to: { end: "handled" } },
  ],
})

/** One code step building the program through the organization's `ProgramBuild`: the build's compiles land on the step. */
export const built = Workflow.make({
  name: "built",
  task: TaskSchema.make({ fields: Schema.Struct({ functions: Schema.Array(Schema.String) }) }),
  endStates: ["linked", "not linked"],
  budgets: { agents: 0, cpu: 1 },
  events: { arrive: { kind: "task" } },
  steps: (step) => ({
    link: step.code({
      endStates: ["linked", "not linked"],
      access: { services: [ProgramBuild.ProgramBuild] },
      run: function* (task) {
        const build = yield* ProgramBuild.ProgramBuild
        const result = yield* build.build({ changedFunctions: task.fields.functions })
        return result.linked
          ? { endState: "linked" as const }
          : { endState: "not linked" as const, note: Option.getOrElse(result.failure, () => "not linked") }
      },
    }),
  }),
  lines: [
    { from: { event: "arrive" }, to: { step: "link" } },
    { from: { step: "link", endState: "linked" }, to: { end: "linked" } },
    { from: { step: "link", endState: "not linked" }, to: { end: "not linked" } },
  ],
})

/**
 * A reason a task stops is an end state ("waits for a name"), not a status. Its change event resumes it: once `name`
 * changes, the task's flow waiting there goes back into `place`.
 */
export const named = Workflow.make({
  name: "named",
  task: TaskSchema.make({ fields: Schema.Struct({ name: Schema.String }) }),
  endStates: ["placed", "waits for a name"],
  budgets: { agents: 0, cpu: 1 },
  events: { arrive: { kind: "task" }, nameChanged: { kind: "change", field: "name", resumes: "waits for a name" } },
  steps: (step) => ({
    place: step.code({
      endStates: ["placed", "waits for a name"],
      run: function* (task) {
        return { endState: task.fields.name === "" ? ("waits for a name" as const) : ("placed" as const) }
      },
    }),
  }),
  lines: [
    { from: { event: "arrive" }, to: { step: "place" } },
    { from: { event: "nameChanged" }, to: { step: "place" } },
    { from: { step: "place", endState: "placed" }, to: { end: "placed" } },
    { from: { step: "place", endState: "waits for a name" }, to: { end: "waits for a name" } },
  ],
})

/** What a step sees of a task's notes, one line per note: the workflow, the step (or "call"), and what was said. */
const notesSeen = (notes: ReadonlyArray<{ readonly workflow: string; readonly step?: string; readonly note: string }>) =>
  notes.map((note) => `${note.workflow}.${note.step ?? "call"}: ${note.note}`).join(" | ")

/** A sub-workflow whose one step says which notes it was given. */
export const echoing = Workflow.make({
  name: "echoing",
  task: Numbered,
  endStates: ["echoed"],
  budgets: { agents: 0, cpu: 1 },
  events: { arrive: { kind: "task" } },
  steps: (step) => ({
    echo: step.code({
      endStates: ["echoed"],
      run: function* (task) {
        return { endState: "echoed" as const, note: notesSeen(task.notes) }
      },
    }),
  }),
  lines: [
    { from: { event: "arrive" }, to: { step: "echo" } },
    { from: { step: "echo", endState: "echoed" }, to: { end: "echoed" } },
  ],
})

/** A step that leaves a note, then a sub-workflow step whose task reads it. */
export const noting = Workflow.make({
  name: "noting",
  task: Numbered,
  endStates: ["echoed"],
  budgets: { agents: 0, cpu: 1 },
  events: { arrive: { kind: "task" } },
  steps: (step) => ({
    observe: step.code({
      endStates: ["observed"],
      retention: { keepAtLeastRuns: 2 },
      run: function* (task) {
        return { endState: "observed" as const, note: `observed ${task.fields.n}` }
      },
    }),
    follow: step.workflow({ workflow: echoing }),
  }),
  lines: [
    { from: { event: "arrive" }, to: { step: "observe" } },
    { from: { step: "observe", endState: "observed" }, to: { step: "follow" } },
    { from: { step: "follow", endState: "echoed" }, to: { end: "echoed" } },
  ],
})

/** A check that fails until `ok`; a `retry` request sends a failed task back through it. */
export const requeued = Workflow.make({
  name: "requeued",
  task: TaskSchema.make({ fields: Schema.Struct({ ok: Schema.Boolean }) }),
  endStates: ["passed", "failed"],
  budgets: { agents: 0, cpu: 1 },
  events: { arrive: { kind: "task" }, retry: { kind: "request" } },
  steps: (step) => ({
    check: step.code({
      endStates: ["passed", "failed"],
      run: function* (task) {
        const endState = task.fields.ok ? ("passed" as const) : ("failed" as const)
        return task.notes.length === 0 ? { endState } : { endState, note: notesSeen(task.notes) }
      },
    }),
  }),
  lines: [
    { from: { event: "arrive" }, to: { step: "check" } },
    { from: { event: "retry" }, to: { step: "check" } },
    { from: { step: "check", endState: "passed" }, to: { end: "passed" } },
    { from: { step: "check", endState: "failed" }, to: { end: "failed" } },
  ],
})

/** A step tried at most three times, a second and a half apart, which gives up through its own end state. */
export const flaky = Workflow.make({
  name: "flaky",
  task: Numbered,
  endStates: ["done", "gave up"],
  budgets: { agents: 0, cpu: 1 },
  events: { arrive: { kind: "task" } },
  steps: (step) => ({
    attempt: step.code({
      endStates: ["done", "gave up"],
      retries: { limit: 3, delayMs: 1_500, giveUp: "gave up" },
      run: function* () {
        return { endState: "done" as const }
      },
    }),
  }),
  lines: [
    { from: { event: "arrive" }, to: { step: "attempt" } },
    { from: { step: "attempt", endState: "done" }, to: { end: "done" } },
    { from: { step: "attempt", endState: "gave up" }, to: { end: "gave up" } },
  ],
})

/**
 * An inputs gate first: a turn works only when the inputs it reads (here its `inputs` field) changed since the last turn
 * that worked. A turn whose work fails (`fails`) settles nothing.
 */
export const gated = Workflow.make({
  name: "gated",
  task: TaskSchema.make({ fields: Schema.Struct({ inputs: Schema.String, fails: Schema.Boolean }) }),
  endStates: ["worked", "work failed", "unchanged"],
  budgets: { agents: 0, cpu: 1 },
  events: { arrive: { kind: "task" } },
  steps: (step) => ({
    inputs: step.inputsChanged({
      settledBy: ["worked"],
      read: function* (task) {
        return task.fields.inputs
      },
    }),
    work: step.code({
      endStates: ["worked", "work failed"],
      run: function* (task) {
        return { endState: task.fields.fails ? ("work failed" as const) : ("worked" as const) }
      },
    }),
  }),
  lines: [
    { from: { event: "arrive" }, to: { step: "inputs" } },
    { from: { step: "inputs", endState: "changed" }, to: { step: "work" } },
    { from: { step: "inputs", endState: "unchanged" }, to: { end: "unchanged" } },
    { from: { step: "work", endState: "worked" }, to: { end: "worked" } },
    { from: { step: "work", endState: "work failed" }, to: { end: "work failed" } },
  ],
})

/**
 * A declared item list: each task its `sync` event brings reads the list from its own `list` field (a real one reads
 * records or files), and every item becomes a task of the `listed` event, worked by `work`. An item dropped from the list
 * before its task ended ends "left the list".
 */
export const listed = Workflow.make({
  name: "listed",
  task: TaskSchema.make({ fields: Schema.Struct({ item: Schema.String, list: Schema.Array(Schema.String) }) }),
  endStates: ["synced", "done", "left the list"],
  budgets: { agents: 0, cpu: 2 },
  events: { sync: { kind: "task" }, listed: { kind: "list", key: "item", leftAs: "left the list" } },
  steps: (step) => ({
    sync: step.syncList({
      list: "listed",
      read: function* (task) {
        return task.fields.list.map((item) => ({ item, list: [] }))
      },
    }),
    work: step.code({
      endStates: ["done"],
      run: function* () {
        return { endState: "done" as const }
      },
    }),
  }),
  lines: [
    { from: { event: "sync" }, to: { step: "sync" } },
    { from: { step: "sync", endState: "synced" }, to: { end: "synced" } },
    { from: { event: "listed" }, to: { step: "work" } },
    { from: { step: "work", endState: "done" }, to: { end: "done" } },
  ],
})

class RelatedWorkFailed extends Data.TaggedError("RelatedWorkFailed")<{ readonly name: string; readonly others: number }> {
  override get message() {
    return `${this.name} failed after reading ${this.others} others`
  }
}

/**
 * A step that reads other tasks and works on them too: `work` finds the tasks of its group (`Tasks.find`) and marks each
 * as done by it (`others`), and a marked task's own turn in `work` ends early. Marking changes `marked`, which starts
 * the `marked` change event. With `writeElsewhere` it reads a task of `listed`, which it may, and writes to it, which it
 * may not.
 */
export const related = Workflow.make({
  name: "related",
  task: TaskSchema.make({
    fields: Schema.Struct({ name: Schema.String, group: Schema.String, marked: Schema.String, fails: Schema.Boolean, writeElsewhere: Schema.Boolean }),
  }),
  endStates: ["worked", "already done", "noticed"],
  budgets: { agents: 0, cpu: 3 },
  events: { arrive: { kind: "task" }, marked: { kind: "change", field: "marked" } },
  steps: (step) => ({
    work: step.code({
      endStates: ["worked", "already done"],
      access: { tasks: { read: ["related", "listed"], write: ["related"] } },
      run: function* (task) {
        if (task.fields.marked !== "") return { endState: "already done" as const, note: `${task.fields.marked} already did this one's work` }
        const tasks = yield* Tasks.Tasks
        if (task.fields.writeElsewhere) {
          const elsewhere = yield* tasks.find({ workflow: "listed", limit: 1 })
          return { endState: "worked" as const, others: elsewhere.map((other) => ({ workflow: "listed", taskId: other.taskId, note: "meddled with" })) }
        }
        const group = (yield* tasks.find({ where: { group: task.fields.group }, limit: 10 })).filter((other) => other.taskId !== task.taskId)
        if (task.fields.fails) return yield* Effect.fail(new RelatedWorkFailed({ name: task.fields.name, others: group.length }))
        return {
          endState: "worked" as const,
          note: `found ${group.length} others in ${task.fields.group}`,
          others: group.map((other) => ({ taskId: other.taskId, fields: { marked: task.fields.name }, note: `${task.fields.name} did this one's work too` })),
        }
      },
    }),
    notice: step.code({
      endStates: ["noticed"],
      run: function* () {
        return { endState: "noticed" as const }
      },
    }),
  }),
  lines: [
    { from: { event: "arrive" }, to: { step: "work" } },
    { from: { step: "work", endState: "worked" }, to: { end: "worked" } },
    { from: { step: "work", endState: "already done" }, to: { end: "already done" } },
    { from: { event: "marked" }, to: { step: "notice" } },
    { from: { step: "notice", endState: "noticed" }, to: { end: "noticed" } },
  ],
})

/**
 * A lock on each function: at most one task per `fn` in progress, from `edit` through `check` to its end, so a second
 * task of the same function waits however many CPU units are free, while one of another function goes ahead.
 */
export const locked = Workflow.make({
  name: "locked",
  task: TaskSchema.make({ fields: Schema.Struct({ fn: Schema.String, n: Schema.Number }) }),
  endStates: ["done"],
  budgets: { agents: 0, cpu: 3 },
  inProgress: { limit: 1, per: "fn" },
  events: { arrive: { kind: "task" } },
  steps: (step) => ({
    edit: step.code({
      endStates: ["edited"],
      run: function* () {
        return { endState: "edited" as const }
      },
    }),
    check: step.code({
      endStates: ["done"],
      run: function* () {
        return { endState: "done" as const }
      },
    }),
  }),
  lines: [
    { from: { event: "arrive" }, to: { step: "edit" } },
    { from: { step: "edit", endState: "edited" }, to: { step: "check" } },
    { from: { step: "check", endState: "done" }, to: { end: "done" } },
  ],
})

/** A task Decompile-like: it parks at "held" while `hold` is set, until a change to `released` resumes it. */
const Holdable = TaskSchema.make({ fields: Schema.Struct({ name: Schema.String, hold: Schema.Boolean, released: Schema.Boolean }) })

/** A child that parks: "held" is an end its `release` change event resumes, so a parent's step waits through it. */
export const holdable = Workflow.make({
  name: "holdable",
  task: Holdable,
  endStates: ["held", "done"],
  budgets: { agents: 0, cpu: 1 },
  events: { arrive: { kind: "task" }, release: { kind: "change", field: "released", resumes: "held" } },
  steps: (step) => ({
    decide: step.code({
      endStates: ["held", "done"],
      run: function* (task) {
        if (task.fields.hold && !task.fields.released) return { endState: "held" as const }
        return { endState: "done" as const, fields: { name: `${task.fields.name} decided` } }
      },
    }),
  }),
  lines: [
    { from: { event: "arrive" }, to: { step: "decide" } },
    { from: { event: "release" }, to: { step: "decide" } },
    { from: { step: "decide", endState: "held" }, to: { end: "held" } },
    { from: { step: "decide", endState: "done" }, to: { end: "done" } },
  ],
})

/** A parent of `holdable`, like Match a function of Decompile: its step waits while the child is held, and `retry` sends it back. */
export const holding = Workflow.make({
  name: "holding",
  task: Holdable,
  endStates: ["done"],
  budgets: { agents: 0, cpu: 1 },
  events: { arrive: { kind: "task" }, retry: { kind: "request" } },
  steps: (step) => ({ child: step.workflow({ workflow: holdable, returns: ["name"] }) }),
  lines: [
    { from: { event: "arrive" }, to: { step: "child" } },
    { from: { event: "retry" }, to: { step: "child" } },
    { from: { step: "child", endState: "done" }, to: { end: "done" } },
  ],
})

/** Like Composition proof's Send back: a step that sends a `holding` task back through its `retry` event, with why. */
export const sender = Workflow.make({
  name: "sender",
  task: TaskSchema.make({ fields: Schema.Struct({ target: Schema.String }) }),
  endStates: ["sent"],
  budgets: { agents: 0, cpu: 1 },
  events: { arrive: { kind: "task" } },
  steps: (step) => ({
    send: step.code({
      endStates: ["sent"],
      access: { tasks: { read: [], write: ["holding"] } },
      run: function* (task) {
        return {
          endState: "sent" as const,
          others: [{ workflow: "holding", taskId: task.fields.target, requeue: { event: "retry" }, note: "its proof failed the composition" }],
        }
      },
    }),
  }),
  lines: [
    { from: { event: "arrive" }, to: { step: "send" } },
    { from: { step: "send", endState: "sent" }, to: { end: "sent" } },
  ],
})
