import os from "os"
import path from "path"
import dedent from "dedent"
import { promises as fs } from "fs"
import { describe, beforeEach, afterEach, test, expect, vi } from "vitest"
import { Project } from "../../src"
import * as fsUtil from "../../src/util/fs"

let projectPath: string

const addFile = async (name: string, code: string) => {
  const filePath = path.join(projectPath, name)

  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, code)
}

// reads the parent only after the child has been read and handled
const readChildFirst = (parent: string, child: string) => {
  const readFile = fsUtil.readFile
  let childRead: () => void
  const childHasBeenRead = new Promise<void>(resolve => childRead = resolve)

  vi.spyOn(fsUtil, "readFile").mockImplementation(async filePath => {
    if (filePath.endsWith(parent)) {
      await childHasBeenRead
      await new Promise(resolve => setTimeout(resolve))
    }

    const content = await readFile(filePath)

    if (filePath.endsWith(child)) childRead()

    return content
  })
}

describe("Project", () => {
  beforeEach(async () => {
    projectPath = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "stimulus-parser-")))
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await fs.rm(projectPath, { recursive: true, force: true })
  })

  describe("refresh()", () => {
    test("registers the controller when its file is read before the parent", async () => {
      await addFile("controllers/application.js", dedent`
        import { Application } from "@hotwired/stimulus"

        const application = Application.start()

        export { application }
      `)

      await addFile("controllers/index.js", dedent`
        import { application } from "./application"

        import ChildController from "./child_controller"
        application.register("child", ChildController)
      `)

      await addFile("controllers/parent_controller.js", dedent`
        import { Controller } from "@hotwired/stimulus"

        export default class extends Controller {
          static targets = ["parent"]
        }
      `)

      await addFile("controllers/child_controller.js", dedent`
        import ParentController from "./parent_controller"

        export default class extends ParentController {
          static targets = ["child"]
        }
      `)

      const project = new Project(projectPath)
      await project.initialize()

      readChildFirst("parent_controller.js", "child_controller.js")
      await project.refresh()

      expect(project.registeredControllers.map(({ identifier, controllerDefinition }) => [identifier, controllerDefinition.targetNames])).toEqual([
        ["child", ["child", "parent"]],
      ])
    })
  })
})
