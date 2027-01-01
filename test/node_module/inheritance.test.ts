import path from "path"
import dedent from "dedent"
import { describe, beforeEach, afterEach, test, expect, vi } from "vitest"
import { Project } from "../../src"
import { NodeModule } from "../../src/node_module"
import { makeProjectPath, removeProjectPath, addFileTo, readChildFirst } from "../helpers/files"

let project: Project

// the files of the package keep the order in which they are passed
const addPackage = async (name: string, files: Record<string, string>) => {
  const packagePath = path.join(project.projectPath, "node_modules", name)
  const paths: string[] = []

  for (const [file, code] of Object.entries(files)) {
    paths.push(await addFileTo(packagePath, file, code))
  }

  const nodeModule = new NodeModule(project, { name, path: packagePath, entrypoint: paths[0], controllerRoots: [packagePath], files: paths, type: "main" })
  project.detectedNodeModules.push(nodeModule)

  return nodeModule
}

const targetNames = (nodeModule: NodeModule) => {
  return nodeModule.controllerDefinitions.map(controllerDefinition => controllerDefinition.targetNames)
}

const grand = dedent`
  import { Controller } from "@hotwired/stimulus"

  export default class extends Controller {
    static targets = ["grand"]
  }
`

const mid = dedent`
  import Grand from "./grand"

  export default class extends Grand {
    static targets = ["mid"]
  }
`

const leaf = dedent`
  import Mid from "./mid"

  export default class extends Mid {
    static targets = ["leaf"]
  }
`

const parent = dedent`
  import { Controller } from "@hotwired/stimulus"

  export class Parent extends Controller {
    static targets = ["parent"]
  }
`

const child = dedent`
  import { Parent } from "parent-package"

  export class Child extends Parent {
    static targets = ["child"]
  }
`

describe("NodeModule inheritance", () => {
  beforeEach(async () => {
    project = new Project(await makeProjectPath())
  })

  afterEach(async () => {
    vi.restoreAllMocks()
    await removeProjectPath(project.projectPath)
  })

  test("resolves a chain of controllers listed from child to parent", async () => {
    const nodeModule = await addPackage("chain", { "leaf.js": leaf, "mid.js": mid, "grand.js": grand })

    await project.analyzeAllDetectedModules()

    expect(targetNames(nodeModule)).toEqual([["leaf", "mid", "grand"], ["mid", "grand"], ["grand"]])
  })

  test("resolves a parent from a package which is analyzed later", async () => {
    const childModule = await addPackage("child-package", { "child.js": child })
    await addPackage("parent-package", { "parent.js": parent })

    await project.analyzeAllDetectedModules()

    expect(targetNames(childModule)).toEqual([["child", "parent"]])
  })

  test("resolves a parent from a package which is analyzed later when the project imports both", async () => {
    const childModule = await addPackage("child-package", { "child.js": child })
    await addPackage("parent-package", { "parent.js": parent })

    await addFileTo(project.projectPath, "index.js", dedent`
      import { Child } from "child-package"
      import { Parent } from "parent-package"
    `)

    await project.initialize()

    expect(targetNames(childModule)).toEqual([["child", "parent"]])
  })

  test("refresh() resolves a parent which is read after its child", async () => {
    const nodeModule = await addPackage("chain", { "mid.js": mid, "grand.js": grand })
    await project.analyzeAllDetectedModules()

    readChildFirst("grand.js", "mid.js")
    await nodeModule.refresh()

    expect(targetNames(nodeModule)).toEqual([["mid", "grand"], ["grand"]])
  })

  test("refreshAllDetectedModules() resolves a parent from a package which is read later", async () => {
    const childModule = await addPackage("child-package", { "child.js": child })
    await addPackage("parent-package", { "parent.js": parent })
    await project.analyzeAllDetectedModules()

    readChildFirst("parent.js", "child.js")
    await project.refreshAllDetectedModules()

    expect(targetNames(childModule)).toEqual([["child", "parent"]])
  })
})
