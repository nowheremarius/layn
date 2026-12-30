import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'
import { writeFileSync, readFileSync, mkdirSync, existsSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { ink } from './ink.mjs'

const preview = process.argv[2] === '--preview'
const { version } = JSON.parse(readFileSync('package.json'))
const dir = resolve('out-setup')
mkdirSync(dir, { recursive: true })
const name = 'Layn-Setup-' + version + '.exe'
const source = resolve(process.argv[2] || 'release', name)
const target = resolve(process.argv[3] || 'release/animated', preview ? 'Preview.exe' : name)
if (!preview && (target === source || !existsSync(source)))
  throw Error('Provide the original NSIS build and a separate output directory')
mkdirSync(resolve(target, '..'), { recursive: true })
const fx = join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319')
const res = (path, key) => '/resource:' + path + ',' + key
const banner = readFileSync('docs/brand/banner.svg', 'utf8').split('</g>')[0]
const logo = Array.from(
  banner.matchAll(/translate\((\d+)\)" d="([^"]+)"/g),
  ([, x, d]) =>
    '<Path Fill="#FAFAFA" Data="' +
    d +
    '"><Path.RenderTransform><MatrixTransform Matrix="1,0,0,-1,' +
    x +
    ',1110"/></Path.RenderTransform></Path>'
).join('')
if (!logo) throw Error('Missing Layn wordmark')
writeFileSync(join(dir, 'window.xaml'), readFileSync('scripts/setup/Window.xaml', 'utf8').replace('<!--LOGO-->', logo))
writeFileSync(
  join(dir, 'version.cs'),
  '[assembly:System.Reflection.AssemblyVersion("' +
    version +
    '.0")]\n[assembly:System.Reflection.AssemblyTitle("Layn Setup")]\n[assembly:System.Reflection.AssemblyProduct("Layn")]'
)
const layers = [0, 1, 2].map((i) => {
  const file = join(dir, 'ink' + i + '.png')
  if (!existsSync(file) || !preview || process.argv.includes('--ink')) writeFileSync(file, ink(i))
  return res(file, 'ink' + i)
})
if (!preview) {
  const digest = createHash('sha256').update(readFileSync(source)).digest('hex').match(/../g).join('-').toUpperCase()
  writeFileSync(join(dir, 'payload.cs'), 'static class Payload {public const string Digest="' + digest + '";}')
}
execFileSync(
  join(fx, 'csc.exe'),
  [
    '/nologo',
    '/out:' + target + '.tmp.exe',
    '/target:winexe',
    '/optimize+',
    '/platform:x64',
    '/codepage:65001',
    '/win32icon:' + resolve('build/icon.ico'),
    '/reference:System.Xaml.dll',
    '/reference:System.Windows.Forms.dll',
    ...['WindowsBase', 'PresentationCore', 'PresentationFramework'].map(
      (n) => '/reference:' + join(fx, 'WPF', n + '.dll')
    ),
    res(join(dir, 'window.xaml'), 'layout'),
    ...layers,
    ...(preview ? ['/define:PREVIEW'] : [res(source, 'setup'), join(dir, 'payload.cs')]),
    join(dir, 'version.cs'),
    resolve('scripts/setup/Setup.cs')
  ],
  { stdio: 'inherit' }
)
renameSync(target + '.tmp.exe', target)
console.log(target)
