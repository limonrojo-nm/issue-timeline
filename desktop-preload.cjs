const { ipcRenderer } = require('electron')

window.addEventListener('DOMContentLoaded', () => {
  const field = id => document.getElementById(id)
  const save = field('save')
  const status = field('status')
  const paths = ['workspace', 'team', 'cacheDir', 'contextDir']
  ipcRenderer.invoke('timeline-settings:load').then(settings => {
    for (const id of paths) field(id).value = settings[id] || ''
    field('key').placeholder = settings.hasKey ? 'Saved securely' : ''
    field('github').placeholder = settings.hasGitHubToken ? 'Saved securely' : ''
    field('removeKeyLabel').hidden = !settings.hasKey
    field('removeGitHubLabel').hidden = !settings.hasGitHubToken
    save.disabled = false
  }).catch(() => { status.textContent = 'Could not load settings.' })
  for (const [button, input] of [['choose', 'workspace'], ['chooseContext', 'contextDir']]) {
    field(button).addEventListener('click', async () => {
      const path = await ipcRenderer.invoke('timeline-settings:choose')
      if (path) field(input).value = path
    })
  }
  document.querySelector('form').addEventListener('submit', async event => {
    event.preventDefault()
    save.disabled = true
    const values = Object.fromEntries([...paths, 'key', 'github'].map(id => [id, field(id).value.trim()]))
    try {
      const result = await ipcRenderer.invoke('timeline-settings:save', {
        ...values, removeKey: field('removeKey').checked, removeGitHub: field('removeGitHub').checked,
      })
      if (!result.error) return
      status.textContent = result.error
    } catch {
      status.textContent = 'Could not save settings.'
    }
    save.disabled = false
  })
})
