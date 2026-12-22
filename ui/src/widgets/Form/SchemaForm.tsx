import { Form as AntdForm, Checkbox } from 'antd'
import type { JSONSchema4 } from 'json-schema'
import { useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { t, useTranslation } from '../../i18n'
import { useDrawerContext } from '../Drawer/DrawerContext'

import { EditRequestContext, focusFirstField } from './editRequest'
import { errorsBySection, FieldErrorsContext, useShowFailedSection } from './failedFields'
import type { FieldPath } from './fieldDependencies'
import { FieldKeysContext, ShowKeysContext } from './fieldPresentation'
import styles from './Form.module.css'
import { FormOutline } from './FormOutline'
import { ChangeRowsContext, FramedContext, FrameSummaryContext, HeaderToolsContext, RequiredLeftContext } from './frameContexts'
import { JumpTo } from './JumpTo'
import { RequiredIfUsedTag } from './OptionalFold'
import { buildOutline, isFramedSchema, requiredFields, sectionFieldCounts } from './outlineModel'
import { SchemaFields, useSchemaRoot } from './SchemaFields'
import { SchemaRootContext } from './schemaRoot'
import { formSections, GENERAL_SECTION, hasConditionalRequired, LOCATION_SECTION, locationKeys, locationText } from './sections'
import { changedSettings } from './settingsSummary'
import { useHiddenKeys } from './useHiddenKeys'
import { getDefaultsFromSchema } from './utils'
import { hiddenPaths } from './visibleWhen'

/** The section card a heading sits in: its description, if the schema gives the group one. */
const sectionDescription = (id: string, properties: Record<string, JSONSchema4>, located: readonly string[]): string | undefined => {
  if (id === LOCATION_SECTION) { return locationText(located).hint }
  const description = id === GENERAL_SECTION ? undefined : properties[id]?.description
  return typeof description === 'string' && description.trim() ? description : undefined
}

/**
 * The schema form's frame (mockup screen 01). Every section is a card on ONE scroll, with an outline
 * beside it as the map: each item says whether its section is done, how many required fields are
 * left, or how many fields hold an error, and a click scrolls to the section. The sections are
 * "Name and location" (the root's name and namespace), "General" (its other loose fields) and one
 * per top-level object (sections.ts); a section the schema does not give rise to is not made up.
 * Every section is mounted and visible, so every value and rule is in the form at all times.
 * A form below the frame's threshold (sections.ts isFramed) has no frame: its fields render flat, the name and namespace first.
 *
 * "Show keys" adds the schema key, in mono, to every field's header; it is off by default.
 */
export const SchemaForm = ({ hide = [], schema }: { schema: JSONSchema4; hide?: string[] }): React.ReactNode => {
  useTranslation()
  const properties = (schema.properties ?? {}) as Record<string, JSONSchema4>
  // A section whose group a `displayingDependencies` entry hides leaves the outline with its fields.
  const hiddenGroups = useHiddenKeys(properties, [])
  const sections = formSections(properties, hide, hiddenGroups)
  const located = locationKeys(properties, hide)
  const groupKeys = sections.filter(({ id }) => id !== GENERAL_SECTION && id !== LOCATION_SECTION).map(({ id }) => id)
  const sectionOfPath = (path: FieldPath): string => {
    if (groupKeys.includes(String(path[0]))) { return String(path[0]) }
    return path.length === 1 && located.includes(String(path[0])) ? LOCATION_SECTION : GENERAL_SECTION
  }

  // Every failing field, whoever found it (the browser's rules or the cluster's refusal), counted per section.
  const failing = errorsBySection(useContext(FieldErrorsContext), groupKeys, located)
  const [chosen, setChosen] = useState<string>(sections[0]?.id ?? GENERAL_SECTION)
  // A click on the outline scrolls the section to the top; until it gets there the scroll-spy would
  // mark every section it passes, so it is held off for a moment. So is the jump to a failing field.
  const heldUntil = useRef(0)
  useShowFailedSection(sectionOfPath, (id) => {
    heldUntil.current = Date.now() + 800
    setChosen(id)
  })
  // The section in view was hidden by a change elsewhere: mark the first one instead.
  const current = sections.some((section) => section.id === chosen) ? chosen : (sections[0]?.id ?? GENERAL_SECTION)
  const root = useSchemaRoot(schema)
  const rootRequired: string[] = Array.isArray(schema.required) ? schema.required : []
  const keysAllowed = useContext(FieldKeysContext)
  const [showKeys, setShowKeys] = useState(false)
  const form = AntdForm.useFormInstance()
  const toolsSlot = useContext(HeaderToolsContext)
  const reportLeft = useContext(RequiredLeftContext)
  const reportSummary = useContext(FrameSummaryContext)
  // A drawer is too narrow for the outline beside the cards: its sections are a select above them.
  const { insideDrawer } = useDrawerContext()
  const changeRows = useContext(ChangeRowsContext)
  const watched = AntdForm.useWatch([], { form, preserve: true }) as unknown
  // Framed or compact (sections.ts isFramed): one answer for this form's menu and cards and for its header (Form.tsx).
  const framed = isFramedSchema(properties, hide, hiddenGroups)

  const cards = useRef(new Map<string, HTMLElement>())
  const sectionIds = sections.map((section) => section.id).join('\n')
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined' || !framed) { return undefined }
    const inView = new Set<string>()
    const observer = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) {
        const id = (target as HTMLElement).dataset.formSection ?? ''
        if (isIntersecting) {
          inView.add(id)
        } else {
          inView.delete(id)
        }
      }
      const first = sections.find((section) => inView.has(section.id))
      if (first && Date.now() >= heldUntil.current) { setChosen(first.id) }
    }, { rootMargin: '0px 0px -55% 0px' })
    cards.current.forEach((card) => { observer.observe(card) })
    return () => { observer.disconnect() }
    // the observed cards change with the section list, not with every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionIds])

  const goTo = (id: string) => {
    const card = cards.current.get(id)
    if (!card) { return }
    setChosen(id)
    heldUntil.current = Date.now() + 800
    card.scrollIntoView?.({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
    card.querySelector<HTMLElement>('[data-form-section-title]')?.focus({ preventScroll: true })
  }

  // "Edit" in the Review step: scroll to the section asked for and put focus on its first field.
  const { request, root: fieldsRoot } = useContext(EditRequestContext)
  const requestedNonce = request?.nonce
  useEffect(() => {
    if (!request) { return }
    const card = cards.current.get(request.section)
    if (card && framed) {
      setChosen(request.section)
      card.scrollIntoView?.({ block: 'start' })
    }
    focusFirstField(framed && card ? card : fieldsRoot.current)
    // only a NEW request acts; the sections list is rebuilt on every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestedNonce])

  const hidden = hiddenPaths(schema, watched ?? form.getFieldsValue(true))
  const required = framed ? requiredFields({ hidden, hide, schema, values: watched ?? form.getFieldsValue(true) }) : []
  // The action bar says which required fields are still empty; a form with no frame says nothing.
  const leftLabels = required.filter((field) => !field.filled).map((field) => field.label)
  const leftKey = leftLabels.join('\n')
  useEffect(() => {
    reportLeft(leftKey ? leftKey.split('\n') : [])
    return () => { reportLeft([]) }
    // the labels change with the key, not with every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leftKey])

  // …and how many settings were changed from their defaults, which the Review marks the same way.
  const changed = framed ? changedSettings({ defaults: getDefaultsFromSchema(schema), hidden, hide, schema, values: watched ?? form.getFieldsValue(true) }).length : 0
  const allRequiredFilled = framed && required.length > 0 && leftLabels.length === 0
  useEffect(() => {
    reportSummary({ allRequiredFilled, changed })
    return () => { reportSummary({ allRequiredFilled: false, changed: 0 }) }
    // the summary changes with these two values; the setter is stable
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allRequiredFilled, changed])

  if (!framed) {
    // A container of its own, so short fields pair only where the form is wide enough (Form.module.css .secFields).
    // Compact, the name and the namespace come first, as they head "Name and location" when the form is framed.
    const compact = located.length === 0 ? schema : { ...schema, properties: { ...Object.fromEntries(located.map((key) => [key, properties[key]])), ...Object.fromEntries(Object.entries(properties).filter(([key]) => !located.includes(key))) } }
    return <div className={styles.secFields}><SchemaFields hide={hide} schema={compact} /></div>
  }

  const changedBySection = new Map<string, number>()
  for (const row of changeRows) {
    if (row.changed) {
      const section = sectionOfPath(row.path)
      changedBySection.set(section, (changedBySection.get(section) ?? 0) + 1)
    }
  }
  const outline = buildOutline(sections, required, failing, sectionFieldCounts({ hidden, hide, schema }))
  const others = (keep: readonly string[]) => Object.keys(properties).filter((key) => !keep.includes(key))
  const sectionFields = (id: string): React.ReactNode => {
    if (id === LOCATION_SECTION) { return <SchemaFields hide={[...hide, ...others(located)]} noFold schema={schema} /> }
    if (id === GENERAL_SECTION) { return <SchemaFields hide={[...hide, ...groupKeys, ...located]} schema={schema} /> }
    return <SchemaFields group={rootRequired.includes(id) ? undefined : [id]} hide={hide} namePath={[id]} schema={properties[id]} sectionBody />
  }

  // "Show keys" sits top right of the form's header; a Form with no header slot keeps it above the frame.
  const toggle = <Checkbox checked={showKeys} onChange={(event) => { setShowKeys(event.target.checked) }}>{t('app.widgets.form.show-keys')}</Checkbox>
  let keysToggle: React.ReactNode = null
  if (keysAllowed) { keysToggle = toolsSlot ? createPortal(toggle, toolsSlot) : <div className={styles.secTools}>{toggle}</div> }

  return (
    <SchemaRootContext.Provider value={root}>
      <FramedContext.Provider value>
        <ShowKeysContext.Provider value={showKeys}>
          {keysToggle}
          <div className={insideDrawer ? `${styles.sectioned} ${styles.sectionedDrawer}` : styles.sectioned}>
            {insideDrawer
              ? <JumpTo changed={changedBySection} current={current} onSelect={goTo} outline={outline} />
              : <FormOutline current={current} onSelect={goTo} outline={outline} />}
            <div className={styles.secBody}>
              {sections.map((section) => {
                const description = sectionDescription(section.id, properties, located)
                return (
                  <section
                    className={failing.has(section.id) ? `${styles.secCard} ${styles.secCardErring}` : styles.secCard}
                    data-form-section={section.id}
                    key={section.id}
                    ref={(element) => {
                      if (element) {
                        cards.current.set(section.id, element)
                      } else {
                        cards.current.delete(section.id)
                      }
                    }}
                  >
                    <header className={styles.secHead}>
                      <div className={styles.secTitleRow}>
                        <h4 className={styles.secTitle} data-form-section-title tabIndex={-1}>{section.label}</h4>
                        {groupKeys.includes(section.id) && !rootRequired.includes(section.id) && hasConditionalRequired(properties[section.id]) ? <RequiredIfUsedTag /> : null}
                      </div>
                      {description ? <p className={styles.secDesc}>{description}</p> : null}
                    </header>
                    <div className={styles.secFields}>{sectionFields(section.id)}</div>
                  </section>
                )
              })}
            </div>
          </div>
        </ShowKeysContext.Provider>
      </FramedContext.Provider>
    </SchemaRootContext.Provider>
  )
}

export default SchemaForm
