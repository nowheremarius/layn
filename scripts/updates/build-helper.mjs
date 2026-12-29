import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { mkdirSync } from 'node:fs'

mkdirSync('out-helper', { recursive: true })
const compiler = join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe')
execFileSync(
  compiler,
  [
    '/nologo',
    '/target:winexe',
    '/optimize+',
    '/reference:System.IO.Compression.FileSystem.dll',
    '/reference:System.Windows.Forms.dll',
    '/codepage:65001',
    '/out:' + join('out-helper', 'LaynUpdate.exe'),
    join('scripts', 'updates', 'LaynUpdate.cs'),
  ],
  { stdio: 'inherit' },
)
