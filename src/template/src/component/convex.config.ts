import workflowPlatform from "@jive-sh/workflow-platform/component/convex.config.js"
import { defineComponent } from "convex/server"

/**
 * A workforce: a Convex component installing the component of each workflow it runs, under that workflow's name. Every
 * workflow component is the platform's engine with its own tables. An organization's Convex app installs the workforce.
 */
const workforce = defineComponent("workforce")
for (const name of ["orderedQueue", "budgeted", "review", "raceQueue", "watched", "ticking", "priced", "twoStage", "merging", "built", "named", "echoing", "noting", "requeued", "flaky", "gated", "listed", "locked", "related", "holdable", "holding", "sender"]) {
  workforce.use(workflowPlatform, { name })
}

export default workforce
