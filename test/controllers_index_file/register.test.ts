import path from "path"
import dedent from "dedent"
import { describe, beforeEach, test, expect } from "vitest"
import { ApplicationFile, ControllersIndexFile, Project, SourceFile } from "../../src"
import { setupProject, sourceFileFor } from "../helpers/setup"

let project: Project

const addFile = (name: string, code: string) => {
  return sourceFileFor(project, path.join(project.projectPath, "app/javascript/controllers", name), code)
}

const analyzeIndexFile = async (code: string) => {
  const indexFile = new ControllersIndexFile(project, await addFile("index.js", code))

  await indexFile.analyze()

  return indexFile.registeredControllers.map(({ identifier, controllerDefinition }) => [identifier, controllerDefinition.targetNames])
}

describe("ControllersIndexFile", () => {
  describe("application.register()", () => {
    beforeEach(async () => {
      project = setupProject()

      project.applicationFile = new ApplicationFile(project, await addFile("application.js", dedent`
        import { Application } from "@hotwired/stimulus"

        const application = Application.start()

        export { application }
      `))

      await addFile("parent_controller.js", dedent`
        import { Controller } from "@hotwired/stimulus"

        export default class extends Controller {
          static targets = ["parent"]
        }
      `)

      await addFile("child_controller.js", dedent`
        import ParentController from "./parent_controller"

        export default class extends ParentController {
          static targets = ["child"]
        }
      `)
    })

    test("registers the controller itself and not its parent", async () => {
      const registeredControllers = await analyzeIndexFile(dedent`
        import { application } from "./application"

        import ParentController from "./parent_controller"
        application.register("parent", ParentController)

        import ChildController from "./child_controller"
        application.register("child", ChildController)
      `)

      expect(registeredControllers).toEqual([
        ["parent", ["parent"]],
        ["child", ["child", "parent"]],
      ])
    })

    test("follows re-exports", async () => {
      await addFile("re_export.js", `export { default as ChildController } from "./child_controller"`)

      const registeredControllers = await analyzeIndexFile(dedent`
        import { application } from "./application"

        import { ChildController } from "./re_export"
        application.register("child", ChildController)
      `)

      expect(registeredControllers).toEqual([["child", ["child", "parent"]]])
    })

    test("registers the controller when its file is analyzed before the parent", async () => {
      const files = project.projectFiles
      const child = files.find(file => file.path.endsWith("child_controller.js"))!
      const others = files.filter(file => file !== child)

      const index = `
        import { application } from "./application"

        import ChildController from "./child_controller"
        application.register("child", ChildController)
      `

      const indexPath = path.join(project.projectPath, "app/javascript/controllers/index.js")

      project = setupProject()
      project.projectFiles = [child, ...others].map(file => new SourceFile(project, file.path, file.content))
      project.projectFiles.push(new SourceFile(project, indexPath, index))

      await project.analyze()

      expect(project.registeredControllers.map(({ identifier, controllerDefinition }) => [identifier, controllerDefinition.targetNames])).toEqual([
        ["child", ["child", "parent"]],
      ])
    })

    test("registers the controllers when another file can't be analyzed", async () => {
      const view = new SourceFile(project, path.join(project.projectPath, "app/javascript/view.jsx"), `export const View = () => <div />`)
      const index = new SourceFile(project, path.join(project.projectPath, "app/javascript/controllers/index.js"), `
        import { application } from "./application"

        import ChildController from "./child_controller"
        application.register("child", ChildController)
      `)

      project.projectFiles.push(view, index)

      await project.analyze()

      expect(project.registeredControllers.map(({ identifier }) => identifier)).toEqual(["child"])
      expect(view.errors.map(error => error.message)).toEqual([
        "Error while analyzing file: No walker function defined for node type JSXElement",
      ])
    })
  })
})
