import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'

export class JsonStore<T> {
  private readonly filePath: string
  private queue: Promise<unknown> = Promise.resolve()

  constructor(fileName: string, private readonly createInitial: () => T) {
    this.filePath = path.resolve(process.cwd(), 'data', fileName)
  }

  async read(): Promise<T> {
    try {
      const raw = await readFile(this.filePath, 'utf8')
      return JSON.parse(raw) as T
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        const initial = this.createInitial()
        await this.write(initial)
        return initial
      }
      throw error
    }
  }

  async update<R>(mutator: (current: T) => R | Promise<R>): Promise<R> {
    const task = this.queue.then(async () => {
      const current = await this.read()
      const result = await mutator(current)
      await this.write(current)
      return result
    })
    this.queue = task.catch(() => undefined)
    return task
  }

  private async write(value: T): Promise<void> {
    await mkdir(path.dirname(this.filePath), { recursive: true })
    const temporary = `${this.filePath}.${process.pid}.tmp`
    await writeFile(temporary, JSON.stringify(value, null, 2), 'utf8')
    await rename(temporary, this.filePath)
  }
}
