import { workforceFunctions } from "jive-abstract-agentic-workforce/src/index"
import { budgeted, built, echoing, flaky, gated, holdable, holding, listed, sender, locked, merging, named, noting, requeued, orderedQueue, priced, raceQueue, related, reviewV1, twoStage, watched } from "../workflows/platform-checks"
import { components } from "./_generated/api"

/** Each workflow this workforce runs, with the component it is installed as. */
const installed = [
  { definition: orderedQueue, component: components.orderedQueue },
  { definition: budgeted, component: components.budgeted },
  { definition: reviewV1, component: components.review },
  { definition: raceQueue, component: components.raceQueue },
  { definition: watched, component: components.watched },
  { definition: priced, component: components.priced },
  { definition: twoStage, component: components.twoStage },
  { definition: merging, component: components.merging },
  { definition: built, component: components.built },
  { definition: named, component: components.named },
  { definition: echoing, component: components.echoing },
  { definition: noting, component: components.noting },
  { definition: requeued, component: components.requeued },
  { definition: flaky, component: components.flaky },
  { definition: listed, component: components.listed },
  { definition: locked, component: components.locked },
  { definition: related, component: components.related },
  { definition: holdable, component: components.holdable },
  { definition: holding, component: components.holding },
  { definition: sender, component: components.sender },
  { definition: gated, component: components.gated },
]

/** The workflows whose steps the organization's workers run. */
export const workflows = installed.map((workflow) => workflow.definition)

/** The workforce's Convex functions over the workflow components it installs. */
export const {
  register,
  remove,
  setBudgets,
  createTask,
  setTaskFields,
  requeueTask,
  moveToFront,
  task,
  subWorkflowTasks,
  counts,
  tasksAt,
  stepStats,
  stepRuns,
  workflow,
  take,
  complete,
  fail,
  heartbeat,
  findTasks,
  prune,
  startSubWorkflowTasks,
  subWorkflowTaskEnded,
} = workforceFunctions({
  module: "workforce",
  workflows: installed,
})
