const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' })

export function todayFilename(date = new Date()) {
  return `today-${dateFormat.format(date)}.md`
}

export function focusIdentifiers(markdown: string) {
  const focus = markdown.split(/^##[ \t]+/m).find(section => /^Focus[ \t]*\r?\n/i.test(section))
  const identifiers = new Set<string>()
  let parent: string[] = []
  for (const match of focus?.matchAll(/^([ \t]*)[-*] \[([ xX])\] (.*)$/gm) ?? []) {
    const [, indent, checked, text] = match
    const ids = text.match(/\bGOV-\d+\b/gi) ?? []
    if (!indent) parent = ids
    if (checked === ' ') {
      for (const id of ids.length ? ids : parent) identifiers.add(id.toUpperCase())
    }
  }
  return [...identifiers]
}
