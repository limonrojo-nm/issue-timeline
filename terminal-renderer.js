const container = document.getElementById('terminal')
const terminal = new Terminal({
  fontFamily: 'Hack, "MesloLGS Nerd Font Mono", Menlo, monospace',
  fontSize: 17,
  lineHeight: 1.2,
  theme: { background: '#1e2227', foreground: '#e3e7ee' },
  cursorBlink: true,
})

async function openTerminal() {
  await Promise.allSettled([document.fonts.load('17px Hack'), document.fonts.load('700 17px Hack')])
  const fit = new FitAddon.FitAddon()
  terminal.loadAddon(fit)
  terminal.open(container)
  terminalSession.onOutput(data => terminal.write(data))
  terminal.onData(data => terminalSession.input(data))
  fit.fit()
  terminalSession.resize(terminal.cols, terminal.rows)
  terminal.onResize(({ cols, rows }) => terminalSession.resize(cols, rows))
  new ResizeObserver(() => fit.fit()).observe(container)
  terminal.focus()
}

void openTerminal()
