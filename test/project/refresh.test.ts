import dedent from "dedent"
import { describe, beforeEach, afterEach, test, expect, vi } from "vitest"
import { Project } from "../../src"
import { makeProjectPath, removeProjectPath, addFileTo, readChildFirst } from "../helpers/files"

let projectPath: string

describe("Project", () => {
  beforeEach(async () => {
    projectPath = await makeProjectPath()
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await removeProjectPath(projectPath)
  })

  describe("refresh()", () => {
    test("registers the controller when its file is read before the parent", async () => {
      await addFileTo(projectPath, "controllers/application.js", dedent`
        import { Application } from "@hotwired/stimulus"

        const application = Application.start()

        export { application }
      `)

      await addFileTo(projectPath, "controllers/index.js", dedent`
        import { application } from "./application"

        import ChildController from "./child_controller"
        application.register("child", ChildController)
      `)

      await addFileTo(projectPath, "controllers/parent_controller.js", dedent`
        import { Controller } from "@hotwired/stimulus"

        export default class extends Controller {
          static targets = ["parent"]
        }
      `)

      await addFileTo(projectPath, "controllers/child_controller.js", dedent`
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
