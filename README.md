# jive-abstract-agentic-workforce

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

## Making a workforce

`jive create agentic workforce --name <name>` makes `jive-agentic-<name>` at `packages/jive-agentic-<name>` from the
template, a working sample workforce at `src/template/` (`jive-agentic-example-workforce`). The one replacement,
`"example-workforce": "name"`, names it. The sample's workflows each check one guarantee of the platform (queue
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
