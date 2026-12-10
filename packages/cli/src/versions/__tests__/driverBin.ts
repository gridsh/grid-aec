/**
 * CMD-151: `grid diff --git` and `grid diff --textconv` as a program of their own, for the tests
 * to name in git's config: git runs it as it runs `grid`, with `diff` and the form first, then the
 * files it names. Bundled by the test (`gitDriver.test.ts`), so git starts plain Node.
 */
import { isDiffDriver, runDiffDriver } from '../../command/diff'

const [command, ...args] = process.argv.slice(2)
if (command !== 'diff' || !isDiffDriver(args)) {
  process.stderr.write(`driverBin runs grid diff --git and grid diff --textconv only, not ${[command, ...args].join(' ')}\n`)
  process.exitCode = 2
} else {
  try {
    process.exitCode = await runDiffDriver(args, (text) => process.stdout.write(text), process.cwd())
  } catch (error) {
    process.stderr.write(`grid: ${(error as Error).message}\n`)
    process.exitCode = 2
  }
}
