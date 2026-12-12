const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { spawn } = require('node:child_process')

async function main() {
  const root = path.resolve(__dirname, '..')
  // Squirrel's resource editor cannot reliably open non-ASCII output paths.
  const stage = await fs.mkdtemp(path.join(os.tmpdir(), 'ragebait-forge-'))
  const env = { ...process.env, FORGE_OUT_DIR: stage }
  const version = require('electron/package.json').version
  const archiveName = 'electron-v' + version + '-win32-' + process.arch + '.zip'
  if (!env.ELECTRON_ZIP_DIR && env.LOCALAPPDATA) {
    const cache = path.join(env.LOCALAPPDATA, 'electron', 'Cache')
    const entries = await fs.readdir(cache, { withFileTypes: true }).catch(() => [])
    for (const entry of entries.filter(entry => entry.isDirectory())) {
      const dir = path.join(cache, entry.name)
      if (await fs.stat(path.join(dir, archiveName)).catch(() => null)) {
        env.ELECTRON_ZIP_DIR = dir
        break
      }
    }
  }
  const cli = require.resolve('@electron-forge/cli/dist/electron-forge.js')
  const child = spawn(process.execPath, [cli, 'make'], { cwd: root, env, stdio: 'inherit' })
  const code = await new Promise((resolve, reject) => {
    child.once('error', reject)
    child.once('exit', resolve)
  })
  if (code !== 0) throw Error('Forge failed. Build logs refer to ' + stage)
  await fs.cp(path.join(stage, 'make'), path.join(root, 'out', 'make'), { recursive: true })
  const portable = require('../package.json').productName + '-win32-' + process.arch
  await fs.cp(path.join(stage, portable), path.join(root, 'out', portable), { recursive: true })
  await fs.rm(stage, { recursive: true })
}
main().catch(error => { console.error(error); process.exitCode = 1 })
