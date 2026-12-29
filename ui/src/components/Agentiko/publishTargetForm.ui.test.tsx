// @vitest-environment jsdom
/**
 * The publish-destination form's RENDERED behaviour — the two things a tester's screenshot
 * caught that no headless test could: where the modal stacks, and what it prefills.
 *
 * 1. THE PUBLISH GATE MUST PAINT ABOVE THE PREVIEW DRAWER.
 *
 * Regression guard for the bug a tester photographed: the destination form opened BEHIND
 * the Agentiko preview drawer, clipped to a sliver with "Confirm destination" somewhere
 * unreachable, so a publish started from the preview could not be completed at all.
 *
 * Why it happened, and why an equality test is the right guard: in antd 6 both surfaces
 * default to `token.zIndexPopupBase` (1000). The drawer pins itself there EXPLICITLY, so a
 * modal left at the default merely TIES with it — and a tie is broken by DOM order, which
 * the always-mounted drawer wins. Nothing about that is visible in either file alone, so
 * this test asserts the RELATIONSHIP between the two constants rather than a magic number.
 *
 * 2. THE REMEMBERED DESTINATION IS PER KIND. The same screenshot showed a PAGE publish
 * prefilled with krateo-oas — the KOG registry — because one global memo carried the last
 * confirmed answer across kinds. The artifacts live in different repos by design, so that
 * prefill is a mis-publish that looks plausible. Repeating the OWNER and BASE within a kind
 * stays; the repository is never repeated, because every artifact has its own.
 *
 * 3. A SEEDED REPOSITORY IS NAMED FOR ITS CHART. With a builder template configured, the form
 * refuses any other repository, and says why, before the publish is built.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { PREVIEW_DRAWER_Z_INDEX } from './previewSurface'
import PublishTargetFormHost, { askPublishDestination, requestPublishTarget, resetPublishTargetForTests } from './publishTargetForm'

// antd's responsive observer needs matchMedia, and its Modal needs ResizeObserver; jsdom
// ships neither. Same stub the preview-drawer suite installs.
beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({
      addEventListener: noop,
      addListener: noop,
      dispatchEvent: () => false,
      matches: false,
      media: query,
      onchange: null,
      removeEventListener: noop,
      removeListener: noop,
    }),
    writable: true,
  })
  globalThis.ResizeObserver = class {
    disconnect = noop
    observe = noop
    unobserve = noop
  }
})

afterEach(() => {
  cleanup()
  resetPublishTargetForTests()
})

describe('the publish-destination gate stacks above the preview drawer', () => {
  it('opens above the drawer instead of tying with it', async () => {
    render(<PublishTargetFormHost />)
    // The request is a promise the HOST resolves when the human answers, so it must not be
    // awaited here — awaiting it would hang until the modal that this test is checking for
    // is dismissed. Scheduling it inside act() flushes the state update that opens it.
    let settled = false
    await act(() => {
      void requestPublishTarget({ base: 'main', kind: 'page', owner: 'krateo-platformops', repo: 'krateo-oas' })
        .then(() => { settled = true })
      return Promise.resolve()
    })
    // Guard the guard: if no host had registered, the request would resolve its prefills
    // immediately and the assertions below would be vacuous.
    expect(settled).toBe(false)

    await waitFor(() => expect(screen.getByTestId('publish-target-form')).toBeTruthy())

    const wrap = document.querySelector<HTMLElement>('.ant-modal-wrap')
    expect(wrap).toBeTruthy()
    const declared = wrap?.style.zIndex ?? ''

    // An UNSET z-index is the bug itself, not a zero: antd then falls back to
    // `zIndexPopupBase`, which is the 1000 the drawer already occupies.
    expect(declared, 'the modal must declare a z-index; unset inherits 1000 and ties with the drawer').not.toBe('')
    // STRICTLY above, not merely equal — equal is what put the buttons out of reach.
    expect(Number(declared)).toBeGreaterThan(PREVIEW_DRAWER_Z_INDEX)
  })

  it('does NOT tell the user to go create the repository by hand', async () => {
    // This copy used to read "The repository below must already exist ... it does not create the
    // repository", which is false: builder-publish renders a github Repository with
    // `repository.create: true` / `autoInit: true` and creates it. Verified on the demo cluster — a publish
    // to krateo-blueprints/demo-destination rendered `publish-team-health-repo` with auto_init true.
    // It also contradicted the compose-page form's own field help one panel away ("Created
    // automatically if it does not exist yet"), so a user got opposite instructions for one action.
    render(<PublishTargetFormHost />)
    await act(() => {
      void requestPublishTarget({ base: 'main', kind: 'page', owner: 'krateo-blueprints', repo: 'demo-destination' })
      return Promise.resolve()
    })
    const note = await screen.findByTestId('publish-repo-precondition')
    expect(note.textContent).toMatch(/created if it doesn’t exist/i)
    expect(note.textContent, 'the old, false precondition must not come back').not.toMatch(/must already exist/i)
  })

  it('says each thing once — the precondition no longer repeats the branch / change-request blurb', async () => {
    render(<PublishTargetFormHost />)
    await act(() => {
      void requestPublishTarget({ base: 'main', initiator: 'person', kind: 'page', owner: 'krateo-blueprints', repo: 'demo-pb-04' })
      return Promise.resolve()
    })
    const form = await screen.findByTestId('publish-target-form')
    const text = form.textContent ?? ''
    const count = (pattern: RegExp) => (text.match(pattern) ?? []).length
    expect(count(/created if it doesn’t exist/gi)).toBe(1)
    expect(count(/change request/gi)).toBe(1)
    expect(count(/nothing merges without your review/gi)).toBe(1)
  })
  it('says what happens before asking where: the files, the branch, the change request, and no merge without review', async () => {
    render(<PublishTargetFormHost />)
    await act(() => {
      void requestPublishTarget({ base: 'main', initiator: 'person', kind: 'blueprint', owner: 'acme', repo: 'gcp-virtual-machine', summary: { branch: 'builder/gcp-virtual-machine', fileCount: 9 } })
      return Promise.resolve()
    })
    const summary = await screen.findByTestId('publish-summary')
    const text = summary.textContent ?? ''
    expect(text).toContain('What happens.')
    expect(text).toContain('9 files are pushed to branch builder/gcp-virtual-machine and a change request opens into main.')
    expect(text).toContain('Nothing merges without review.')
    expect(text).toContain('created if it doesn’t exist')
    // It leads the form: before the owner field.
    const form = screen.getByTestId('publish-target-form')
    expect(form.firstElementChild).toBe(summary)
    // …and it replaces the two sentences it would repeat.
    expect(screen.queryByTestId('publish-repo-precondition')).toBeNull()
  })

  it('names the base branch the person types', async () => {
    render(<PublishTargetFormHost />)
    await act(() => {
      void requestPublishTarget({ base: 'main', kind: 'blueprint', owner: 'acme', repo: 'one', summary: { branch: 'builder/one', fileCount: 1 } })
      return Promise.resolve()
    })
    const summary = await screen.findByTestId('publish-summary')
    expect(summary.textContent).toContain('1 file is pushed')
    fireEvent.change(screen.getByLabelText('Base branch (the change-request target)'), { target: { value: 'release' } })
    await waitFor(() => expect(screen.getByTestId('publish-summary').textContent).toContain('opens into release.'))
  })

  it('opens with the focus on the first field, so a person can type at once, and Escape still closes', async () => {
    render(<PublishTargetFormHost />)
    await act(() => {
      void requestPublishTarget({ base: 'main', kind: 'blueprint', owner: 'acme', repo: 'one' })
      return Promise.resolve()
    })
    const owner = await screen.findByLabelText('Repository owner')
    await waitFor(() => expect(document.activeElement).toBe(owner))
  })

  it('keeps the per-kind blurb for a caller with no draft to count', async () => {
    render(<PublishTargetFormHost />)
    await act(() => {
      void requestPublishTarget({ base: 'main', kind: 'blueprint', owner: 'acme', repo: 'one' })
      return Promise.resolve()
    })
    await screen.findByTestId('publish-target-form')
    expect(screen.queryByTestId('publish-summary')).toBeNull()
    expect(screen.getByTestId('publish-repo-precondition')).toBeTruthy()
  })

  // CHANGED IN FE-C9 (was: "does NOT throw the publish away on Escape"). Escape used to be disabled with
  // the mask, as frontend#279's fix. What #279 guarded was a STRAY CLICK on the mask landing on the
  // preview drawer behind it and discarding composed work, so the mask stays inert (second test). Escape
  // is a deliberate key and this dialog comes BEFORE the confirm: it is "Cancel publish" from the
  // keyboard, writes nothing and leaves the draft as it was.
  it('Escape cancels the dialog, like "Cancel publish": the destination resolves null', async () => {
    render(<PublishTargetFormHost />)
    let settled: unknown = 'pending'
    await act(() => {
      void requestPublishTarget({ base: 'main', kind: 'blueprint', owner: 'krateo-blueprints', repo: 'demo' })
        .then((target) => { settled = target })
      return Promise.resolve()
    })
    await waitFor(() => expect(screen.getByTestId('publish-target-form')).toBeTruthy())

    await act(() => {
      fireEvent.keyDown(screen.getByRole('dialog'), { code: 'Escape', key: 'Escape', keyCode: 27 })
      return Promise.resolve()
    })

    await waitFor(() => expect(settled).toBeNull())
  })

  it('a click on the mask still does NOT cancel (frontend#279): it would land on the drawer behind', async () => {
    render(<PublishTargetFormHost />)
    let settled: unknown = 'pending'
    await act(() => {
      void requestPublishTarget({ base: 'main', kind: 'blueprint', owner: 'krateo-blueprints', repo: 'demo' })
        .then((target) => { settled = target })
      return Promise.resolve()
    })
    await waitFor(() => expect(screen.getByTestId('publish-target-form')).toBeTruthy())

    await act(() => {
      fireEvent.click(document.querySelector('.ant-modal-wrap')!)
      return Promise.resolve()
    })

    expect(settled, 'the mask must not resolve the destination').toBe('pending')
    expect(screen.getByTestId('publish-target-form')).toBeTruthy()
  })

  it('Private is a warning that names the owner and that it cannot be changed; Public shows none', async () => {
    render(<PublishTargetFormHost />)
    await act(() => {
      void requestPublishTarget({ base: 'main', kind: 'blueprint', owner: 'acme-platform', repo: 'demo' })
      return Promise.resolve()
    })
    await screen.findByTestId('publish-target-form')
    expect(screen.queryByTestId('publish-private-warning')).toBeNull()
    fireEvent.click(screen.getByLabelText('Private — internal only'))
    const warning = await screen.findByTestId('publish-private-warning')
    expect(warning.textContent).toContain('nobody outside acme-platform can install')
    expect(warning.textContent).toContain('cannot be changed afterwards')
    fireEvent.click(screen.getByLabelText('Public — anyone can install it'))
    await waitFor(() => expect(screen.queryByTestId('publish-private-warning')).toBeNull())
  })

  it('a blueprint states the level it will have: Community, onboarding to Approved here', async () => {
    render(<PublishTargetFormHost />)
    await act(() => {
      void requestPublishTarget({ base: 'main', kind: 'blueprint', owner: 'acme', repo: 'demo' })
      return Promise.resolve()
    })
    const result = await screen.findByTestId('publish-result')
    const text = result.textContent ?? ''
    expect(text).toContain('What you get after the merge')
    expect(text.indexOf('Community')).toBeLessThan(text.indexOf('Approved here'))
    // No claim about a level the product does not implement.
    expect(text).not.toMatch(/certified/i)
  })

  it('a page or controller publish makes no claim about blueprint levels', async () => {
    render(<PublishTargetFormHost />)
    await act(() => {
      void requestPublishTarget({ base: 'main', kind: 'page', owner: 'acme', repo: 'demo' })
      return Promise.resolve()
    })
    await screen.findByTestId('publish-target-form')
    expect(screen.queryByTestId('publish-result')).toBeNull()
  })
})

describe('the remembered destination is per kind', () => {
  it('does not carry a KOG registry answer over to a page publish', async () => {
    render(<PublishTargetFormHost />)

    // 1. Confirm a KOG mapping into the registry repo — the answer worth remembering.
    let kog: Promise<unknown> = Promise.resolve()
    await act(async () => {
      kog = requestPublishTarget({ base: 'main', kind: 'controller', owner: 'krateo-platformops', repo: 'krateo-oas' })
      await Promise.resolve()
    })
    await waitFor(() => expect(screen.getByTestId('publish-target-form')).toBeTruthy())
    expect(screen.getByLabelText<HTMLInputElement>('Repository').value).toBe('krateo-oas')

    await act(async () => {
      fireEvent.click(screen.getByText('Confirm destination'))
      await kog
    })

    // 2. A PAGE publish must arrive at its OWN default, not the registry just confirmed.
    await act(async () => {
      void requestPublishTarget({ base: 'main', kind: 'page', owner: 'krateo-platformops', repo: 'krateo-portal-chart' })
      await Promise.resolve()
    })
    await waitFor(() => expect(screen.getByTestId('publish-target-form')).toBeTruthy())
    expect(screen.getByLabelText<HTMLInputElement>('Repository').value).toBe('krateo-portal-chart')
  })

  it('repeats the last OWNER and BASE within the same kind — never the repository', async () => {
    // The repository used to be remembered with them, so a second publish defaulted to the FIRST
    // artifact's repository: fifteen page sets landed in one repo that way. Every artifact has its
    // own repository now, so the prefill is always the request's; owner and base are worth repeating.
    render(<PublishTargetFormHost />)

    let first: Promise<unknown> = Promise.resolve()
    await act(async () => {
      first = requestPublishTarget({ base: 'main', kind: 'blueprint', owner: 'krateo-blueprints', repo: 'orders-api' })
      await Promise.resolve()
    })
    await waitFor(() => expect(screen.getByTestId('publish-target-form')).toBeTruthy())

    // The human corrects the owner and base, then confirms.
    fireEvent.change(screen.getByLabelText('Repository owner'), { target: { value: 'acme' } })
    fireEvent.change(screen.getByLabelText('Base branch (the change-request target)'), { target: { value: 'develop' } })
    await act(async () => {
      fireEvent.click(screen.getByText('Confirm destination'))
      await first
    })

    // Another blueprint: the corrections carry over, the repository is the new chart's.
    await act(async () => {
      void requestPublishTarget({ base: 'main', kind: 'blueprint', owner: 'krateo-blueprints', repo: 'billing-api' })
      await Promise.resolve()
    })
    await waitFor(() => expect(screen.getByTestId('publish-target-form')).toBeTruthy())
    expect(screen.getByLabelText<HTMLInputElement>('Repository owner').value).toBe('acme')
    expect(screen.getByLabelText<HTMLInputElement>('Base branch (the change-request target)').value).toBe('develop')
    expect(screen.getByLabelText<HTMLInputElement>('Repository').value).toBe('billing-api')
  })
})

describe('a seeded destination is named for its chart', () => {
  it('refuses another repository, with the reason, and confirms the chart\'s own', async () => {
    render(<PublishTargetFormHost />)
    let settled: unknown = 'pending'
    await act(async () => {
      void requestPublishTarget({ base: 'main', kind: 'blueprint', owner: 'krateo-blueprints', repo: 'orders-api', requiredRepo: 'orders-api' })
        .then((target) => { settled = target })
      await Promise.resolve()
    })
    await waitFor(() => expect(screen.getByTestId('publish-target-form')).toBeTruthy())
    // Said before anyone edits anything: the field is not free text here, and the person should
    // not have to be refused to learn that.
    expect(screen.getByText(/Named for this blueprint/)).toBeTruthy()

    fireEvent.change(screen.getByLabelText('Repository'), { target: { value: 'blueprints' } })
    await act(async () => {
      fireEvent.click(screen.getByText('Confirm destination'))
      await Promise.resolve()
    })
    expect(await screen.findByText(/the repository must be "orders-api", not "blueprints"/)).toBeTruthy()
    expect(settled, 'a refused repository must not resolve the destination').toBe('pending')

    fireEvent.change(screen.getByLabelText('Repository'), { target: { value: 'orders-api' } })
    await act(async () => {
      fireEvent.click(screen.getByText('Confirm destination'))
      await Promise.resolve()
    })
    await waitFor(() => expect(settled).toEqual({ base: 'main', owner: 'krateo-blueprints', repo: 'orders-api', visibility: 'public' }))
  })

  it('a SEEDED publish asks with the slug as the one repository it takes; an unseeded one does not', async () => {
    // The path the builder and the agent take: publishDraft says whether the new repo is seeded,
    // and only then is the repository fixed. Driven through askPublishDestination, not a hand-built
    // request, because that translation is what decides whether the form refuses anything at all.
    render(<PublishTargetFormHost />)
    await act(async () => {
      void askPublishDestination({ repo: 'blueprints' }, 'blueprint', 'fallback', 'krateo-blueprints', { seeded: true, slug: 'orders-api' })
      await Promise.resolve()
    })
    await waitFor(() => expect(screen.getByTestId('publish-target-form')).toBeTruthy())
    expect(screen.getByLabelText<HTMLInputElement>('Repository').value).toBe('orders-api')
    expect(screen.getByText(/Named for this blueprint/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Repository'), { target: { value: 'blueprints' } })
    await act(async () => {
      fireEvent.click(screen.getByText('Confirm destination'))
      await Promise.resolve()
    })
    expect(await screen.findByText(/the repository must be "orders-api", not "blueprints"/)).toBeTruthy()
    await act(async () => {
      fireEvent.click(screen.getByText('Cancel publish'))
      await Promise.resolve()
    })

    await act(async () => {
      void askPublishDestination({}, 'blueprint', 'fallback', 'krateo-blueprints', { seeded: false, slug: 'orders-api' })
      await Promise.resolve()
    })
    await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>('Repository').value).toBe('orders-api'))
    expect(screen.queryByText(/Named for this blueprint/)).toBeNull()
  })

  it('takes any repository when nothing is required — an unseeded publish', async () => {
    render(<PublishTargetFormHost />)
    let settled: unknown = 'pending'
    await act(async () => {
      void requestPublishTarget({ base: 'main', kind: 'page', owner: 'acme', repo: 'fleet-health' })
        .then((target) => { settled = target })
      await Promise.resolve()
    })
    await waitFor(() => expect(screen.getByTestId('publish-target-form')).toBeTruthy())
    expect(screen.queryByText(/Named for this page/)).toBeNull()
    fireEvent.change(screen.getByLabelText('Repository'), { target: { value: 'team-pages' } })
    await act(async () => {
      fireEvent.click(screen.getByText('Confirm destination'))
      await Promise.resolve()
    })
    await waitFor(() => expect(settled).toEqual({ base: 'main', owner: 'acme', repo: 'team-pages', visibility: 'public' }))
  })
})

describe('the publish-destination form names who does what', () => {
  it('a page a PERSON publishes does not say Agentiko pushes it', async () => {
    // pbx/publish1.png: a page built by hand, Publish clicked, and the form said
    // "Agentiko pushes to a branch…". Agentiko was not involved, and it never pushes anyway.
    render(<PublishTargetFormHost />)
    await act(() => {
      void askPublishDestination({}, 'page', 'portal', 'krateo-blueprints', { seeded: true, slug: 'demo-pb-04' }, 'person')
      return Promise.resolve()
    })
    const form = await screen.findByTestId('publish-target-form')
    expect(form.textContent).not.toMatch(/Agentiko/)
    expect(form.textContent).toMatch(/Krateo pushes the page to a branch/)
    expect(screen.queryByTestId('publish-initiator')).toBeNull()
  })

  it('a publish AGENTIKO asked for says so, and that nothing is written until the person confirms', async () => {
    render(<PublishTargetFormHost />)
    await act(() => {
      void askPublishDestination({}, 'page', 'portal', 'krateo-blueprints', { seeded: true, slug: 'demo-pb-04' }, 'autopilot')
      return Promise.resolve()
    })
    const line = await screen.findByTestId('publish-initiator')
    expect(line.textContent).toBe('Agentiko asked to publish this page. Nothing is written until you confirm the destination.')
    // Krateo does the push either way.
    expect(screen.getByTestId('publish-target-form').textContent).toMatch(/Krateo pushes the page to a branch/)
  })
})

describe('repository visibility is the publisher’s choice, per publish', () => {
  /** Answer the open form: optionally click a visibility button, then confirm. */
  const confirm = (pick?: 'Public' | 'Private') => {
    if (pick) {
      fireEvent.click(screen.getByText(new RegExp(`^${pick}`)))
    }
    fireEvent.click(screen.getByText('Confirm destination'))
  }

  const openForm = async () => {
    render(<PublishTargetFormHost />)
    let answer: Awaited<ReturnType<typeof askPublishDestination>> | undefined
    await act(() => {
      void askPublishDestination({}, 'blueprint', 'my-chart', 'krateo-blueprints')
        .then((target) => { answer = target })
      return Promise.resolve()
    })
    await waitFor(() => expect(screen.getByTestId('publish-target-form')).toBeTruthy())
    return () => answer
  }

  it('DEFAULTS TO PUBLIC — the option that does not fail silently', async () => {
    // Not a general preference for public. A GHCR package inherits its repository's visibility and
    // no API can change it afterwards, so a private destination publishes a chart that installs for
    // nobody outside the org: the publish reports success and the artifact 401s at install. The
    // failing default has to be the one the person opts into, not the one they get by not looking.
    const get = await openForm()
    await act(() => {
      confirm()
      return Promise.resolve()
    })
    await waitFor(() => expect(get()?.visibility).toBe('public'))
  })

  it('carries PRIVATE when the publisher picks it', async () => {
    const get = await openForm()
    await act(() => {
      confirm('Private')
      return Promise.resolve()
    })
    await waitFor(() => expect(get()?.visibility).toBe('private'))
  })

  it('offers the choice at every publish, next to the destination it applies to', async () => {
    await openForm()
    expect(screen.getByText(/^Public/)).toBeTruthy()
    expect(screen.getByText(/^Private/)).toBeTruthy()
    // The caveat that cannot be inferred from the control: it only applies to a repo created now.
    expect(screen.getByText(/Only applies if the repository is created now/)).toBeTruthy()
  })

  it('resolves to NO visibility when nothing is mounted — the install default wins headlessly', async () => {
    // A non-UI caller must not silently acquire a visibility decision. Absent is how the claim says
    // "use the install default", which the chart distinguishes from an explicit public.
    resetPublishTargetForTests()
    const target = await requestPublishTarget({ base: 'main', kind: 'page', owner: 'o', repo: 'r' })
    expect(target).toEqual({ base: 'main', owner: 'o', repo: 'r', visibility: undefined })
  })
})

describe('unreadable chart files hold the confirm until "Publish anyway" is ticked', () => {
  const ask = async (unreadable?: { file: string; line?: number }[]) => {
    await act(() => {
      void requestPublishTarget({ base: 'main', kind: 'blueprint', owner: 'acme', repo: 'orders', unreadable })
      return Promise.resolve()
    })
  }
  const confirm = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Confirm destination' })
  const tick = () => screen.getByRole<HTMLInputElement>('checkbox', { name: 'Publish anyway' })

  it('names file and line, waits for the tick, waits again when it is removed, and forgets it', async () => {
    render(<PublishTargetFormHost />)
    await ask([{ file: 'values.yaml', line: 14 }])

    expect(screen.getByTestId('publish-unreadable').textContent).toContain('values.yaml (line 14)')
    expect(confirm().disabled).toBe(true)
    fireEvent.click(tick())
    expect(confirm().disabled).toBe(false)
    fireEvent.click(tick())
    expect(confirm().disabled).toBe(true)

    fireEvent.click(tick())
    fireEvent.click(screen.getByRole('button', { name: 'Cancel publish' }))
    await ask([{ file: 'values.yaml', line: 14 }])

    expect(tick().checked).toBe(false)
    expect(confirm().disabled).toBe(true)

    // Repaired while the window was closed: the next one is as ever.
    fireEvent.click(screen.getByRole('button', { name: 'Cancel publish' }))
    await ask()

    expect(screen.queryByTestId('publish-unreadable')).toBeNull()
    expect(confirm().disabled).toBe(false)
  })
})
