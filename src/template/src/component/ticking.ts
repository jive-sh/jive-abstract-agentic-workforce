import { workforceFunctions } from "jive-abstract-agentic-workforce/src/index"
import { ticking } from "../workflows/platform-checks"
import { components } from "./_generated/api"

/** The timer workflow on its own, so its firings only run while the timer test wants them. */
export const { register, remove, counts, prune, tasksAt, take, complete, fail, heartbeat, findTasks, startSubWorkflowTasks, subWorkflowTaskEnded } = workforceFunctions({
  module: "ticking",
  workflows: [{ definition: ticking, component: components.ticking }],
})
