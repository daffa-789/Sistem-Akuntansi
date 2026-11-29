// Menjalankan Finova di peramban langsung dari sumber memakai Bun.
// Tanpa argumen = peramban sistem dibuka; -no-browser untuk server saja.
import { spawn } from 'node:child_process'
import path from 'node:path'

const isWindows = process.platform === 'win32'
const bunBin = isWindows ? 'bun.exe' : 'bun'
const serverEntry = path.resolve('server', 'index.ts')

const args = process.argv.slice(2)
if (!args.length) args.push('-browser')

const child = spawn(bunBin, ['run', serverEntry, ...args], {
  stdio: 'inherit',
  windowsHide: true
})

child.on('error', (error) => {
  console.error(`Gagal menjalankan server: ${error.message}`)
  process.exitCode = 1
})
child.on('exit', (code) => {
  process.exitCode = code ?? 0
})

// Teruskan Ctrl+C ke proses anak supaya server bisa menutup database dengan rapi.
process.on('SIGINT', () => {
  if (!child.killed) child.kill(isWindows ? undefined : 'SIGTERM')
})
process.on('SIGTERM', () => {
  if (!child.killed) child.kill('SIGTERM')
})
