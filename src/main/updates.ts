import { app, BrowserWindow, dialog, net } from 'electron'
import { spawn } from 'node:child_process'
import { createHash, randomUUID, verify } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { copyFile, mkdir, rm, writeFile, unlink } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { tmpdir } from 'node:os'
import { getLang } from './i18n'
import { diagLog } from './diag'
import publicKey from './release-key.pem?raw'

const repo = 'nowheremarius/layn'
type Mode = 'portable' | 'installed'
interface Candidate {
  version: string
  digest: string
  url: string
  size: number
  mode: Mode
}
type Release = {
  draft: boolean
  prerelease: boolean
  tag_name: string
  body: string
  assets: { name: string; size: number; state: string }[]
}

function parts(version: string) {
  const m = /^(0|[1-9]\d{0,6})\.(0|[1-9]\d{0,6})\.(0|[1-9]\d{0,6})(?:-beta(?:\.(\d{1,6}))?)?$/.exec(version)
  if (!m) return null
  return [+m[1], +m[2], +m[3], version.includes('-beta') ? Number(m[4] || 0) : Infinity]
}
function newer(a: string, b: string) {
  const x = parts(a),
    y = parts(b)
  if (!x || !y) return false
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] > y[i]
  return false
}
export function selectUpdate(releases: Release[], current: string, mode: Mode): Candidate | undefined {
  let best: Candidate | undefined
  for (const rel of releases) {
    if (!rel || rel.draft || !rel.tag_name?.startsWith('v') || !Array.isArray(rel.assets)) continue
    const version = rel.tag_name.slice(1)
    if (!newer(version, best?.version ?? current)) continue
    if (!current.includes('-beta') && (rel.prerelease || version.includes('-beta'))) continue
    const match = /<!-- layn-v1 ([A-Za-z0-9+/=]{1,1024})\.([A-Za-z0-9+/=]{88}) -->/.exec(rel.body || '')
    if (!match) continue
    const bytes = Buffer.from(match[1], 'base64')
    if (!verify(null, bytes, publicKey, Buffer.from(match[2], 'base64'))) continue
    const meta = JSON.parse(bytes.toString('utf8'))
    if (meta.version !== version || !/^[a-f0-9]{64}$/.test(meta[mode])) continue
    const name = mode === 'portable' ? 'Layn-Portable-' + version + '.exe' : 'Layn-Update-' + version + '.zip'
    const file = rel.assets.find((a) => a.name === name && a.state === 'uploaded')
    if (!file || !Number.isSafeInteger(file.size) || file.size <= 0 || file.size > 1073741824) continue
    best = {
      version,
      digest: meta[mode],
      url: 'https://github.com/' + repo + '/releases/download/v' + version + '/' + name,
      size: file.size,
      mode,
    }
  }
  return best
}

const text = (ru: string, en: string) => (getLang() === 'ru' ? ru : en)
const request = (url: string, timeout: number) =>
  net.fetch(url, {
    credentials: 'omit',
    cache: 'no-store',
    signal: AbortSignal.timeout(timeout),
    headers: { 'User-Agent': 'Layn-Windows/' + app.getVersion() },
  })
async function download(win: BrowserWindow, c: Candidate, folder: string) {
  const response = await request(c.url, 900000)
  if (!response.ok || !response.body) throw Error('HTTP ' + response.status)
  const hash = createHash('sha256')
  let total = 0
  const body = response.body
  async function* checked() {
    const reader = body!.getReader()
    try {
      while (true) {
        const chunk = await reader.read()
        if (chunk.done) break
        total += chunk.value.byteLength
        if (total > c.size || win.isDestroyed()) throw Error('Transfer interrupted')
        hash.update(chunk.value)
        win.setProgressBar(total / c.size)
        yield chunk.value
      }
    } finally {
      await reader.cancel().catch(() => {})
    }
  }
  await pipeline(checked(), createWriteStream(join(folder, 'payload'), { flags: 'wx' }))
  if (total !== c.size || hash.digest('hex') !== c.digest) throw Error('Invalid update payload')
  await copyFile(join(process.resourcesPath, 'LaynUpdate.exe'), join(folder, 'LaynUpdate.exe'))
}

// Only the main process can choose the feed, the target path and the update helper.
export function updater(win: BrowserWindow) {
  let checked = false,
    pending: (Candidate & { folder: string }) | undefined
  let saved = false
  const portable = process.env.PORTABLE_EXECUTABLE_FILE
  const target = portable || process.execPath
  const discard = async (folder: string) => {
    if (dirname(folder) !== tmpdir() || !folder.startsWith(join(tmpdir(), 'layn-update-'))) return
    await rm(folder, { recursive: true, force: true }).catch(() => {})
  }
  const failure = (e: unknown) => {
    diagLog('Update: ' + String(e))
    if (!win.isDestroyed())
      void dialog.showMessageBox(win, {
        type: 'warning',
        message: text(
          'Не удалось обновить Layn. Текущая версия сохранена.',
          'Layn could not update. Your current version is unchanged.',
        ),
        buttons: ['OK'],
      })
  }
  const check = async () => {
    let found: Candidate | undefined
    try {
      const res = await request('https://api.github.com/repos/' + repo + '/releases?per_page=30', 12000)
      if (!res.ok) return
      found = selectUpdate((await res.json()) as Release[], app.getVersion(), portable ? 'portable' : 'installed')
    } catch (e) {
      diagLog('Update check: ' + String(e))
      return
    }
    if (!found || win.isDestroyed()) return
    const result = await dialog.showMessageBox(win, {
      type: 'info',
      title: 'Layn',
      message: text('Доступна новая версия Layn ', 'Layn update available: ') + found.version,
      detail: text(
        'После загрузки Layn сохранит рисунок и перезапустится.',
        'After downloading, Layn will save your work and restart.',
      ),
      buttons: [text('Отмена', 'Cancel'), text('Обновить', 'Update')],
      cancelId: 0,
      defaultId: 1,
      noLink: true,
    })
    if (result.response !== 1 || win.isDestroyed()) return
    const folder = join(tmpdir(), 'layn-update-' + randomUUID())
    try {
      // Test actual write permission before downloading or closing the editor.
      const probe = join(dirname(target), '.layn-check-' + randomUUID())
      await writeFile(probe, '', { flag: 'wx' })
      await unlink(probe)
      await mkdir(folder)
      await download(win, found, folder)
      if (win.isDestroyed()) {
        await discard(folder)
        return
      }
      pending = { ...found, folder }
      win.close()
    } catch (e) {
      await discard(folder)
      failure(e)
    } finally {
      if (!win.isDestroyed()) win.setProgressBar(-1)
    }
  }
  return {
    ready() {
      if (checked || !app.isPackaged || process.platform !== 'win32') return
      checked = true
      const receipt = process.env.LAYN_RECEIPT
      delete process.env.LAYN_RECEIPT
      if (receipt && /^layn-update-[a-f0-9-]{36}$/.test(receipt)) {
        void writeFile(join(tmpdir(), receipt, 'ready'), app.getVersion(), { flag: 'wx' }).catch((e) =>
          diagLog(String(e)),
        )
        return
      }
      setTimeout(() => {
        if (!win.isDestroyed()) void check().catch(failure)
      }, 4500).unref()
    },
    approve(ok: boolean) {
      saved = ok
      if (!ok && pending) {
        void discard(pending.folder)
        pending = undefined
      }
    },
    closed() {
      if (!pending) return
      const { folder, digest, mode } = pending
      if (!saved) {
        void discard(folder)
        return
      }
      const child = spawn(join(folder, 'LaynUpdate.exe'), [], {
        cwd: folder,
        windowsHide: true,
        detached: true,
        stdio: 'ignore',
        env: {
          ...process.env,
          LAYN_PARENT: String(process.pid),
          LAYN_MODE: mode,
          LAYN_HASH: digest,
          LAYN_LANG: getLang(),
          LAYN_TARGET: target,
          LAYN_PROFILE: app.getPath('userData'),
        },
      })
      child.once('error', (e) => {
        diagLog('Update helper: ' + String(e))
        app.relaunch()
      })
      child.unref()
      app.quit()
    },
  }
}
