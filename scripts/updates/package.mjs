// Local release preparation. The signing key is protected by Windows DPAPI for
// the publisher account only. The generated marker belongs at the end of the release notes.
import { readFileSync, createReadStream, writeFileSync, existsSync } from 'node:fs'
import { renameSync } from 'node:fs'
import { createHash, createPrivateKey, sign, verify } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { resolve, join } from 'node:path'

const folder = resolve(process.argv[2] || 'release')
const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
const exe = join(folder, 'Layn-Portable-' + version + '.exe')
const zip = join(folder, 'Layn-Update-' + version + '.zip')
const build = join(folder, 'win-unpacked')
const powershell = join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
const ps = (command) =>
  execFileSync(powershell, ['-NoProfile', '-NonInteractive', '-Command', "$ErrorActionPreference='Stop';" + command], {
    windowsHide: true,
    env: { ...process.env, LAYN_OUT: zip + '.building', LAYN_IN: build },
  })
if (!existsSync(exe) || !existsSync(join(build, 'resources', 'LaynUpdate.exe')))
  throw Error('Build both Windows packages first')
const secret = ps(
  "Add-Type -AssemblyName System.Security;$p=Join-Path $env:LOCALAPPDATA 'LaynRelease/signing.dpapi';$b=[Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($p),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser);[Console]::OpenStandardOutput().Write($b,0,$b.Length)",
)
const key = createPrivateKey({ key: secret, type: 'pkcs8', format: 'der' })
secret.fill(0)
ps(
  'Add-Type -AssemblyName System.IO.Compression.FileSystem;[IO.Compression.ZipFile]::CreateFromDirectory($env:LAYN_IN,$env:LAYN_OUT,[IO.Compression.CompressionLevel]::Fastest,$false)',
)
renameSync(zip + '.building', zip)
async function hash(path) {
  const h = createHash('sha256')
  for await (const part of createReadStream(path)) h.update(part)
  return h.digest('hex')
}
const message = Buffer.from(JSON.stringify({ version, installed: await hash(zip), portable: await hash(exe) }))
const signature = sign(null, message, key)
if (!verify(null, message, readFileSync('src/main/release-key.pem'), signature)) throw Error('Signing key mismatch')
writeFileSync(
  join(folder, 'release-marker.txt'),
  '<!-- layn-v1 ' + message.toString('base64') + '.' + signature.toString('base64') + ' -->\n',
)
console.log('Prepared local update ZIP and signed release marker for ' + version)
