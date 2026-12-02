# jive-abstract-agentic-workforce

**Retired (2026-12-02).** An organization installs workflows directly: use
[jive-abstract-organization](https://github.com/jive-sh/jive-abstract-organization), whose `installWorkflows` and
`workflowFunctions` replace this package. Every version on npm is deprecated and this repository is archived. What
follows describes the package as it was.

The Jive abstract a workforce extends. A workforce is a Convex component, published as a library, that installs the
component of each workflow it runs. An organization's Convex app (`jive-abstract-organization`) installs the workforce
and gives it the implementations of the interfaces its workflows use.

Draft: it depends on the next major of `@jive-sh/workflow-platform`, not yet published, through the local path
`../workflow-platform/next`.

## Three layers

| Layer | Is | Holds |
| --- | --- | --- |
| Workflow | A component (the platform's engine, installed once per workflow under its name) | Its tasks, the queue on every line, budgets, step records, end states, timers, change events, and which sub-workflow tasks each waiting step is waiting on |
| Workforce | A component installing its workflows' components | The wiring between workflows: `startSubWorkflowTasks` creates sub-workflow tasks in the child's component, and `subWorkflowTaskEnded` tells the parent's. Each workflow component schedules these through the Convex scheduler, so no component is entered in the middle of its own transaction. It also checks task fields against each task schema, and its `take` gives a worker the oldest takeable task across all its workflows in one transaction |
| Organization | The Convex app, the server | Its connectors and repos, its workers, and the implementations of the interfaces workflows use. It exposes the workforce's functions to clients and workers |

## Interfaces a workflow uses

A workflow's steps use these through Effect's context and name no implementation. The organization gives its workers
the implementations.

- `FileStore`: `write({ name, bytes })` returns the file's reference, and `read(file)` returns its bytes. Convex keeps
  only the reference.
- `AgentRunner`: `run({ prompt, files })` returns the agent's `output` and its `spend` in tokens.
- Workers: the machines running steps take tasks through the workforce's `take` and report through `complete`,
  `fail` and `heartbeat` (`WorkflowPlatformClient` in `@jive-sh/workflow-platform/worker/index.js`).

## Resources a workflow depends on

A workflow declares what it works on by provider and type, never by instance:
`resources: { source: { provider: "git-host", type: "repository" } }`. A step names the ones it uses in
`access.resources`. The organization binds each name to one resource of one of its connections, and a workflow with an
unbound one, or running a workflow with one as a step, starts nothing:

- `createTask` and `requeueTask` refuse it (`ResourceUnbound`), naming each unbound resource and why.
- `take` passes over its steps, so other workflows' tasks are still taken. A task already waiting waits on.
- A timer's turns and a parent's sub-workflow tasks are still made, and wait. A timer's pile up until it is bound.
- A step already running when a resource is unbound runs to its end.

Only the organization writes bindings, through four functions it exposes as internal ones: `setConnections` (its own
connections, replacing the list), `bindResource`, `unbindResource` and `unboundResources`. A binding to a connection
not in the list, or that provides another provider or type, or to `"*"`, is refused. One whose connection has left the
list, or whose declaration has changed, counts as unbound. The workforce's `schema.ts` spreads `workforceTables`; a
workforce none of whose workflows declares a resource needs no table and reads none.

A step's run is given the bindings its access names (`input.resources`): a connection's id, provider, type and
instance. They are names and give no access. No call uses a connection on a workflow's behalf yet.

## Making a workforce

`jive create agentic workforce --name <name>` makes the package `<name>` at `packages/<name>` from the template, a
working sample workforce at `src/template/` (`example-workforce`). The one replacement, `"example-workforce": "name"`,
names it; a workforce is a package of its own, so its name takes no Jive prefix. The sample's workflows each check one guarantee of the platform (queue
order, budgets, an end state consumed as a queue by a later version, timers, racing workers); a new workforce adds
its own beside them. `jive create organization` makes the organization that installs it and runs its tests.

`workforceFunctions` (`src/workforce.ts`) builds a workforce's Convex functions from its installed workflows. The CLI
`jive-agentic-workforce cicd <hook>` runs a workforce package's six CI/CD hooks: `audit` type-checks it, and
`deploy-plan` prints `{"deploy":false}`, because publishing a workforce is not built yet.

`bun run jive:cicd:build` builds the template into `dist/base/template`, which `jive create` reads. While the platform
is not published, jive-abstract-library's build stops at its local install (it cannot resolve the
`file:../workflow-platform/next` dependency from the packed copy), so `jive-abstraction build-template` runs the
template step after it.

Not built yet: a registry of workers (they are known by the name they pass to `take`), and account-wide limits.
