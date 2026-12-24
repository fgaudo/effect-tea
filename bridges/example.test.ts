// The bridge that the guide shows ("Writing a bridge", `examples/bridge.ts`), in a DOM (happy-dom): it passes the tests
// that every bridge passes. Nothing here checks what the page says that it does not do. A test file for a bridge of
// your own needs no more than this.
import { GlobalRegistrator } from "@happy-dom/global-registrator"
import { afterAll, afterEach, beforeAll } from "bun:test"
import { drawInto } from "../examples/bridge.ts"
import { bridgeTests, holdFrames, stop } from "./bridge.test_suite.ts"
import { views } from "./snabbdom.test_views.ts"

beforeAll(() => {
  GlobalRegistrator.register()
  holdFrames()
})

afterAll(() => GlobalRegistrator.unregister())

afterEach(stop)

// The bridge draws in a microtask: one queued after it resolves once it has drawn.
const drawn = () => new Promise<void>((resolve) => queueMicrotask(resolve))

bridgeTests({ drawInto, drawn, views })
