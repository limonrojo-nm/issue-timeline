import { app, BrowserWindow, dialog, Menu, shell } from 'electron'
import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { createServer } from 'node:net'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { registerTerminals } from './desktop-terminal.ts'
import { readCredential, readSettings, showSettings } from './desktop-settings.ts'

const require = createRequire(import.meta.url)
app.setPath('userData', join(app.getPath('appData'), 'issue-timeline'))

let server: ChildProcess | undefined
const development = !app.isPackaged && process.argv.includes('--dev')
const port = development ? 4317 : 4318

function checkPort() {
  return new Promise<void>((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(port, '127.0.0.1', () => probe.close(error => error ? reject(error) : resolve()))
  })
}

app.whenReady().then(async () => {
  await checkPort()
  const origin = `http://127.0.0.1:${port}`
  const env: NodeJS.ProcessEnv = { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
  let serverDirectory = import.meta.dirname
  let arguments_ = [app.isPackaged ? '' : require.resolve('next/dist/bin/next'), development ? 'dev' : 'start',
    '-H', '127.0.0.1', '-p', String(port)]
  const settings = await readSettings()
  const workspace = process.env.TIMELINE_WORKSPACE || settings.workspace
  env.LINEAR_API_KEY = process.env.LINEAR_API_KEY?.trim() ||
    await readCredential(settings.encryptedKey).catch(() => undefined)
  env.GITHUB_TOKEN ||= await readCredential(settings.encryptedGitHubToken).catch(() => undefined)
  env.LINEAR_TEAM_KEY ||= settings.team
  env.TIMELINE_CACHE_DIR ||= settings.cacheDir
  env.TIMELINE_WORKSPACE = workspace
  env.TIMELINE_CONTEXT_DIR ||= settings.contextDir
  env.PATH = [join(homedir(), '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin', env.PATH].join(':')
  if (!env.GITHUB_TOKEN) {
    try {
      env.GITHUB_TOKEN = execFileSync('gh', ['auth', 'token', '--hostname', 'github.com'], {
        env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 3000,
      }).trim()
    } catch {}
  }
  if (app.isPackaged) {
    serverDirectory = join(import.meta.dirname, 'server')
    arguments_ = [join(serverDirectory, 'server.js')]
    Object.assign(env, { HOSTNAME: '127.0.0.1', PORT: String(port) })
  }

  server = spawn(process.execPath, arguments_, {
    cwd: serverDirectory,
    env,
    stdio: 'inherit',
  })
  for (let attempt = 0; ; attempt++) {
    try {
      await fetch(origin)
      break
    } catch (error) {
      if (attempt === 299 || server.exitCode !== null) throw error
      await new Promise(resolve => setTimeout(resolve, 100))
    }
  }
  const window = new BrowserWindow({
    width: 1450,
    height: 900,
    backgroundColor: '#23272e',
    webPreferences: { preload: join(import.meta.dirname, 'dashboard-preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true },
  })
  registerTerminals(window, origin, workspace || homedir())
  window.webContents.on('will-navigate', (event, url) => {
    if (new URL(url).origin !== origin) event.preventDefault()
  })
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (new URL(url).protocol === 'https:') void shell.openExternal(url)
    return { action: 'deny' }
  })
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Issue Timeline', submenu: [
      { role: 'about' }, { type: 'separator' },
      { label: 'Settings…', accelerator: 'CommandOrControl+,', click: () => showSettings(window) },
      { type: 'separator' }, { role: 'quit' },
    ] },
    { role: 'editMenu' }, { role: 'viewMenu' }, { role: 'windowMenu' },
  ]))
  const connected = (env.TIMELINE_SOURCE === 'github' && env.GITHUB_REPOSITORY) ||
    (env.TIMELINE_SOURCE === 'jira' && env.JIRA_BASE_URL) || env.LINEAR_API_KEY
  await window.loadURL(!connected ? origin + '/?demo' : origin)
  if (!env.LINEAR_API_KEY && app.isPackaged) showSettings(window)
}).catch(error => {
  console.error(error)
  if (app.isPackaged) dialog.showErrorBox('Could not open Issue Timeline',
    'Close any other Issue Timeline window and try again. Check local Keychain access if the problem persists.')
  app.quit()
})

app.on('window-all-closed', () => app.quit())
app.on('before-quit', () => server?.kill())
