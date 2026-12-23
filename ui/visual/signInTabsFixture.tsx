import { useSyncExternalStore } from 'react'

import { agentikoConversationStore } from '../src/components/Agentiko/conversationStore'
import { writeSignIn } from '../src/utils/signInSession'

import type { Fixtures } from './harness'

/**
 * `?fixture=sign-in-tabs`: what a tab holds for the person it was opened with, and the one writer of the sign-in. signInTabs.spec.ts opens it in
 * two tabs of one browser context (one `localStorage`, as two tabs of a browser share it), signs a person in from one and reads the other.
 */
const answerOf = (username: string) => ({ accessToken: `token-of-${username}`, groups: [], user: { avatarURL: '', displayName: username, username } })

const Tab = () => {
  const { messages } = useSyncExternalStore(agentikoConversationStore.subscribe, agentikoConversationStore.getSnapshot)
  const name = (() => {
    try {
      return (JSON.parse(localStorage.getItem('K_user') ?? '{}') as { user?: { username?: string } }).user?.username ?? ''
    } catch {
      return ''
    }
  })()

  return (
    <div>
      <p data-testid='who'>{name}</p>
      <input aria-label='Half-filled form' type='text' />
      <ul data-testid='conversation'>{messages.map((message) => <li key={message.id}>{message.text}</li>)}</ul>
      <button onClick={() => { writeSignIn(answerOf('ada')) }} type='button'>Sign in as ada</button>
      <button onClick={() => { writeSignIn(answerOf('grace')) }} type='button'>Sign in as grace</button>
      <button onClick={() => { writeSignIn({ accessToken: 't', groups: [], user: null }) }} type='button'>Sign in with no name</button>
      <button onClick={() => { agentikoConversationStore.setMessages([{ createdAt: 1, id: 'u1', role: 'user', text: 'a question that only ada asked' }]) }} type='button'>Ask as the one signed in</button>
    </div>
  )
}

export const fixtures: Fixtures = {
  'sign-in-tabs': () => <Tab />,
}
