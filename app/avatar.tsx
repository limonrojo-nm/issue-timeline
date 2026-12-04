import { useState } from 'react'
import type { Person } from '../lib/types.ts'

export function Avatar({ person, label }: { person: Person; label: string }) {
  const [failed, setFailed] = useState(false)
  const description = `${label}: ${person.name}`
  return <span className="avatar" title={description} aria-label={description} role="img">
    {!failed && person.avatarUrl?.startsWith('https://') ?
      <img src={person.avatarUrl} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} /> :
      person.name.slice(0, 1).toUpperCase()}
  </span>
}
