import os from "os"
import path from "path"
import { promises as fs } from "fs"
import { vi } from "vitest"
import * as fsUtil from "../../src/util/fs"

export const makeProjectPath = async () => {
  return await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "stimulus-parser-")))
}

export const removeProjectPath = async (projectPath: string) => {
  await fs.rm(projectPath, { recursive: true, force: true })
}

export const addFileTo = async (projectPath: string, name: string, code: string) => {
  const filePath = path.join(projectPath, name)

  await fs.mkdir(path.dirname(filePath), { recursive: true })
  await fs.writeFile(filePath, code)

  return filePath
}

// reads the parent only after the child has been read and handled
export const readChildFirst = (parent: string, child: string) => {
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
