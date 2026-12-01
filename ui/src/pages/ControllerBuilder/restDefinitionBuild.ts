/**
 * T7 — the `validator: kog` kernel: build the oasgen 0.25 RestDefinition for one Kind mapping,
 * and validate it twice. Pure.
 *
 * BUILD. A KindMapping (identity + resolved verbs + the resource lists) becomes the CR the live
 * github-provider-kog RestDefinitions are: `ogen.krateo.io/v1alpha1` RestDefinition with
 * spec.{oasPath, resourceGroup, resource{kind, verbsDescription, identifiers, …}}. Verbs are listed
 * create, get, findby, update, delete. Empty optional lists are omitted — except that an unresolved
 * mapping conflict refuses the build: a Kind with two candidate findby operations has no single CR.
 *
 * VALIDATE.
 *   1. The shape: #419's validateRestDefinitionDraft (the live CRD — 0.25 — CEL rules included).
 *   2. The OAS cross-check, which the CRD cannot do: every verb's path is in the spec with that
 *      method; every fieldMapping inPath is a parameter of that path, and one read from status
 *      names a field status carries; every identifier and additionalStatusField exists in the get
 *      response — or, with no get, in one findby item (dotted paths followed through nested
 *      schemas); a findby envelope with two arrays names its itemsPath. A RestDefinition that
 *      passes (1) and fails (2) is accepted by the apiserver and then fails at oasgen processing or
 *      at the first reconcile — the reason to catch it here.
 *   3. Security: schemes oasgen skips are WARNINGS (the vendor's document declares them, the author
 *      did not), and "no scheme is supported" is its own warning — the resource then has no
 *      credentials field at all.
 *   4. Notices — warnings, never errors (controllerNotices): a jq valueMapping on a request-direction
 *      fieldMapping, which oasgen ≤0.25.1 ignores, and a Kind with findby but no get.
 */
import { REST_DEFINITION_API_VERSION, REST_DEFINITION_KIND, validateRestDefinitionDraft } from '../../components/Agentiko/kogMapping'
import { asRecord, isNonEmptyString } from '../../components/Agentiko/kogRestDefSchema'
import { restDefinitionWarnings } from '../../components/Agentiko/kogRestDefVerbs'

import { type Diagnostic, diag, renderEnglishAll } from './diagnostic'
import { OAS_METHODS, type OasDocument, securitySchemeSupport, type SecuritySchemeSupport, deref } from './oasImport'
import {
  findbyItemSchema,
  type OperationMapping,
  type RestAction,
  schemaHasField,
  statusSourceSchema,
  successResponseSchema,
  VERB_ORDER,
} from './operationMapping'

export interface VerbMapping {
  method: string
  path: string
  fieldMapping?: Record<string, unknown>[]
  /** findby only: the property of an envelope response that holds the collection (`.values`). */
  itemsPath?: string
}

export interface ConfigurationFieldMapping {
  fromOpenAPI: { name: string; in: string }
  fromRestDefinition: { actions: string[] }
}

/** One Kind, as the inspector holds it. */
export interface KindMapping {
  /** metadata.name / namespace of the RestDefinition. */
  name: string
  namespace: string
  oasPath: string
  resourceGroup: string
  kind: string
  verbs: Partial<Record<RestAction, VerbMapping>>
  identifiers?: string[]
  additionalStatusFields?: string[]
  excludedSpecFields?: string[]
  configurationFields?: ConfigurationFieldMapping[]
  compareScope?: 'fullSpec' | 'identifiersAndStatus' | 'updatable'
  labels?: Record<string, string>
}

export type BuildResult =
  | { ok: true; restDefinition: Record<string, unknown> }
  | { ok: false; errors: Diagnostic[] }

/** The verbs of an inferred mapping, with its fieldMapping suggestions attached — or its unresolved conflicts. */
export const verbsFromInference = (mapping: OperationMapping): { ok: true; verbs: Partial<Record<RestAction, VerbMapping>> } | { ok: false; errors: Diagnostic[] } => {
  if (mapping.conflicts.length > 0 || mapping.overrideErrors.length > 0) {
    return { errors: [...mapping.conflicts.map((conflict) => conflict.sentence), ...mapping.overrideErrors], ok: false }
  }
  const verbs: Partial<Record<RestAction, VerbMapping>> = {}
  for (const action of VERB_ORDER) {
    const choice = mapping.verbs[action]
    if (!choice) {
      continue
    }
    const fieldMapping = mapping.fieldMappingSuggestions
      .filter((suggestion) => suggestion.action === action)
      .map((suggestion) => ({ inCustomResource: suggestion.inCustomResource, inPath: suggestion.inPath }))
    verbs[action] = { method: choice.method, path: choice.path, ...(fieldMapping.length > 0 ? { fieldMapping } : {}) }
  }
  return { ok: true, verbs }
}

/** Build the RestDefinition CR for one Kind. */
export const buildRestDefinition = (mapping: KindMapping): Record<string, unknown> => {
  const verbsDescription = VERB_ORDER.flatMap((action) => {
    const verb = mapping.verbs[action]
    if (!verb) {
      return []
    }
    return [{
      action,
      method: verb.method.toUpperCase(),
      path: verb.path,
      ...(verb.fieldMapping && verb.fieldMapping.length > 0 ? { fieldMapping: verb.fieldMapping } : {}),
      ...(action === 'findby' && verb.itemsPath ? { itemsPath: verb.itemsPath } : {}),
    }]
  })
  const list = <T>(field: string, value: T[] | undefined): Record<string, T[]> => (value && value.length > 0 ? { [field]: value } : {})
  return {
    apiVersion: REST_DEFINITION_API_VERSION,
    kind: REST_DEFINITION_KIND,
    metadata: {
      name: mapping.name,
      namespace: mapping.namespace,
      ...(mapping.labels && Object.keys(mapping.labels).length > 0 ? { labels: { ...mapping.labels } } : {}),
    },
    spec: {
      oasPath: mapping.oasPath,
      resource: {
        kind: mapping.kind,
        verbsDescription,
        ...list('identifiers', mapping.identifiers),
        ...list('additionalStatusFields', mapping.additionalStatusFields),
        ...list('excludedSpecFields', mapping.excludedSpecFields),
        ...list('configurationFields', mapping.configurationFields),
        ...(mapping.compareScope ? { compareScope: mapping.compareScope } : {}),
      },
      resourceGroup: mapping.resourceGroup,
    },
  }
}

export interface ControllerValidation {
  /** Empty = publishable. The English of `errorDiagnostics`, which is what the agent is told. */
  errors: string[]
  /** The English of `warningDiagnostics`. */
  warnings: string[]
  /**
   * The same findings as data (see ./diagnostic). The inspector renders these through the catalog and
   * decides what to do with one by its `code`, never by its text.
   */
  errorDiagnostics: Diagnostic[]
  warningDiagnostics: Diagnostic[]
  security: SecuritySchemeSupport[]
}

/** A sentence another module still builds in place: carried as-is until that module is structured too. */
export const verbatim = (text: string): Diagnostic => diag('verbatim', { text })

/** The findby's ENVELOPE, checked the way oasgen reads it: two array properties and no itemsPath is refused, and a declared itemsPath must name an array. */
const findbyEnvelopeErrors = (doc: OasDocument, findby: { method: string; path: string; itemsPath: unknown }): Diagnostic[] => {
  const response = successResponseSchema(doc, findby.method, findby.path)
  if (!response) { return [] }
  const itemsPath = isNonEmptyString(findby.itemsPath) ? findby.itemsPath : null
  const item = findbyItemSchema(doc, response, itemsPath)
  return item.ok ? [] : [diag('validation.findby-envelope', { arrays: item.candidates.join(', '), hasArrays: item.candidates.length && itemsPath ? 'yes' : 'no', method: findby.method, path: findby.path, reason: item.reason })]
}

/** The cross-check of a RestDefinition against the OAS document it points at. */
export const oasCrossCheckDiagnostics = (restDefinition: Record<string, unknown>, doc: OasDocument): Diagnostic[] => {
  const resource = asRecord(asRecord(restDefinition.spec)?.resource)
  const verbs = Array.isArray(resource?.verbsDescription) ? resource.verbsDescription.map(asRecord) : []
  const paths = asRecord(doc.paths) ?? {}
  const errors: Diagnostic[] = []
  const found: Partial<Record<'get' | 'findby', { method: string; path: string; itemsPath: unknown }>> = {}
  const statusMappings: { at: string; field: string }[] = []
  verbs.forEach((verb, index) => {
    if (!verb || !isNonEmptyString(verb.path) || !isNonEmptyString(verb.method)) {
      return
    }
    const at = `verbsDescription[${index}] (${String(verb.action)})`
    const pathItem = deref(doc, paths[verb.path])
    if (!pathItem) {
      errors.push(diag('validation.verb-path-missing', { at, path: verb.path }))
      return
    }
    const method = verb.method.toLowerCase()
    if (!(OAS_METHODS as readonly string[]).includes(method) || !asRecord(pathItem[method])) {
      const has = OAS_METHODS.filter((entry) => asRecord(pathItem[entry])).map((entry) => entry.toUpperCase())
      errors.push(diag('validation.verb-method-missing', { at, has: has.join(', ') || 'none', method: verb.method, path: verb.path }))
      return
    }
    if (verb.action === 'get' || verb.action === 'findby') {
      found[verb.action] = { itemsPath: verb.itemsPath, method: verb.method, path: verb.path }
    }
    const operation = asRecord(pathItem[method]) ?? {}
    const pathParams = [pathItem.parameters, operation.parameters]
      .flatMap((list): unknown[] => (Array.isArray(list) ? list as unknown[] : []))
      .map((entry) => deref(doc, entry))
      .filter((parameter) => parameter?.in === 'path')
      .map((parameter) => String(parameter?.name))
    const verbPath = verb.path
    const mappings = Array.isArray(verb.fieldMapping) ? verb.fieldMapping.map(asRecord) : []
    mappings.forEach((entry, mappingIndex) => {
      if (isNonEmptyString(entry?.inPath) && !pathParams.includes(entry.inPath)) {
        errors.push(diag('validation.in-path-not-param', { at, inPath: entry.inPath, index: mappingIndex, verbPath }))
      }
      if (isNonEmptyString(entry?.inPath) && isNonEmptyString(entry.inCustomResource) && entry.inCustomResource.startsWith('status.')) {
        statusMappings.push({ at: `${at}.fieldMapping[${mappingIndex}]`, field: entry.inCustomResource.slice('status.'.length) })
      }
    })
  })

  const listOf = (field: string): string[] => (Array.isArray(resource?.[field]) ? (resource[field] as unknown[]).filter(isNonEmptyString) : [])
  const identifiers = listOf('identifiers')
  const statusFields = listOf('additionalStatusFields')
  // A path parameter read from status needs status to CARRY that field: oasgen builds status from
  // identifiers and additionalStatusFields only, so anything else is never there to read.
  for (const { at, field } of statusMappings) {
    const carried = [...identifiers, ...statusFields].some((entry) => field === entry || field.startsWith(`${entry}.`))
    if (!carried) {
      errors.push(diag('validation.status-not-carried', { at, field }))
    }
  }
  if (found.findby) {
    errors.push(...findbyEnvelopeErrors(doc, found.findby))
  }
  // Status is built from the get response — or, with no get, from one item of the findby response.
  const source = statusSourceSchema(doc, {
    ...(found.get ? { get: { method: found.get.method, path: found.get.path } } : {}),
    ...(found.findby ? { findby: { ...found.findby, itemsPath: isNonEmptyString(found.findby.itemsPath) ? found.findby.itemsPath : null } } : {}),
  })
  const sourceVerb = found.get ?? found.findby
  if (!sourceVerb) {
    if (identifiers.length > 0) {
      errors.push(diag('validation.identifiers-unchecked'))
    }
    return errors
  }
  const origin = found.get ? 'get' : 'findby'
  if (!source) {
    if (found.get) {
      errors.push(diag('validation.get-no-response', { method: found.get.method, path: found.get.path }))
    }
    return errors
  }
  for (const field of identifiers) {
    if (!schemaHasField(doc, source.schema, field)) {
      errors.push(diag('validation.identifier-missing', { field, method: sourceVerb.method, path: sourceVerb.path, source: origin }))
    }
  }
  for (const field of statusFields) {
    if (!schemaHasField(doc, source.schema, field)) {
      errors.push(diag('validation.status-field-missing', { field, method: sourceVerb.method, path: sourceVerb.path, source: origin }))
    }
  }
  return errors
}

/**
 * What the RestDefinition does that a person should know, though nothing refuses it: a jq valueMapping
 * on a request-direction fieldMapping (oasgen ≤0.25.1 drops it), and a Kind with findby but no get —
 * oasgen then builds status from the findby envelope's item (oasgen#146).
 */
export const controllerNoticeDiagnostics = (restDefinition: Record<string, unknown>): Diagnostic[] => {
  const resource = asRecord(asRecord(restDefinition.spec)?.resource)
  const actions = Array.isArray(resource?.verbsDescription) ? resource.verbsDescription.map((verb) => asRecord(verb)?.action) : []
  return [
    ...restDefinitionWarnings(restDefinition).map(verbatim),
    ...(actions.includes('findby') && !actions.includes('get')
      ? [diag('notice.no-get', { hasKind: typeof resource?.kind === 'string' ? 'yes' : 'no', kind: typeof resource?.kind === 'string' ? resource.kind : '' })]
      : []),
  ]
}

/** Validate a built RestDefinition: the 0.25 CRD shape, the OAS cross-check, the security schemes, and the notices. */
export const validateControllerRestDefinition = (restDefinition: Record<string, unknown>, doc: OasDocument): ControllerValidation => {
  const security = securitySchemeSupport(doc)
  const warnings: Diagnostic[] = security
    .filter((scheme) => !scheme.supported)
    .map((scheme) => diag('security.skipped', { name: scheme.name, reason: String(scheme.reason), type: scheme.type }))
  if (security.length > 0 && security.every((scheme) => !scheme.supported)) {
    warnings.push(diag('auth.no-credentials'))
  }
  const errorDiagnostics = [...validateRestDefinitionDraft(restDefinition).map(verbatim), ...oasCrossCheckDiagnostics(restDefinition, doc)]
  const warningDiagnostics = [...warnings, ...controllerNoticeDiagnostics(restDefinition)]
  return {
    errorDiagnostics,
    errors: renderEnglishAll(errorDiagnostics),
    security,
    warningDiagnostics,
    warnings: renderEnglishAll(warningDiagnostics),
  }
}
/** Build and validate in one step (what the inspector's "check" calls). */
export const buildAndValidate = (mapping: KindMapping, doc: OasDocument): ControllerValidation & { restDefinition: Record<string, unknown> } => {
  const restDefinition = buildRestDefinition(mapping)
  return { ...validateControllerRestDefinition(restDefinition, doc), restDefinition }
}

/** The English of `oasCrossCheckDiagnostics`: what the agent and the existing callers read. */
export const oasCrossCheckErrors = (restDefinition: Record<string, unknown>, doc: OasDocument): string[] =>
  renderEnglishAll(oasCrossCheckDiagnostics(restDefinition, doc))

/** The English of `controllerNoticeDiagnostics`. */
export const controllerNotices = (restDefinition: Record<string, unknown>): string[] =>
  renderEnglishAll(controllerNoticeDiagnostics(restDefinition))
