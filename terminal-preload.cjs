const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('terminalSession', {
  resize: (cols, rows) => ipcRenderer.send('terminal:resize', cols, rows),
  input: data => ipcRenderer.send('terminal:input', data),
  onOutput: receive => { ipcRenderer.on('terminal:output', (_event, data) => receive(data)) },
})
