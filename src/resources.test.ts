import { beforeEach, describe, expect, test } from "bun:test"
import { Schema } from "effect"
import { TaskSchema, Workflow } from "@jive-sh/workflow-platform"
import { type InstalledWorkflow, workforceFunctions } from "./workforce"

/**
 * The workforce's functions as Convex runs them, over a database in memory that counts what is read of it, and workflow
 * components that record each call made to them. A real backend runs the same functions in `jive-abstract-organization`'s
 * integration test.
 */
type Row = Record<string, unknown> & { readonly _id: string }
class Database {
  readonly rows = new Map<string, Array<Row>>()
  reads = 0
  private ids = 0
  query(table: string) {
    const all = () => {
      this.reads += 1
      return this.rows.get(table) ?? []
    }
    const answers = (rows: () => ReadonlyArray<Row>) => ({ collect: async () => [...rows()], unique: async () => rows()[0] ?? null })
    return {
      ...answers(all),
      withIndex: (_name: string, range: (q: unknown) => unknown) => {
        const equal: Array<{ readonly field: string; readonly value: unknown }> = []
        const q = { eq: (field: string, value: unknown) => { equal.push({ field, value }); return q } }
        range(q)
        return answers(() => all().filter((row) => equal.every(({ field, value }) => row[field] === value)))
      },
    }
  }
  async insert(table: string, value: Record<string, unknown>) {
    this.rows.set(table, [...(this.rows.get(table) ?? []), { ...value, _id: `${table}-${(this.ids += 1)}` }])
  }
  async replace(id: string, value: Record<string, unknown>) {
    for (const [table, rows] of this.rows) this.rows.set(table, rows.map((row) => (row._id === id ? { ...value, _id: id } : row)))
  }
  async delete(id: string) {
    for (const [table, rows] of this.rows) this.rows.set(table, rows.filter((row) => row._id !== id))
  }
}

const task = TaskSchema.make({ fields: Schema.Struct({ name: Schema.String }) })
const done = function* () {
  return { endState: "done" as const }
}
const oneStep = (input: { readonly name: string; readonly resources?: Record<string, { provider: string; type: string }>; readonly uses?: ReadonlyArray<string> }) =>
  Workflow.make({
    name: input.name, task, endStates: ["done"], budgets: { agents: 0, cpu: 1 },
    ...(input.resources !== undefined ? { resources: input.resources } : {}),
    events: { arrive: { kind: "task" } },
    steps: (step) => ({ work: step.code({ endStates: ["done"], ...(input.uses !== undefined ? { access: { resources: input.uses } } : {}), run: done }) }),
    lines: [{ from: { event: "arrive" }, to: { step: "work" } }, { from: { step: "work", endState: "done" }, to: { end: "done" } }],
  })

const repository = { provider: "git-host", type: "repository" }
const board = { provider: "task-board", type: "board" }
const review = oneStep({ name: "review", resources: { source: repository, board }, uses: ["source"] })
const plain = oneStep({ name: "plain" })
const parent = Workflow.make({
  name: "parent", task, endStates: ["done"], budgets: { agents: 0, cpu: 1 },
  events: { arrive: { kind: "task" } },
  steps: (step) => ({ review: step.workflow({ workflow: review }) }),
  lines: [{ from: { event: "arrive" }, to: { step: "review" } }, { from: { step: "review", endState: "done" }, to: { end: "done" } }],
})

const github = { connection: "github-1", system: "github", types: [{ provider: "git-host", type: "organization" }, repository] }
const jira = { connection: "jira-1", system: "jira", types: [board] }

let db: Database
let calls: Array<{ readonly function: string; readonly args: any }>
/** A component whose functions are named by `<workflow>.<module>.<function>`, so a call says which it reached. */
const componentOf = (workflow: string) => new Proxy({}, { get: (_target, module) => new Proxy({}, { get: (_inner, name) => `${workflow}.${String(module)}.${String(name)}` }) })
/** When each workflow's oldest task entered its queue, as its component answers `oldestTakeable`. */
const waitingSince: Record<string, number> = { review: 1, parent: 2, plain: 3 }
const run = async (reference: string, args: any) => {
  calls.push({ function: reference, args })
  const [workflow, module, name] = reference.split(".") as [string, string, string]
  if (name === "oldestTakeable") return waitingSince[workflow]
  if (module === "worker" && name === "take") return { run: `run-${workflow}`, workflow, step: "work", task: { id: "task-1", fields: { name: "x" }, files: [], notes: [] } }
  if (module === "tasks" && name === "get") return { fields: { name: "x" } }
  return "made"
}
const installed = [review, parent, plain].map((definition) => ({ definition, component: componentOf(definition.name) })) as ReadonlyArray<unknown> as ReadonlyArray<InstalledWorkflow>
const functions = workforceFunctions({ module: "workforce", workflows: installed })
const call = (name: keyof typeof functions, args: unknown = {}): Promise<any> => (functions[name] as any)._handler({ db, runQuery: run, runMutation: run }, args)
const refusal = async (promise: Promise<unknown>): Promise<{ readonly tag: string; readonly message: string }> => {
  try {
    await promise
  } catch (error) {
    return (error as { data: { tag: string; message: string } }).data
  }
  throw new Error("it was not refused")
}
const create = (workflow: string) => call("createTask", { workflow, fields: { name: "x" } })
const take = (...workflows: ReadonlyArray<string>) => call("take", { worker: "w", leaseMs: 1, steps: workflows.map((workflow) => ({ workflow, step: workflow === "parent" ? "review" : "work" })) })
const bind = (resource: string, connection: string, instance: string, workflow = "review") => call("bindResource", { workflow, resource, connection, instance })
const bindBoth = async () => {
  await call("setConnections", { connections: [github, jira] })
  await bind("source", "github-1", "jive-sh/docs")
  await bind("board", "jira-1", "JIVE")
}

beforeEach(() => {
  db = new Database()
  calls = []
})

describe("binding a resource", () => {
  test("to a connection that is not the organization's is refused, and binds nothing", async () => {
    await call("setConnections", { connections: [jira] })
    expect(await refusal(bind("source", "github-of-another-organization", "other/docs"))).toEqual({
      tag: "ConnectionNotTheOrganizations",
      message: "resource source of review can't be bound: github-of-another-organization is not one of the organization's connections",
    })
    expect(db.rows.get("resourceBindings")).toBeUndefined()
  })

  test("to a connection of another provider is refused", async () => {
    await call("setConnections", { connections: [github, jira] })
    expect(await refusal(bind("source", "jira-1", "JIVE"))).toEqual({
      tag: "ResourceTypeMismatch", message: "resource source of review is a git-host repository, and jira-1 (jira) provides task-board board",
    })
  })

  test("to a connection with the provider but not the type is refused", async () => {
    await call("setConnections", { connections: [{ ...github, types: [{ provider: "git-host", type: "organization" }] }] })
    expect((await refusal(bind("source", "github-1", "jive-sh/docs"))).tag).toBe("ResourceTypeMismatch")
  })

  test("to a connection with the type of another provider is refused", async () => {
    await call("setConnections", { connections: [{ ...github, types: [{ provider: "artifact-host", type: "repository" }] }] })
    expect((await refusal(bind("source", "github-1", "jive-sh/docs"))).tag).toBe("ResourceTypeMismatch")
  })

  test.each([{ instance: "*" }, { instance: "" }, { instance: "  " }])("to the instance '$instance' is refused", async ({ instance }) => {
    await call("setConnections", { connections: [github] })
    expect((await refusal(bind("source", "github-1", instance))).tag).toBe("ResourceInstanceInvalid")
  })

  test("the workflow does not declare is refused", async () => {
    await call("setConnections", { connections: [github] })
    expect((await refusal(bind("sources", "github-1", "jive-sh/docs"))).tag).toBe("ResourceNotDeclared")
    expect((await refusal(bind("source", "github-1", "jive-sh/docs", "plain"))).tag).toBe("ResourceNotDeclared")
    expect((await refusal(bind("source", "github-1", "jive-sh/docs", "unknown"))).tag).toBe("WorkflowNotRegistered")
  })

  test("again replaces what it was bound to", async () => {
    await bindBoth()
    await bind("source", "github-1", "jive-sh/server")
    expect((db.rows.get("resourceBindings") ?? []).map((row) => row.instance).sort()).toEqual(["JIVE", "jive-sh/server"])
  })
})

describe("a workflow with an unbound resource", () => {
  test("makes no task, and the refusal names each unbound resource", async () => {
    expect(await refusal(create("review"))).toEqual({
      tag: "ResourceUnbound",
      message:
        "review starts nothing: resource source of review is unbound (the organization bound it to nothing); resource board of review is unbound (the organization bound it to nothing)",
    })
    expect(calls).toEqual([])
  })

  test("sends no task back to work", async () => {
    expect((await refusal(call("requeueTask", { workflow: "review", task: "task-1", event: "arrive", note: "again" }))).tag).toBe("ResourceUnbound")
    expect(calls).toEqual([])
  })

  test("is refused while any one of its resources is unbound", async () => {
    await call("setConnections", { connections: [github, jira] })
    await bind("source", "github-1", "jive-sh/docs")
    expect((await refusal(create("review"))).message).toBe("review starts nothing: resource board of review is unbound (the organization bound it to nothing)")
  })

  test("gives a worker nothing, and the component is not asked", async () => {
    expect(await take("review")).toBeNull()
    expect(calls).toEqual([])
  })

  test("does not keep another workflow's task from a worker, though it has waited longer", async () => {
    expect(await take("review", "plain")).toMatchObject({ workflow: "plain" })
  })

  test("keeps a workflow that runs it as a step from starting", async () => {
    expect((await refusal(create("parent"))).message).toStartWith("parent starts nothing: resource source of review is unbound")
    expect(await take("parent")).toBeNull()
  })

  test("is listed with why", async () => {
    expect(await call("unboundResources")).toEqual([
      { workflow: "review", resource: "source", reason: "the organization bound it to nothing" },
      { workflow: "review", resource: "board", reason: "the organization bound it to nothing" },
    ])
  })
})

describe("a workflow whose resources are all bound", () => {
  beforeEach(bindBoth)

  test("makes tasks, and so does the one that runs it", async () => {
    expect(await create("review")).toBe("made")
    expect(await create("parent")).toBe("made")
    expect(await call("unboundResources")).toEqual([])
  })

  test("gives a worker its step's resources: those the step's access names, and no other", async () => {
    expect((await take("review")).resources).toEqual({ source: { connection: "github-1", provider: "git-host", type: "repository", instance: "jive-sh/docs" } })
  })

  test("starts nothing once a connection it is bound to is gone", async () => {
    await call("setConnections", { connections: [github] })
    expect((await refusal(create("review"))).message).toContain("resource board of review is unbound (its connection jira-1 is no longer one of the organization's)")
    expect(await take("review")).toBeNull()
  })

  test("starts nothing once the connection no longer provides the type", async () => {
    await call("setConnections", { connections: [{ ...github, types: [] }, jira] })
    expect((await refusal(create("review"))).message).toContain("its connection github-1 (github) no longer provides a git-host repository")
  })

  test("starts nothing once it declares another type under the same name", async () => {
    const changed = oneStep({ name: "review", resources: { source: { provider: "git-host", type: "organization" }, board } })
    const redeployed = workforceFunctions({ module: "workforce", workflows: [{ definition: changed, component: componentOf("review") }] as ReadonlyArray<unknown> as ReadonlyArray<InstalledWorkflow> })
    const args = { workflow: "review", fields: { name: "x" } }
    const refused = await refusal((redeployed.createTask as any)._handler({ db, runQuery: run, runMutation: run }, args))
    expect(refused.message).toContain("it is bound as a git-host repository, and the workflow now declares a git-host organization")
  })

  test("starts nothing once it is unbound", async () => {
    await call("unbindResource", { workflow: "review", resource: "source" })
    expect((await refusal(create("review"))).tag).toBe("ResourceUnbound")
  })
})

test("the organization's connections can't list one twice", async () => {
  expect((await refusal(call("setConnections", { connections: [github, github] }))).tag).toBe("ConnectionListedTwice")
})

test("a workflow that depends on no resource reads neither table, and its worker is given none", async () => {
  await create("plain")
  await call("requeueTask", { workflow: "plain", task: "task-1", event: "arrive", note: "again" })
  expect(await take("plain")).not.toHaveProperty("resources")
  expect(db.reads).toBe(0)
})
