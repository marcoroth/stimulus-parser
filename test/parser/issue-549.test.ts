import dedent from "dedent"
import { describe, test, expect } from "vitest"
import { parseController } from "../helpers/parse"

describe("issue #549", () => {
  test("keeps static values with a negative number default", () => {
    const code = dedent`
      import { Controller } from "@hotwired/stimulus"

      export default class extends Controller {
        static values = { url: String, index: { type: Number, default: -1 } }
      }
    `

    const controller = parseController(code, "neg_controller.js")

    expect(controller.valueNames).toEqual(["url", "index"])
    expect(controller.valueDefinitionsMap.index.definition.default).toEqual(-1)
  })

  test("keeps static values with a static template literal default", () => {
    const code = dedent`
      import { Controller } from "@hotwired/stimulus"

      export default class extends Controller {
        static values = { url: String, label: { type: String, default: \`untitled\` } }
      }
    `

    const controller = parseController(code, "tpl_controller.js")

    expect(controller.valueNames).toEqual(["url", "label"])
    expect(controller.valueDefinitionsMap.label.definition.default).toEqual("untitled")
  })

  test("reads static targets, classes and values declared with as const", () => {
    const code = dedent`
      import { Controller } from "@hotwired/stimulus"

      export default class extends Controller {
        static targets = ["name", "output"] as const
        static classes = ["active"] as const
        static values = { url: String } as const
      }
    `

    const controller = parseController(code, "typed_controller.ts")

    expect(controller.targetNames).toEqual(["name", "output"])
    expect(controller.classNames).toEqual(["active"])
    expect(controller.valueNames).toEqual(["url"])
  })
})
