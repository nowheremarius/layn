import { randomUUID } from 'crypto'
import { copyFile, rename, unlink, writeFile } from 'fs/promises'
import { verifyZipFile } from './zipVerify'

const pending = new Map<string, Promise<void>>()

/** Serialize replacement of one destination, including rotation of its verified backup. */
export async function commit(tmp: string, dest: string): Promise<void> {
  const key = dest.toLowerCase()
  const run = async (): Promise<void> => {
    if (key.endsWith('.bwk')) {
      await verifyZipFile(tmp, true)
      const backup = tmp + '.previous'
      try {
        try {
          await copyFile(dest, backup)
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e
          await rename(tmp, dest)
          return
        }
        await verifyZipFile(backup, true)
        await rename(backup, dest + '~')
      } finally {
        await unlink(backup).catch(() => undefined)
      }
    }
    await rename(tmp, dest)
  }
  const job = (pending.get(key) ?? Promise.resolve()).then(run, run)
  pending.set(key, job)
  try {
    await job
  } finally {
    if (pending.get(key) === job) pending.delete(key)
    await unlink(tmp).catch(() => undefined)
  }
}

export async function atomicWrite(dest: string, bytes: Uint8Array): Promise<void> {
  const tmp = dest + '.' + randomUUID() + '.tmp'
  try {
    await writeFile(tmp, bytes, { flag: 'wx', flush: true })
  } catch (e) {
    await unlink(tmp).catch(() => undefined)
    throw e
  }
  await commit(tmp, dest)
}
