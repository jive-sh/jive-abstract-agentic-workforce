# jive-agentic-example-workforce

A workforce, made with `jive create agentic workforce` from
[jive-abstract-agentic-workforce](https://github.com/jive-sh/jive-abstract-agentic-workforce). It is a Convex
component that installs one component per workflow it runs, connects them, and gives their steps to the workers of the
organization that installs it.

- `src/workflows/` holds the workflow definitions. The ones it starts with each check one guarantee of the
  platform: queue order, budgets, an end state consumed as a queue by a later version, timers and racing workers.
  Add the workflows this workforce runs beside them.
- `src/component/convex.config.ts` installs a workflow component for each workflow, under the workflow's name.
- `src/component/workforce.ts` makes the workforce's Convex functions over those components. An organization's
  Convex app exposes them to its clients and workers.

An organization installs the workforce in its Convex app (`app.use(workforce)`), and its tests run the workflows
end to end. A workforce on its own has no Convex deployment.
