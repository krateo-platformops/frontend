// @vitest-environment jsdom
/**
 * A session that EXPIRES is not a sign-out: the browser keeps the first person's conversations, drafts and cached answers.
 * When somebody else signs in, none of it may be there for them. The same person coming back keeps everything.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { QueryClient } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { agentikoComposerDraftStore } from '../components/Agentiko/composerDraftStore'
import { agentikoConversationStore } from '../components/Agentiko/conversationStore'
import { ARCHIVE_KEY, CURRENT_KEY } from '../components/Agentiko/storageKeys'

import { clearPersonData, onPersonChange, writeSignIn } from './signInSession'

const answer = (username: string, displayName = username) => ({ accessToken: `token-of-${username}`, groups: [], user: { avatarURL: '', displayName, username } })

/** Ada used the portal, her session ran out (no sign-out), and everything of hers is still here. */
const adaWasHere = () => {
  localStorage.setItem('K_user', JSON.stringify(answer('ada', 'Ada L.')))
  agentikoConversationStore.setMessages([{ createdAt: 1, id: 'u1', role: 'user', text: 'what is in the secret namespace of ada?' }])
  agentikoConversationStore.archiveAndReset()
  agentikoConversationStore.setMessages([{ createdAt: 2, id: 'u2', role: 'user', text: 'a live question of ada' }])
  agentikoComposerDraftStore.setTypedDraft('half a question of ada')
  localStorage.setItem('K_draft__ada__ns__orders', '{"name":"ada-order"}')
  localStorage.setItem('K_draft_at__ada__ns__orders', '123')
  localStorage.setItem('krateo-palette-recent', '["ada-page"]')
  sessionStorage.setItem('KrateoStepUp', '{"for":"ada"}')
}

describe('another person signs in on a browser whose session ran out', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    agentikoConversationStore.reset()
    agentikoComposerDraftStore.clear()
  })
  afterEach(() => { vi.restoreAllMocks() })

  it('the setup is real: before the sign-in, Ada’s conversations are stored and in memory', () => {
    adaWasHere()
    expect(localStorage.getItem(CURRENT_KEY)).toContain('a live question of ada')
    expect(localStorage.getItem(ARCHIVE_KEY)).toContain('secret namespace of ada')
    expect(agentikoConversationStore.getSnapshot().messages).toHaveLength(1)
  })

  it('a different person sees none of it: storage, sessionStorage, drafts, the stores in memory and the query cache', () => {
    adaWasHere()
    const queries = new QueryClient()
    queries.setQueryData(['widget', 'ada'], { secret: 'ada' })
    onPersonChange(() => { queries.clear() })

    expect(writeSignIn(answer('grace', 'Grace H.'))).toBe(true)

    expect(localStorage.getItem(CURRENT_KEY)).toBeNull()
    expect(localStorage.getItem(ARCHIVE_KEY)).toBeNull()
    expect(localStorage.getItem('K_draft__ada__ns__orders')).toBeNull()
    expect(localStorage.getItem('K_draft_at__ada__ns__orders')).toBeNull()
    expect(localStorage.getItem('krateo-palette-recent')).toBeNull()
    expect(sessionStorage.getItem('KrateoStepUp')).toBeNull()
    expect(agentikoConversationStore.getSnapshot().messages).toEqual([])
    expect(agentikoConversationStore.sessions()).toEqual([])
    expect(agentikoComposerDraftStore.getSnapshot().text).toBe('')
    expect(queries.getQueryData(['widget', 'ada'])).toBeUndefined()
    // and the new person IS signed in
    expect((JSON.parse(localStorage.getItem('K_user') ?? '{}') as { user: { username: string } }).user.username).toBe('grace')
  })

  it('the same person signing in again keeps everything', () => {
    adaWasHere()
    expect(writeSignIn(answer('ada', 'Ada Lovelace (renamed)'))).toBe(false)
    expect(localStorage.getItem(CURRENT_KEY)).toContain('a live question of ada')
    expect(localStorage.getItem(ARCHIVE_KEY)).toContain('secret namespace of ada')
    expect(localStorage.getItem('K_draft__ada__ns__orders')).not.toBeNull()
    expect(agentikoConversationStore.getSnapshot().messages).toHaveLength(1)
    expect(agentikoComposerDraftStore.getSnapshot().text).toBe('half a question of ada')
  })

  it('the person is compared by the account name, not the display name: the same display name is another person', () => {
    adaWasHere()
    expect(writeSignIn(answer('mallory', 'Ada L.'))).toBe(true)
    expect(localStorage.getItem(ARCHIVE_KEY)).toBeNull()
  })

  it('a sign-in with no account name cannot be shown to be the same person: it clears', () => {
    adaWasHere()
    expect(writeSignIn({ accessToken: 't', groups: [], user: null })).toBe(true)
    expect(localStorage.getItem(ARCHIVE_KEY)).toBeNull()
  })

  it('nobody was signed in here: nothing is compared and nothing is touched', () => {
    localStorage.setItem('krateo-palette-recent', '["page"]')
    expect(writeSignIn(answer('grace'))).toBe(false)
    expect(localStorage.getItem('krateo-palette-recent')).toBe('["page"]')
  })

  it('the browser’s own settings stay, and so do the keys of a sign-in under way', () => {
    adaWasHere()
    const stay: Record<string, string> = {
      K_sessionResumeNext: '/compositions',
      KrateoSLV: 'verifier',
      'krateo-table-column-widths:abc': '{"a":10}',
      'krateo-theme-mode': 'dark',
      'krateo-visitor-locale': 'it',
      'krateo.agentiko.rail-width': '420',
      'krateo.builder-guide.hidden.portal-builder': '1',
      'krateo.sider.collapsed.app-shell': '1',
    }
    Object.entries(stay).forEach(([name, value]) => { localStorage.setItem(name, value) })
    writeSignIn(answer('grace'))
    Object.entries(stay).forEach(([name, value]) => { expect(localStorage.getItem(name), name).toBe(value) })
  })

  it('a store that throws on reset does not stop the others or the sign-in', () => {
    adaWasHere()
    const off = onPersonChange(() => { throw new Error('broken store') })
    expect(() => { writeSignIn(answer('grace')) }).not.toThrow()
    off()
    expect(localStorage.getItem(ARCHIVE_KEY)).toBeNull()
    expect(agentikoConversationStore.getSnapshot().messages).toEqual([])
  })

  it('clearPersonData alone leaves the sign-in decision to the caller', () => {
    adaWasHere()
    clearPersonData()
    expect(localStorage.getItem(CURRENT_KEY)).toBeNull()
  })
})

describe('K_user has ONE writer', () => {
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) { return name === 'node_modules' ? [] : walk(full) }

    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) && !name.endsWith('testSupport.ts') ? [full] : []
  })

  it('no source file writes the sign-in except utils/signInSession.ts: a second writer would skip the comparison', () => {
    const root = join(__dirname, '..')
    const writers = walk(root)
      .filter((file) => /localStorage\.setItem\(\s*['"`]K_user['"`]/.test(readFileSync(file, 'utf8')))
      .map((file) => file.slice(root.length + 1))
    expect(writers).toEqual(['utils/signInSession.ts'])
  })
})
