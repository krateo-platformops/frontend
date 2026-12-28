import { Button, Form, Input, Select as AntdSelect, type RefSelectProps } from 'antd'
import { createRef, type KeyboardEvent, type ReactNode, type RefObject, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'

import { TabDisabledNote, useDisabledOnTabs } from '../../components/TabDisabledNote'
import { useRegisterPageDefault } from '../../context/PageDefaultsContext'
import { useAddressParams } from '../../hooks/useAddressParams'
import { t } from '../../i18n'
import type { WidgetProps } from '../../types/Widget'
import { joinList, splitList } from '../../utils/queryList'
import { useRegisterFieldLabel } from '../Form/useRegisterFieldLabel'

import styles from './Select.module.css'
import type { Select as WidgetType } from './Select.type'
import { fieldWidthOf } from './selectFieldWidth'

export type SelectWidgetData = WidgetType['spec']['widgetData']

/**
 * The multi-mode switcher's "all" choice as a VALUE (C1, X4 audit). An empty scope means every
 * project, and the trigger used to say so through antd's placeholder, so "All projects" was drawn
 * in placeholder grey and exposed as a hint rather than as the control's value. While nothing is
 * staged the Select now holds this one entry instead, which renders through `tagRender` like any
 * selection. It never leaves the component: staging strips it, so the URL still carries no
 * `?<queryParam>=` for "all". `*` cannot collide with an option, because a namespace is a DNS label.
 */
const ALL_SCOPE = '*'

type SelectOption = SelectWidgetData['options'][number]
interface OptionGroup { label: ReactNode; options: SelectOption[]; title: string }

const hasCount = (option: SelectOption): option is SelectOption & { count: number } => typeof option.count === 'number'

/** A count and a hint are part of what a screen reader announces, not only drawn beside the label. */
const spoken = (option: SelectOption): SelectOption => {
  const beside = [option.hint, hasCount(option) ? String(option.count) : ''].filter(Boolean)
  return beside.length ? { ...option, 'aria-label': [option.label ?? option.value, ...beside].join(', ') } as SelectOption : option
}

/**
 * The options as antd receives them. Without counts, hints or groups this is the CR's own array, untouched, so a
 * Select that sets none renders what it always did (Select.unchanged.test.tsx). A count or a hint becomes an
 * `aria-label`: rc-select copies an option's aria-* attributes onto its `role=option` element, AFTER its own
 * label-only name. They stay on the option: optionRender reads them back from `data`, and rc-select passes only
 * aria-*, data-* and role attributes of an option to the DOM. Groups are antd's own (nested options).
 */
const toAntdOptions = (options: SelectOption[] | undefined): SelectOption[] | undefined => {
  if (!options?.some((option) => hasCount(option) || option.hint || option.group || option.standalone)) { return options }
  // A `standalone` option is drawn by the panel itself, pinned below the list: here it is only kept, out of sight, so antd still
  // names the value (the closed control, the tags) from the option.
  const pinned = options.filter((option) => option.standalone).map((option) => ({ ...spoken(option), className: styles.hiddenOption }) as SelectOption)
  const listed = options.filter((option) => !option.standalone)
  const groups = [...new Set(listed.map(({ group }) => group ?? ''))]
  if (groups.length === 1 && groups[0] === '') { return [...listed.map(spoken), ...pinned] }
  const entries = groups.flatMap((group): (OptionGroup | SelectOption)[] => {
    const members = listed.filter((option) => (option.group ?? '') === group).map(spoken)
    // A heading may carry a note, drawn under it in the normal font: the first option of the group that sets one supplies it.
    const note = members.find((option) => option.groupNote)?.groupNote
    return group ? [{ label: note ? <span className={styles.groupHead}><span>{group}</span><span className={styles.groupNote}>{note}</span></span> : group, options: members, title: group }] : members
  })
  entries.push(...pinned)
  // antd takes a group as an entry of the same list; its types infer the list's from optionRender's leaf.
  return entries as SelectOption[]
}

/** A facet count beside its option's label (single mode and the Form control; the multi panel draws its own row). */
const renderCountedOption = (option: { data: SelectOption; label?: ReactNode; value?: number | string }) => {
  const { count } = option.data
  if (typeof count !== 'number') { return option.label ?? String(option.value) }
  return (
    <span className={styles.countOption}>
      <span className={styles.countOptionLabel}>{option.label ?? String(option.value)}</span>
      <span className={styles.optionCount}>{count}</span>
    </span>
  )
}

/**
 * Faithful wrapper of antd `Select`. Two modes:
 *  • default — a `Form.Item` control bound by `name`, for use inside a `Form`.
 *  • `queryParam` set — a STANDALONE, URL-query-bound filter Select (no Form context),
 *    reading/writing `?<queryParam>=` in the URL — the same URL→extras channel RangePicker and
 *    the range chips use, so a data source can scope server-side (compositions-list reads
 *    `.projects`). In `mode: multiple` it renders the multitenancy mockup's CHECKBOX SWITCHER
 *    panel: header (`label`) → "All projects" master row (`placeholder`) → checkbox option rows
 *    → Clear / Apply → `?<queryParam>=` footer.
 */
const SelectControl = ({ uid, widgetData }: WidgetProps<SelectWidgetData>) => {
  const { allCount, allowClear, defaultValue, disabled, label, mode, name, options = [], panelFooter, panelHeading, placeholder, prefix, queryParam, required, searchFrom, searchPlaceholder, size, summary, summaryWith } = widgetData
  useRegisterFieldLabel(widgetData.name, widgetData.label)
  const counted = options?.some(hasCount) ?? false
  // Only a Select whose options carry counts gets an optionRender; the rest keep antd's own.
  const countedOptionRender = counted ? renderCountedOption : undefined
  const [searchParams] = useSearchParams()
  const writeParams = useAddressParams()
  // The multi-mode switcher popup owns its own open-state. Previously the panel relied on a bare
  // click on "Apply"/"Clear" NATIVELY blurring the Select to close the popup — but rc-select's
  // BaseSelect (antd 6 / rc-select 1.10.1) calls `triggerOpen(true)` on ANY mousedown INSIDE the
  // popup (BaseSelect onRootMouseDown), so an in-popup click can never blur-close it. Result: the
  // Apply button did nothing (bug: "clicco su Apply, non succede nulla"). Controlling `open` here
  // lets Apply/Clear close (or keep) the popup deterministically instead of hoping for a blur.
  const [open, setOpen] = useState(false)

  // The open switcher panel's keyboard stops, in the order they read on screen: the "All projects"
  // row, the option list, Clear, Apply. The list is antd's combobox input (`selectRef.focus()` lands
  // there), which lives in the trigger while the rest sit in the popup portal, so the browser's own
  // Tab order cannot join them: rc-select's list takes Tab as "select the active option" and
  // prevents it, and the portal is mounted at the end of <body>. Tab / Shift+Tab therefore step
  // through this ring, wrapping at either end while the panel is open; Escape leaves it.
  const selectRef = useRef<RefSelectProps>(null)
  const masterRef = useRef<HTMLButtonElement>(null)
  const clearRef = useRef<HTMLButtonElement>(null)
  const applyRef = useRef<HTMLButtonElement>(null)
  const pinnedRefs = useRef<RefObject<HTMLButtonElement | null>[]>([])

  // STAGED multi-select: toggles do NOT apply. `staged` is a working copy the user edits while the
  // popup is open; Apply commits it to `?<queryParam>=`, closing without Apply discards it. While the
  // popup is CLOSED, `staged` tracks the applied URL scope (the effect re-syncs it), so the trigger
  // shows the applied projects. This is the fix for "picking a project applied+closed immediately
  // instead of letting me select several, then Apply".
  const [staged, setStaged] = useState<string[]>([])
  // The search field of a long list's panel (from `searchFrom` options on). Matching rows stay; a picked row the search
  // hides stays too, out of sight, so the closed control keeps naming it.
  const [query, setQuery] = useState('')
  const plainPanel = options.some((option) => option.standalone || option.groupNote)
  const listedCount = options.filter((option) => !option.standalone).length
  const searchable = searchFrom !== undefined && listedCount >= searchFrom
  const needle = query.trim().toLowerCase()
  const matchesQuery = (option: SelectOption) => [option.label ?? option.value, option.hint].some((text) => text?.toLowerCase().includes(needle))
  const shownOptions = searchable && needle
    ? options.filter((option) => matchesQuery(option) || staged.includes(option.value)).map((option) => (matchesQuery(option) ? option : { ...option, className: styles.hiddenOption } as SelectOption))
    : options
  const antdOptions = toAntdOptions(shownOptions)
  const urlRaw = queryParam ? (searchParams.get(queryParam) ?? '') : ''
  // A URL-bound SINGLE Select with a `defaultValue` stands for it while the address lacks its param: it
  // shows it, and registers it as a default extra of the page, so every widget reads `<queryParam>=<default>`
  // as if the address carried it (context/PageDefaultsContext). Nothing is written to the address.
  const standsForDefault = !!queryParam && mode !== 'multiple' && mode !== 'tags' && defaultValue !== undefined && defaultValue !== '' && !searchParams.has(queryParam)
  // A URL-bound single Select always names its parameter: with no default to stand for (the address carries it, or the
  // answer has none) that takes back what it registered before (context/PageDefaultsContext).
  useRegisterPageDefault(queryParam && mode !== 'multiple' && mode !== 'tags' ? queryParam : undefined, standsForDefault ? defaultValue : undefined)
  useEffect(() => {
    if (!open) {
      setStaged(splitList(urlRaw))
      setQuery('')
    }
  }, [urlRaw, open])

  if (queryParam) {
    // `mode: multiple` (or `tags`) makes the URL-bound Select a MULTI-select: the value is a
    // comma-joined list in `?<queryParam>=` (a data source reads it as an array). Single mode
    // keeps the scalar param.
    const isMulti = mode === 'multiple' || mode === 'tags'
    const raw = searchParams.get(queryParam) ?? ''
    const optionValues = (options ?? []).map((option) => option.value).filter((entry): entry is string => typeof entry === 'string')
    // Multi model mirrors the mockup's checkbox switcher: an EMPTY selection means "All projects" —
    // the master row is lit and individual boxes reflect the STAGED (working) selection, applied to
    // the URL only on Apply. (Single mode keeps the scalar value, applied immediately.)
    const isAll = staged.length === 0
    const allLabel = placeholder ?? 'All'
    const multiValue = isAll ? [ALL_SCOPE] : staged
    // Single mode: the address's value; else the default the Select stands for. `*` is the explicit "all" a
    // cleared Select writes when it has a default (below): it matches no option, so it draws the placeholder.
    const singleValue = searchParams.has(queryParam) ? raw : (defaultValue ?? '')
    const showsSingle = standsForDefault || searchParams.has(queryParam)
    const single = showsSingle && singleValue !== ALL_SCOPE && singleValue !== '' ? singleValue : undefined
    const value = isMulti ? multiValue : single
    const commit = (selected: string[]) => {
      writeParams((prev) => {
        const params = new URLSearchParams(prev)
        // Empty OR every-option-selected both collapse to "all" → clear the param (master lit).
        const all = selected.length === 0 || (optionValues.length > 0 && selected.length >= optionValues.length)
        const joined = all ? '' : joinList(selected)
        if (joined) {
          params.set(queryParam, joined)
        } else {
          params.delete(queryParam)
        }
        return params
      }, { replace: false })
    }
    const onChange = (next?: string | string[]) => {
      if (Array.isArray(next)) {
        commit(next)
      } else if (next) {
        commit([next])
      } else if (defaultValue !== undefined && defaultValue !== '' && !isMulti) {
        // Cleared, and the Select has a default: "all" must be said, or the page would stand for the default
        // again. The explicit `*` is what a data source reads as "no filter" (a clear without a default
        // still deletes the param, as it always did).
        writeParams((prev) => {
          const params = new URLSearchParams(prev)
          params.set(queryParam, ALL_SCOPE)
          return params
        }, { replace: false })
      } else {
        commit([])
      }
    }
    // Multi-select: toggling a checkbox only STAGES it; nothing is applied until Apply commits the
    // staged set. (Single mode keeps `onChange` above, which applies immediately.)
    // Picking a project while "all" is the value hands back [ALL_SCOPE, project]; removing the "all"
    // entry hands back []. Both resolve by dropping ALL_SCOPE: the staged set holds projects only.
    const onStage = (next?: string | string[]) => {
      setStaged(([] as string[]).concat(next ?? []).filter((entry) => entry !== ALL_SCOPE))
    }
    // Apply: commit the staged selection to the URL, close the popup and give focus back to the
    // picker (from the keyboard, focus was on Apply, which closing the popup would leave on <body>).
    // That holds while the picker stays mounted. In the portal shell today a changed scope re-keys
    // the root `app-shell` widget (Shell.tsx, INIT in `page` scope), which remounts the header with
    // this picker in it, and the new picker does not hold the focus.
    const apply = () => {
      commit(staged)
      setOpen(false)
      selectRef.current?.focus()
    }

    const pinnedOptions = options.filter((option) => option.standalone)
    // The pinned rows are buttons in the panel's Tab ring, between the list and Clear.
    while (pinnedRefs.current.length < pinnedOptions.length) { pinnedRefs.current.push(createRef<HTMLButtonElement>()) }
    const pinnedStops = pinnedRefs.current.slice(0, pinnedOptions.length)
    const panelStops: RefObject<{ focus: () => void } | null>[] = [masterRef, selectRef, ...pinnedStops, clearRef, applyRef]

    // Tab / Shift+Tab from panel stop `index` moves to the next / previous stop of the ring.
    const tabFrom = (index: number, event: KeyboardEvent) => {
      event.preventDefault()
      const step = event.shiftKey ? -1 : 1
      panelStops[(index + step + panelStops.length) % panelStops.length].current?.focus()
    }

    // The option list (the combobox input), while the panel is open. Tab is caught here, on the
    // input, before it bubbles to rc-select's root handler, whose list would take it as "toggle the
    // active option". Closed, Tab is left alone and moves on through the page.
    const onListKeyDown = (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (open && event.key === 'Tab') {
        event.stopPropagation()
        tabFrom(panelStops.indexOf(selectRef), event)
      }
    }

    // A panel button: Tab walks the ring; Escape discards the staged selection (closing resyncs
    // `staged` from the URL) and returns focus to the picker, as Escape does from the list.
    const onPanelButtonKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === 'Tab') {
        tabFrom(panelStops.findIndex((stop) => stop.current === event.currentTarget), event)
      } else if (event.key === 'Escape') {
        event.stopPropagation()
        setOpen(false)
        selectRef.current?.focus()
      }
    }

    if (!isMulti) {
      return (
        <AntdSelect
          allowClear={allowClear}
          // The combobox's accessible name, as the multiple one has: a single Select standing alone has no Form.Item to give it one.
          aria-label={label ?? placeholder ?? name}
          disabled={disabled}
          key={uid}
          onChange={onChange}
          optionRender={countedOptionRender}
          options={antdOptions}
          placeholder={placeholder}
          // Let the dropdown grow to fit the longest option (e.g. a long composition Kind) rather
          // than truncate to the compact trigger width.
          popupMatchSelectWidth={false}
          prefix={prefix}
          size={size}
          value={value}
        />
      )
    }

    // Popup sized to the LONGEST option label so no namespace name truncates while the header
    // trigger itself stays compact. The option labels render in a MONO font (fixed advance ≈
    // 7.4px/char at 12px), so char-count × width + the checkbox/padding overhead is exact enough.
    const longestLabelChars = Math.max(
      (placeholder ?? '').length,
      0,
      // A count adds its digits and the gap before it (none without counts, so the width is unchanged).
      ...(options ?? []).map((option) => String(option.label ?? option.value ?? '').length + (hasCount(option) ? String(option.count).length + 2 : 0) + (option.hint ? option.hint.length + 2 : 0)),
    )
    // The words a chosen value is drawn with: its option's label, else the value itself.
    const chosenLabel = (chosen: string) => String((options ?? []).find((option) => option.value === chosen)?.label ?? chosen)
    // The field's own width: 170px or wider so that what it says (its placeholder, or what is chosen) is written in full.
    const fieldWidth = fieldWidthOf({ idleText: allLabel, labels: staged.map((entry) => chosenLabel(entry)), prefix: typeof prefix === 'string' ? prefix : undefined, summary: Boolean(summary) })
    const popupWidth = Math.min(460, Math.max(220, Math.ceil(longestLabelChars * 7.4) + 90))

    // each option → a checkbox row (left amber-fill box + mono name); antd's default right tick
    // is suppressed by `.checkPopup`. `optionRender` reads the live `staged` for on/off.
    const renderCheckOption = (option: { data: SelectOption; label?: ReactNode; value?: number | string }) => {
      const checked = staged.includes(String(option.value))
      const { count, hint } = option.data
      return (
        <span className={styles.checkOption}>
          <span className={`${styles.checkBox} ${checked ? styles.checkBoxOn : ''}`}>{checked ? '✓' : ''}</span>
          {/* P19: project names are arbitrary-length and this label truncates. `label` is a
              ReactNode, so it is only usable as a title attribute when it is actually a string —
              String()-ing a node yields "[object Object]", which is worse than no tooltip. */}
          <span className={hint ? `${styles.checkOptionLabel} ${styles.named}` : styles.checkOptionLabel} title={typeof option.label === 'string' ? option.label : String(option.value)}>{option.label ?? String(option.value)}</span>
          {(hint || typeof count === 'number') && <span className={styles.optionCount}>{hint}{typeof count === 'number' ? <span className={styles.hintCount}>{count}</span> : null}</span>}
        </span>
      )
    }

    // The master row's figure. The author's `allCount` when it is set (several rows can stand for one item); else, with counts,
    // how many items "all" covers, their sum; without, how many values there are to pick from.
    const masterCount = allCount ?? (counted
      ? (options ?? []).reduce((sum, option) => sum + (hasCount(option) ? option.count : 0), 0)
      : optionValues.length)

    // The footnote is the author's `panelFooter` (already resolved from `panelFooterKey`); the
    // widget writes none of its own.
    const footnote: ReactNode = panelFooter || null

    // the §02 switcher panel, rendered around antd's option `menu`. Its buttons act on click, so
    // Enter / Space work as for any button; their mousedown is prevented only so that a pointer
    // press keeps focus on the list rather than moving it into the panel.
    const keepListFocus = (event: { preventDefault: () => void }) => { event.preventDefault() }
    // The closed control's one line: the picked value's own label, or how many.
    const standaloneValues = new Set(pinnedOptions.map((option) => option.value))
    const nameOf = (entry: { label?: ReactNode; value?: number | string | null }): string => (typeof entry.label === 'string' ? entry.label : String(entry.value ?? ''))
    const countText = (count: number): string => (summary ?? '').replaceAll('{count}', String(count))
    const summaryText = (picked: { label?: ReactNode; value?: number | string | null }[]): ReactNode => {
      const named = picked.filter((entry) => standaloneValues.has(String(entry.value)))
      const rest = picked.filter((entry) => !standaloneValues.has(String(entry.value)))
      if (!named.length || !summaryWith) { return picked.length === 1 ? (picked[0].label ?? String(picked[0].value)) : countText(picked.length) }
      const restText = rest.length === 1 ? nameOf(rest[0]) : countText(rest.length)
      const namedText = named.map(nameOf).join(', ')
      return rest.length ? summaryWith.replaceAll('{standalone}', namedText).replaceAll('{rest}', restText) : namedText
    }
    const togglePinned = (value: string) => { setStaged((current) => (current.includes(value) ? current.filter((entry) => entry !== value) : [...current, value])) }
    const renderPanel = (menu: ReactNode) => (
      <div>
        {panelHeading !== false && <div className={styles.panelHead}>{label ?? placeholder ?? name}</div>}
        <button
          className={`${styles.masterRow} ${isAll ? styles.masterOn : ''}`}
          onClick={() => setStaged([])}
          onKeyDown={onPanelButtonKeyDown}
          onMouseDown={keepListFocus}
          ref={masterRef}
          type='button'
        >
          <span className={`${styles.checkBox} ${isAll ? styles.checkBoxOn : ''}`}>{isAll ? '✓' : ''}</span>
          <span className={styles.checkOptionLabel} title={allLabel}>{allLabel}</span>
          {/* With a `standalone` option "all" is more than the listed options, so no figure is drawn. */}
          {pinnedOptions.length === 0 && <span className={styles.optionCount}>{masterCount}</span>}
        </button>
        <div className={styles.panelHr} />
        {searchable && (
          <div className={styles.panelSearch}>
            <Input
              allowClear
              onChange={(event) => setQuery(event.target.value)}
              // The list under it is rc-select's: keys typed here must not reach its handler.
              onKeyDown={(event) => event.stopPropagation()}
              placeholder={(searchPlaceholder ?? '').replaceAll('{count}', String(listedCount))}
              size='small'
              value={query}
            />
          </div>
        )}
        {menu}
        {pinnedOptions.length > 0 && (
          <div className={styles.pinned}>
            {pinnedOptions.map((option, index) => {
              const on = staged.includes(String(option.value))

              return (
                <button
                  aria-pressed={on}
                  className={`${styles.masterRow} ${styles.pinnedRow} ${on ? styles.masterOn : ''}`}
                  key={option.value}
                  onClick={() => togglePinned(String(option.value))}
                  onKeyDown={onPanelButtonKeyDown}
                  onMouseDown={keepListFocus}
                  ref={pinnedStops[index]}
                  type='button'
                >
                  <span className={`${styles.checkBox} ${on ? styles.checkBoxOn : ''}`}>{on ? '✓' : ''}</span>
                  <span className={styles.checkOptionLabel} title={nameOf(option)}>{option.label ?? option.value}</span>
                  {option.hint && <span className={styles.optionCount}>{option.hint}</span>}
                </button>
              )
            })}
          </div>
        )}
        <div className={styles.panelApply}>
          {/* Clear stages "all" (setStaged([])) but keeps the popup OPEN so the user can keep
              picking. Apply is "done": it COMMITS the staged selection to the URL and closes the
              popup via the controlled `open` state. It must NOT rely on a native blur to close — in
              antd 6 an in-popup mousedown re-opens the popup (see the `open` state above), which is
              why the old blur-only Apply silently did nothing. */}
          <Button onClick={() => setStaged([])} onKeyDown={onPanelButtonKeyDown} onMouseDown={keepListFocus} ref={clearRef} size='small'>{t('app.widgets.form.clear')}</Button>
          <Button
            onClick={apply}
            onKeyDown={onPanelButtonKeyDown}
            onMouseDown={keepListFocus}
            ref={applyRef}
            size='small'
            type='primary'
          >
            {isAll ? t('app.widgets.filters.apply') : t('app.widgets.select.apply-count', { count: staged.length })}
          </Button>
        </div>
        {footnote && <div className={styles.panelFoot}>{footnote}</div>}
      </div>
    )

    return (
      <AntdSelect
        // The combobox's accessible name: the panel's own heading. The control shows only its value
        // ("All projects", or the picked projects): what is selected, not what the control selects.
        aria-label={label ?? placeholder ?? name}
        className={isAll || summary ? `${styles.checkSelect} ${styles.checkSelectAll}` : styles.checkSelect}
        classNames={{ popup: { root: plainPanel ? `${styles.checkPopup} ${styles.plainPanel}` : styles.checkPopup } }}
        disabled={disabled}
        key={uid}
        // With a `summary`, the picked values read as one line ("3 namespaces", or the one's label) and are
        // changed in the panel; without, each is a removable tag.
        maxTagCount={summary && !isAll ? 0 : 'responsive'}
        maxTagPlaceholder={(omitted) => (summary && !isAll
          ? summaryText(omitted)
          : <span className={styles.pill}>+{omitted.length}</span>)}
        mode={mode}
        // Stage-only: a toggle updates `staged`, it does NOT touch the URL. Apply commits.
        onChange={onStage}
        onInputKeyDown={onListKeyDown}
        // Own the popup open-state so Apply/Clear can close/keep it deterministically instead of
        // relying on a native blur that antd 6 no longer produces for an in-popup click.
        onOpenChange={setOpen}
        open={open}
        optionRender={renderCheckOption}
        options={antdOptions}
        popupMatchSelectWidth={popupWidth}
        popupRender={renderPanel}
        prefix={prefix}
        ref={selectRef}
        // #86 §0.1: the leading prefix dot was removed — it read as a stray indicator, and the
        // "All projects" value centres in the control (Select.module.css .allScope).
        // #80 §0.6: this multi-select filters via its custom checkbox popup (popupRender), so antd's
        // inline search input isn't needed. `showSearch={false}` alone does NOT remove it in antd 6
        // multi-mode: the readonly `.ant-select-input` stays, because it is the combobox itself (it
        // takes focus and keyboard input). The `.checkSelect` class above hides only its caret
        // (Select.module.css); the input must stay rendered or the picker leaves the Tab order.
        showSearch={false}
        size={size}
        // #86 §0.2: was a fixed `minWidth: 170` that pinned the switcher to its content width so it
        // couldn't shrink with the header (colliding with the search box at narrow widths). Now a
        // 170px width that CAN shrink to 0 (the "All projects" value ellipsises) — matching the
        // search trigger's responsive behaviour so the whole left cluster yields together. A width,
        // not a flex-basis: a basis is the parent's main size, so in a column parent it became the
        // trigger's height.
        // Wider when a value is chosen, so its pill is written in full (selectFieldWidth.ts); still 170px with nothing chosen.
        style={{ flex: '0 1 auto', maxWidth: '100%', minWidth: 0, width: fieldWidth }}
        tagRender={(props) => (props.value === ALL_SCOPE || summary ? (
          // The "all" value, and a summary: plain text in the control, no pill and nothing to remove.
          <span className={styles.allScope} title={props.value === ALL_SCOPE ? allLabel : undefined}>{props.value === ALL_SCOPE ? allLabel : props.label}</span>
        ) : (
          // C8 exception: not a control; it only stops the mousedown reaching the Select, which would open the dropdown.
          // eslint-disable-next-line jsx-a11y/no-static-element-interactions
          <span className={styles.ptag} onMouseDown={(event) => event.stopPropagation()}>
            {props.label}
            {/* C8: a real button, so the tag can be removed from the keyboard and is named for what it removes. */}
            {props.closable ? (
              <button aria-label={typeof props.label === 'string' ? t('app.widgets.form.remove', { name: props.label }) : t('app.blueprint.node.remove')} className={styles.ptagClose} onClick={props.onClose} type='button'>✕</button>
            ) : null}
          </span>
        ))}
        value={value}
        virtual={!needle && pinnedOptions.length === 0}
      />
    )
  }

  return (
    <Form.Item
      initialValue={defaultValue}
      key={uid}
      label={label}
      name={name}
      rules={required ? [{ message: t('app.widgets.form.required', { label: label ?? name }), required: true }] : undefined}
    >
      <AntdSelect
        allowClear={allowClear}
        // The combobox's accessible name. Inside a Form, Form.Item ties its label to the control; a Select
        // standing alone on a page (the namespace picker of an access page) has no Form around it, so the
        // visible label was not its name (axe: label, critical).
        aria-label={label ?? placeholder ?? name}
        disabled={disabled}
        mode={mode}
        optionRender={countedOptionRender}
        options={antdOptions}
        placeholder={placeholder}
        prefix={prefix}
        size={size}
        // #78 (reiteration 4): inside a Form.Item the antd Select defaults to its content width, so a
        // long option label (e.g. a "Chart version" like `1.2.3-rc.1`) pushed it past its grid column
        // and overlapped the neighbour. Pin it to fill the column; the Form.Item / Col bounds the width.
        style={{ width: '100%' }}
      />
    </Form.Item>
  )
}

/**
 * The control, switched off (with its reason beside it) while the open tab is one of `disabledOnTabs`: client-side, read from
 * the page's Tabs, no request (components/TabDisabledNote).
 */
const Select = (props: WidgetProps<SelectWidgetData>) => {
  const { disabledOnTabs, disabledOnTabsReason } = props.widgetData
  const off = useDisabledOnTabs(disabledOnTabs)

  return (
    <TabDisabledNote off={off} reason={disabledOnTabsReason}>
      <SelectControl {...props} widgetData={off ? { ...props.widgetData, disabled: true } : props.widgetData} />
    </TabDisabledNote>
  )
}

export default Select
