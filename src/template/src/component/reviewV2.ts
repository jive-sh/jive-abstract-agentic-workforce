import { workforceFunctions } from "jive-abstract-agentic-workforce/src/index"
import { reviewV2 } from "../workflows/platform-checks"
import { components } from "./_generated/api"

/** The workforce after a new version of `review` is deployed: the same component, the new graph. */
export const { register, take, complete, fail, heartbeat, findTasks, startSubWorkflowTasks, subWorkflowTaskEnded } = workforceFunctions({
  module: "reviewV2",
  workflows: [{ definition: reviewV2, component: components.review }],
})
