import { packager } from '@electron/packager'
import { execFileSync } from 'node:child_process'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

if (process.platform !== 'darwin') throw new Error('The macOS app must be packaged on macOS')

const stage = await mkdtemp(join(tmpdir(), 'issue-timeline-package-'))
try {
  const bundle = join(stage, 'bundle')
  const iconset = join(stage, 'Timeline.iconset')
  const icon = join(stage, 'Timeline.icns')
  await mkdir(bundle)
  await mkdir(iconset)
  execFileSync('swift', ['scripts/icon.swift', iconset], { stdio: 'inherit' })
  execFileSync('iconutil', ['-c', 'icns', iconset, '-o', icon], { stdio: 'inherit' })

  const files = [
    'desktop.ts', 'desktop-settings.ts', 'desktop-settings.html', 'desktop-preload.cjs',
    'desktop-terminal.ts', 'dashboard-preload.cjs', 'terminal.html', 'terminal-preload.cjs', 'terminal-renderer.js',
    'terminal-fonts',
    'node_modules/node-pty', 'node_modules/@xterm/xterm', 'node_modules/@xterm/addon-fit',
  ]
  await Promise.all(files.map(file => cp(file, join(bundle, file), { recursive: true })))
  await cp('.next/standalone', join(bundle, 'server'), {
    recursive: true,
    filter: path => !path.split('/').at(-1)?.startsWith('.env'),
  })
  await cp('.next/static', join(bundle, 'server', '.next', 'static'), { recursive: true })

  const { name, version, main, type } = JSON.parse(await readFile('package.json', 'utf8'))
  const { version: electronVersion } = JSON.parse(await readFile('node_modules/electron/package.json', 'utf8'))
  await writeFile(join(bundle, 'package.json'), JSON.stringify({ name, productName: 'Issue Timeline', version, main, type }))
  const paths = await packager({
    dir: bundle,
    out: resolve('dist'),
    name: 'Issue Timeline',
    appBundleId: 'com.limonrojo.issue-timeline',
    platform: 'darwin',
    arch: process.arch,
    electronVersion,
    icon,
    prune: false,
    asar: false,
    overwrite: true,
  })
  for (const path of paths) {
    const app = join(path, 'Issue Timeline.app')
    execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' })
    console.log(app)
  }
} finally {
  await rm(stage, { recursive: true, force: true })
}
