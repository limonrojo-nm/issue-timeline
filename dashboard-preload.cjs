const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('openTimelineTerminal', issueId =>
  ipcRenderer.invoke('timeline:open-terminal', issueId))

contextBridge.exposeInMainWorld('layoutTimelineTerminal', (issueId, bounds) =>
  ipcRenderer.send('timeline:layout-terminal', issueId, bounds))
