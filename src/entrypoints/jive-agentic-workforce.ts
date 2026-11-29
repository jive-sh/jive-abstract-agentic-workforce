#!/usr/bin/env bun
import { BunRuntime, BunServices } from "@effect/platform-bun"
import { Effect, FileSystem, pipe, Schema, Stream } from "effect"
import { ChildProcess, ChildProcessSpawner } from "effect/process"

/**
 * `jive-agentic-workforce cicd <hook>`: the six CI/CD hooks of a workforce package, run from its root. A workforce is
 * a library its organization installs, so nothing is deployed yet: `deploy-plan` prints `{"deploy":false}` until
 * publishing a workforce is built.
 */
const [, , group, hook] = process.argv

const Manifest = Schema.fromJsonString(Schema.Struct({ jive: Schema.Unknown }))

/** Runs the package's own TypeScript check, its output passed through to stderr. */
const typecheck = Effect.gen(function* () {
  const handle = yield* ChildProcess.make("bun", ["x", "tsc", "--noEmit", "-p", "tsconfig.json"], { cwd: process.cwd() })
  const output = yield* pipe(Stream.merge(handle.stdout, handle.stderr), Stream.decodeText(), Stream.mkString)
  const exitCode = yield* handle.exitCode
  if (exitCode !== 0) return yield* Effect.fail(new Error(`tsc exited with ${exitCode}:\n${output}`))
})

const hooks: Record<string, Effect.Effect<void, unknown, FileSystem.FileSystem | ChildProcessSpawner.ChildProcessSpawner>> = {
  "get-config": Effect.gen(function* () {
    const fileSystem = yield* FileSystem.FileSystem
    const manifest = yield* Schema.decodeUnknownEffect(Manifest)(yield* fileSystem.readFileString("package.json"))
    yield* Effect.sync(() => process.stdout.write(`${JSON.stringify(manifest.jive)}\n`))
  }),
  build: Effect.logInfo("Nothing to build: a workforce ships its source"),
  audit: Effect.scoped(typecheck),
  "deploy-plan": Effect.sync(() => process.stdout.write(`${JSON.stringify({ deploy: false })}\n`)),
  "upload-artifacts": Effect.logInfo("Nothing to upload: a workforce has no build artifacts"),
  deploy: Effect.logInfo("Nothing to deploy: publishing a workforce is not built yet"),
}

const program = Effect.gen(function* () {
  const run = group === "cicd" && hook !== undefined ? hooks[hook] : undefined
  if (run === undefined) return yield* Effect.fail(new Error(`usage: jive-agentic-workforce cicd ${Object.keys(hooks).join(" | ")} (got ${group} ${hook})`))
  yield* run
})

BunRuntime.runMain(pipe(program, Effect.provide(BunServices.layer)))
