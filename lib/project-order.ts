export function orderProjects(saved: string[], visible: string[]) {
  const shown = new Set(visible)
  return [...new Set([...saved, ...visible])].filter(key => shown.has(key))
}

export function moveProject(saved: string[], visible: string[], source: string, target: string, after: boolean) {
  const order = [...new Set([...saved, ...visible])]
  if (source === target || !visible.includes(source) || !visible.includes(target)) return order
  order.splice(order.indexOf(source), 1)
  order.splice(order.indexOf(target) + Number(after), 0, source)
  return order
}
