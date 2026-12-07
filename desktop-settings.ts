import { app, BrowserWindow, dialog, ipcMain, safeStorage } from 'electron'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join } from 'node:path'

type Settings = {
  workspace?: string
  team?: string
  cacheDir?: string
  contextDir?: string
  encryptedKey?: string
  encryptedGitHubToken?: string
}
const settingsPath = () => join(app.getPath('userData'),
  app.isPackaged ? 'desktop-settings.json' : 'desktop-dev-settings.json')

export async function readSettings(): Promise<Settings> {
  try {
    return JSON.parse(await readFile(settingsPath(), 'utf8'))
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return {}
    throw error
  }
}

async function writeSettings(settings: Settings) {
  const path = settingsPath()
  const pending = `${path}.${randomUUID()}.tmp`
  await mkdir(dirname(path), { recursive: true, mode: 0o700 })
  try {
    await writeFile(pending, JSON.stringify(settings), { mode: 0o600, flag: 'wx' })
    await rename(pending, path)
  } finally {
    await unlink(pending).catch(() => {})
  }
}

export async function readCredential(encrypted?: string) {
  if (!encrypted) return undefined
  return (await safeStorage.decryptStringAsync(Buffer.from(encrypted, 'base64'))).result
}

async function updateCredential(value: string, remove: boolean, previous?: string) {
  if (value) {
    if (!safeStorage.isEncryptionAvailable()) throw new Error('Secure credential storage is unavailable')
    return (await safeStorage.encryptStringAsync(value)).toString('base64')
  }
  return remove ? undefined : previous
}

let settingsWindow: BrowserWindow | undefined

export function showSettings(parent: BrowserWindow) {
  if (settingsWindow) { settingsWindow.focus(); return }
  const window = new BrowserWindow({
    parent, width: 610, height: 690, minWidth: 440, minHeight: 460,
    webPreferences: { preload: join(import.meta.dirname, 'desktop-preload.cjs'), sandbox: true },
  })
  settingsWindow = window
  window.webContents.on('will-navigate', event => event.preventDefault())
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  ipcMain.handle('timeline-settings:load', async event => {
    if (event.sender !== window.webContents) return {}
    const { encryptedKey, encryptedGitHubToken, workspace, team, cacheDir, contextDir } = await readSettings()
    return { workspace, team, cacheDir, contextDir, hasKey: Boolean(encryptedKey), hasGitHubToken: Boolean(encryptedGitHubToken) }
  })
  ipcMain.handle('timeline-settings:choose', async event => {
    if (event.sender !== window.webContents) return undefined
    const result = await dialog.showOpenDialog(window, { properties: ['openDirectory'] })
    return result.filePaths[0]
  })
  ipcMain.handle('timeline-settings:save', async (event, input: unknown) => {
    if (event.sender !== window.webContents || !input || typeof input !== 'object') return { error: 'Invalid settings request.' }
    const { workspace, team, cacheDir, contextDir, key, github, removeKey, removeGitHub } = input as Record<string, unknown>
    if (typeof workspace !== 'string' || typeof team !== 'string' ||
        typeof contextDir !== 'string' || typeof cacheDir !== 'string' || typeof key !== 'string' || typeof github !== 'string' ||
        typeof removeKey !== 'boolean' || typeof removeGitHub !== 'boolean') return { error: 'Invalid settings request.' }
    if (key && !/^lin_api_[a-z0-9]+$/i.test(key)) return { error: 'Enter a valid Linear personal API key.' }
    if (github && !/^[a-z0-9_]+$/i.test(github)) return { error: 'Enter a valid GitHub token.' }
    if (team && !/^[a-z0-9]+$/i.test(team)) return { error: 'Enter the Linear team key, such as ENG.' }
    if (workspace && (!isAbsolute(workspace) ||
        !(await stat(workspace).catch(() => null))?.isDirectory())) {
      return { error: 'Choose an existing workspace directory.' }
    }
    if (contextDir && (!isAbsolute(contextDir) ||
        !(await stat(contextDir).catch(() => null))?.isDirectory())) {
      return { error: 'Choose an existing context folder.' }
    }
    if (cacheDir && (!isAbsolute(cacheDir) || cacheDir.includes('\0'))) {
      return { error: 'Enter absolute paths for the cache folder.' }
    }
    try {
      const old = await readSettings()
      await writeSettings({
        workspace: workspace || undefined, team: team.toUpperCase() || undefined,
        cacheDir: cacheDir || undefined,
        contextDir: contextDir || undefined,
        encryptedKey: await updateCredential(key, removeKey, old.encryptedKey),
        encryptedGitHubToken: await updateCredential(github, removeGitHub, old.encryptedGitHubToken),
      })
      app.relaunch()
      app.quit()
      return {}
    } catch {
      return { error: 'Could not save settings. Check macOS Keychain access and try again.' }
    }
  })
  window.on('closed', () => {
    settingsWindow = undefined
    for (const channel of ['load', 'choose', 'save']) ipcMain.removeHandler(`timeline-settings:${channel}`)
  })
  void window.loadFile(join(import.meta.dirname, 'desktop-settings.html'))
}
