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
import { rememberRecent } from '../components/CommandPalette/paletteModel'
import { writeSeenAt } from '../components/Notifications/notificationsModel'
import { writeDraft } from '../widgets/Form/formDrafts'

import { adoptStoredPerson, clearPersonData, isAnotherPerson, isLeaving, mayWritePersonalData, onPersonChange, setReloaderForTests, writeSignIn } from './signInSession'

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
  adoptStoredPerson()
}

describe('another person signs in on a browser whose session ran out', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    agentikoConversationStore.reset()
    agentikoComposerDraftStore.clear()
    adoptStoredPerson()
    setReloaderForTests(() => undefined)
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

/** A tab opened with Ada; `localStorage` is shared by the browser's tabs, the tab's memory is its own. */
describe('a tab that was opened with one person while another signs in elsewhere', () => {
  let reload: ReturnType<typeof vi.fn<() => void>>
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    agentikoConversationStore.reset()
    agentikoComposerDraftStore.clear()
    adoptStoredPerson()
    reload = vi.fn<() => void>()
    setReloaderForTests(reload)
  })
  afterEach(() => { vi.restoreAllMocks() })

  /** Grace signed in in ANOTHER tab: everything of Ada's is gone from storage and K_user is Grace's. This tab still holds Ada's. */
  const graceSignedInElsewhere = () => {
    localStorage.clear()
    localStorage.setItem('K_user', JSON.stringify(answer('grace')))
  }
  const storageEvent = () => window.dispatchEvent(new StorageEvent('storage', { key: 'K_user', newValue: localStorage.getItem('K_user'), storageArea: localStorage }))

  it('the storage event: the tab empties what it holds for Ada, takes her sessionStorage with it, and reloads once', () => {
    adaWasHere()
    graceSignedInElsewhere()
    storageEvent()
    expect(agentikoConversationStore.getSnapshot().messages).toEqual([])
    expect(agentikoComposerDraftStore.getSnapshot().text).toBe('')
    expect(sessionStorage.getItem('KrateoStepUp')).toBeNull()
    expect(reload).toHaveBeenCalledTimes(1)
    // the shared storage is already Grace's: this tab does not wipe it
    expect(JSON.parse(localStorage.getItem('K_user') ?? '{}')).toMatchObject({ user: { username: 'grace' } })
    // and it is quiet from then on: Grace's own sign-in event again changes nothing
    storageEvent()
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('a MISSED event: Grace signs in here, finds Ada as this tab’s own person although K_user already says Grace: the tab drops Ada’s memory and says so, and does NOT reload (the caller loads the page it goes to)', () => {
    adaWasHere()
    graceSignedInElsewhere()
    expect(writeSignIn(answer('grace'))).toBe(true)
    expect(agentikoConversationStore.getSnapshot().messages).toEqual([])
    expect(agentikoComposerDraftStore.getSnapshot().text).toBe('')
    // A reload here would win over the navigation that follows the sign-in and load the OLD address.
    expect(reload).not.toHaveBeenCalled()
  })

  it('a waking tab of Ada does not DELETE the thread Grace saved: emptying its store asks first', () => {
    adaWasHere()
    graceSignedInElsewhere()
    const graces = { messages: [{ createdAt: 5, id: 'g1', role: 'user', text: 'a question of grace' }], sessionId: 'grace-live', updatedAt: 5 }
    localStorage.setItem(CURRENT_KEY, JSON.stringify(graces))
    storageEvent()
    expect(agentikoConversationStore.getSnapshot().messages).toEqual([])
    expect(JSON.parse(localStorage.getItem(CURRENT_KEY) ?? 'null')).toEqual(graces)
    expect(localStorage.getItem('K_user')).toContain('grace')
  })

  it('from the moment another person is noticed until the page is gone the tab saves nothing: an answer for Ada still arriving is not written as Grace’s', () => {
    adaWasHere()
    expect(writeSignIn(answer('grace'))).toBe(true)
    expect(isLeaving()).toBe(true)
    // The tab now holds Grace as its person, and K_user is hers: without the mark this would be allowed.
    expect(mayWritePersonalData()).toBe(false)
    agentikoConversationStore.setMessages([{ createdAt: 9, id: 'late', role: 'assistant', text: 'the late answer meant for ada' }])
    expect(writeDraft('ada__ns__orders', { name: 'ada-order' }, 5)).toBe(false)
    writeSeenAt(9)
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/late answer|ada-order/)
    // what the sign-in itself wrote is there
    expect(localStorage.getItem('K_user')).toContain('grace')
  })

  it('the mark follows what the latest sign-in found: the same person signing in again is not leaving', () => {
    adaWasHere()
    expect(isLeaving()).toBe(false)
    expect(writeSignIn(answer('grace'))).toBe(true)
    expect(isLeaving()).toBe(true)
    expect(writeSignIn(answer('grace'))).toBe(false)
    expect(isLeaving()).toBe(false)
  })

  it('the same for the storage event of another tab: the tab leaves, and writes nothing before the reload', () => {
    adaWasHere()
    graceSignedInElsewhere()
    storageEvent()
    expect(reload).toHaveBeenCalledTimes(1)
    expect(mayWritePersonalData()).toBe(false)
    agentikoConversationStore.setMessages([{ createdAt: 9, id: 'late', role: 'assistant', text: 'the late answer meant for ada' }])
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/late answer/)
  })

  it('the same person signing in elsewhere keeps the draft and the conversation, with no reload', () => {
    adaWasHere()
    localStorage.setItem('K_user', JSON.stringify(answer('ada', 'Ada renamed')))
    storageEvent()
    expect(writeSignIn(answer('ada'))).toBe(false)
    expect(agentikoComposerDraftStore.getSnapshot().text).toBe('half a question of ada')
    expect(agentikoConversationStore.getSnapshot().messages).toHaveLength(1)
    expect(reload).not.toHaveBeenCalled()
  })

  it('only a sign-out elsewhere (K_user gone) costs nothing, and Ada coming back keeps her draft', () => {
    adaWasHere()
    localStorage.removeItem('K_user')
    window.dispatchEvent(new StorageEvent('storage', { key: 'K_user', newValue: null, storageArea: localStorage }))
    expect(reload).not.toHaveBeenCalled()
    expect(agentikoComposerDraftStore.getSnapshot().text).toBe('half a question of ada')
    expect(writeSignIn(answer('ada'))).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('an event for another key, or from another storage, is ignored', () => {
    adaWasHere()
    window.dispatchEvent(new StorageEvent('storage', { key: 'other', newValue: 'x', storageArea: localStorage }))
    window.dispatchEvent(new StorageEvent('storage', { key: 'K_user', newValue: JSON.stringify(answer('grace')), storageArea: sessionStorage }))
    expect(reload).not.toHaveBeenCalled()
  })

  /** K_user is Grace's and storage holds nothing of Ada's; this tab, opened with Ada, has not been told (no event delivered). */
  const graceSignedInElsewhereNoEvent = () => {
    adaWasHere()
    graceSignedInElsewhere()
  }
  const everything = () => JSON.stringify({ ...localStorage })

  it('NO EVENT YET: every writer of personal data in the old tab writes nothing, so Ada’s data does not land beside Grace’s sign-in', () => {
    graceSignedInElsewhereNoEvent()
    expect(mayWritePersonalData()).toBe(false)
    // the conversation store (sessionHistoryStore), a form draft, the palette's recent pages, the notifications' seen-time
    agentikoConversationStore.setMessages([{ createdAt: 3, id: 'u3', role: 'user', text: 'one more thing ada asked' }])
    expect(writeDraft('ada__ns__orders', { name: 'ada-order' }, 5)).toBe(false)
    rememberRecent({ kind: 'resource', resourceType: 'x', subtitle: 's', target: { link: '/ada-secret' }, title: 'ada page' } as never, 7)
    writeSeenAt(9)
    expect(everything()).not.toMatch(/ada/)
    expect(Object.keys(localStorage)).toEqual(['K_user'])
  })

  it('CONTROL: the same writes land when the tab’s person is still K_user’s', () => {
    adaWasHere()
    expect(mayWritePersonalData()).toBe(true)
    agentikoConversationStore.setMessages([{ createdAt: 3, id: 'u3', role: 'user', text: 'one more thing ada asked' }])
    expect(writeDraft('ada__ns__orders', { name: 'ada-order' }, 5)).toBe(true)
    writeSeenAt(9)
    expect(everything()).toMatch(/one more thing ada asked/)
    expect(localStorage.getItem('K_draft__ada__ns__orders')).not.toBeNull()
  })

  it('a tab opened with nobody, or whose person K_user still names, may write; once K_user is gone or another’s it may not', () => {
    expect(mayWritePersonalData()).toBe(true)
    localStorage.setItem('K_user', JSON.stringify(answer('ada')))
    adoptStoredPerson()
    expect(mayWritePersonalData()).toBe(true)
    localStorage.removeItem('K_user')
    expect(mayWritePersonalData()).toBe(false)
  })

  it('a tab that held NOBODY takes over the person who signs in elsewhere (the event), and then drops her data when somebody else does', () => {
    // tab A on the sign-in page: nobody is stored, so it holds nobody
    expect(mayWritePersonalData()).toBe(true)
    localStorage.setItem('K_user', JSON.stringify(answer('ada')))
    storageEvent()
    // Ada signed in in another tab, and tab A goes on as Ada without a reload: nothing to drop
    expect(reload).not.toHaveBeenCalled()
    agentikoConversationStore.setMessages([{ createdAt: 3, id: 'u3', role: 'user', text: 'a question typed in tab A as ada' }])
    // then Grace signs in in the other tab
    graceSignedInElsewhere()
    storageEvent()
    expect(agentikoConversationStore.getSnapshot().messages).toEqual([])
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('a tab that held nobody and MISSED the event: where it first writes, it takes the stored person, and a later other person is refused', () => {
    expect(mayWritePersonalData()).toBe(true)
    localStorage.setItem('K_user', JSON.stringify(answer('ada')))
    // no event delivered; tab A writes as Ada: allowed
    expect(mayWritePersonalData()).toBe(true)
    expect(writeDraft('ada__ns__orders', { name: 'ada-order' }, 5)).toBe(true)
    // Grace signs in elsewhere, still no event: tab A's writes are refused now
    graceSignedInElsewhere()
    expect(mayWritePersonalData()).toBe(false)
    expect(writeDraft('ada__ns__orders', { name: 'later' }, 6)).toBe(false)
    expect(Object.keys(localStorage)).toEqual(['K_user'])
  })

  it('a tab opened with nobody signed in has nothing to drop: no reload when somebody signs in', () => {
    expect(writeSignIn(answer('grace'))).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })
})

describe('a sign-in with no account name', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    adoptStoredPerson()
  })

  it('the earlier sign-in has no name: the new one is another person, whoever it is', () => {
    localStorage.setItem('K_user', JSON.stringify({ accessToken: 't', groups: [], user: null }))
    expect(isAnotherPerson(answer('ada'))).toBe(true)
    expect(isAnotherPerson({ user: null })).toBe(true)
  })

  it('there is no earlier sign-in at all: the only case that is not another person', () => {
    expect(isAnotherPerson(answer('ada'))).toBe(false)
    expect(isAnotherPerson({ user: null })).toBe(false)
  })

  it('writing the sign-in clears what the nameless sign-in left', () => {
    localStorage.setItem('K_user', JSON.stringify({ accessToken: 't', groups: [], user: {} }))
    localStorage.setItem('K_draft__x', '1')
    expect(writeSignIn(answer('ada'))).toBe(true)
    expect(localStorage.getItem('K_draft__x')).toBeNull()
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
    // The second one only rewrites what is already stored, with fewer fields: the person cannot change there.
    expect(writers.sort()).toEqual(['utils/signInSession.ts', 'utils/storedSignIn.ts'])
  })
})
