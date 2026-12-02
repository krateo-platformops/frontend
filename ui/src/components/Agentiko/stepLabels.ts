/**
 * HOW A TOOL CALL READS IN THE RUN TIMELINE: verb + object, from the call's tool name and arguments.
 *
 * `k8s_get_resources {resource_type: pods, namespace: krateo-system}` is a fact about the cluster
 * stated in the agent's plumbing; "Read Pods · krateo-system" is the same fact stated for the person
 * waiting on it. The raw tool name is never lost — the timeline keeps it in the hover title and in
 * "Copy steps" — this module only decides the words.
 *
 * THE TABLE IS THE TOOLS THE AGENTS ACTUALLY BIND, not a guess at what a Kubernetes tool might be
 * called. Sources, read 2026-11-10:
 *   - kagent-tools (kagent-dev/tools pkg/k8s/k8s.go, pkg/helm/helm.go): the `k8s_*` / `helm_*` names
 *     and their argument keys. The read set bound by agentiko's k8s-agent/helm-agent, incident-agent,
 *     installer-agent and the specialists is k8s_get_resources, k8s_describe_resource,
 *     k8s_get_pod_logs, k8s_get_resource_yaml, k8s_get_available_api_resources,
 *     k8s_get_cluster_configuration, helm_list_releases, helm_get_release. The write set
 *     (incident-agent `tools.write`, off by default) is the rest of that file; it is mapped too,
 *     because a write is exactly the step a reader most needs named.
 *   - config-refs-mcp-server (server.py, k8s_analyze.py): k8s_analyze, config_refs.
 *   - repo-mcp-server (repo_tools.py, graph_tools.py): the repo and graph tools.
 *   - clickhouse-mcp-server: list_databases, list_tables, run_query.
 *   - Delegations are kagent agent tools, `<namespace>__NS__<agent>` with a `request` argument
 *     (evidence.ts `agentFromToolName`).
 * A name bound somewhere whose arguments no source in reach defines (query_graph, shortest_path,
 * get_neighbors, graph_stats, the schema-catalog tools) gets an argument-free phrase; anything
 * else falls back to its own name in words — honest, if plain.
 */
import { type AppMessageKey, t } from '../../i18n'

import { redactValue } from './redact'
import type { EvidenceEntry } from './types'

/** How one call reads, plus what grouping needs to fold a run of them into one line. */
export interface StepLabel {
  /** The line itself: "Read Pods". */
  text: string
  /** The small line under it: usually the namespace, or where a repo read came from. */
  detail?: string
  /** Consecutive calls with the same key fold into one line ("Read 3 resources"). */
  groupKey: string
  /** The message a folded line is (it takes `count`); absent = "<text> · N times". */
  fold?: AppMessageKey
  /** What this call touched, for a folded line's detail ("EventHealth, Deployment, Service"). */
  object?: string
  /** The namespace the call was scoped to, when it was. */
  namespace?: string
}

const str = (value: unknown): string | undefined =>
  (typeof value === 'string' && value.trim() ? value.trim() : undefined)

const clampText = (text: string, max: number): string =>
  (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text)

const capitalize = (text: string): string => (text ? text[0].toUpperCase() + text.slice(1) : text)

/** `eventhealths.composition.krateo.io` → `eventhealths`; `deploy/foo` stays the caller's problem. */
const bareType = (resourceType: string): string => resourceType.split('.')[0]

const singularOf = (type: string): string => {
  if (type.endsWith('ies')) {
    return `${type.slice(0, -3)}y`
  }
  if (/(s|x|ch|sh)es$/.test(type)) {
    return type.slice(0, -2)
  }
  return type.endsWith('s') && !type.endsWith('ss') ? type.slice(0, -1) : type
}

/** `pods` → `Pod`, `ingresses` → `Ingress`, `networkpolicies` → `Networkpolicy`, `EventHealth` stays. */
export const kindOf = (resourceType: string): string => {
  const type = bareType(resourceType)
  if (/[A-Z]/.test(type.slice(1))) {
    return type
  }
  return capitalize(singularOf(type))
}

/** `pod` → `Pods`, `pods` → `Pods`, `policy` → `Policies`. */
export const kindsOf = (resourceType: string): string => {
  const kind = kindOf(resourceType)
  if (/(s|x|ch|sh)$/.test(kind)) {
    return `${kind}es`
  }
  return /[^aeiou]y$/.test(kind) ? `${kind.slice(0, -1)}ies` : `${kind}s`
}

/** `foo_bar` → `foo bar`, `getPodLogs` → `get pod logs`. */
export const toolInWords = (name: string): string => name
  .replace(/__NS__/g, ' ')
  .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
  .replace(/[_-]+/g, ' ')
  .trim()
  .toLowerCase()

/**
 * What a resource-shaped call touches, as its message needs it. The catalog never builds a Kind's name:
 * a Kind is product vocabulary and stays exactly as it is given (never sentence-cased, re-spelled or
 * pluralised by a grammar rule of the catalog's). `kind` and `kinds` are the English display this code
 * has always produced from a resource type (`pods` → `Pod`, `Pods`); they are carried unchanged so the
 * English reads as before, and a message in another language is free to use `{kind}` alone.
 * `shape` says which the call named: a Kind and a name, a type alone (a list), or neither (a bare name).
 */
interface ResourceParts {
  shape: 'named' | 'list' | 'other'
  kind: string
  kinds: string
  name: string
  /** The same, as one phrase: the detail line of a folded run lists these. */
  object: string
}

const named = (type: string, name: string): ResourceParts => ({ kind: kindOf(type), kinds: '', name, object: `${kindOf(type)} ${name}`, shape: 'named' })
const other = (name: string): ResourceParts => ({ kind: '', kinds: '', name, object: name, shape: 'other' })

const resourceObject = (args: Record<string, unknown>, typeKey = 'resource_type', nameKey = 'resource_name'): ResourceParts => {
  const type = str(args[typeKey])
  const name = str(args[nameKey])
  if (!type) {
    return other(name ?? t('app.agentiko.step.some.resource'))
  }
  return name ? named(type, name) : { kind: kindOf(type), kinds: kindsOf(type), name: '', object: kindsOf(type), shape: 'list' }
}

/** The params a message with an object reads (`shape`, `kind`, `kinds`, `name`). */
const objectParams = ({ kind, kinds, name, shape }: ResourceParts): Record<string, string> => ({ kind, kinds, name, shape })

const scope = (args: Record<string, unknown>): string | undefined =>
  (args.all_namespaces === true ? t('app.agentiko.step.scope.all-namespaces') : str(args.namespace))

/** The imperative verbs an orchestrator's delegation request typically opens with. Only these get
 *  "Asked X to <request>"; anything else (a question, a sentence about the user) is quoted. */
const IMPERATIVE = /^(add|analy[sz]e|apply|author|build|change|check|clean|compare|configure|confirm|create|delete|deploy|describe|determine|diagnose|disable|draft|edit|enable|ensure|explain|fetch|find|fix|generate|get|help|identify|inspect|install|investigate|list|look|make|migrate|patch|preview|propose|publish|read|remove|rename|render|report|restart|review|roll|run|scaffold|scale|search|set|show|summari[sz]e|tell|trace|uninstall|update|upgrade|validate|verify|write)\b/i

const INTENT_MAX = 80

/**
 * One line of a delegation's intent, from its request: the first sentence, at most ~80 characters.
 * `imperative` says whether it reads as an instruction ("diagnose …"), which the label can follow
 * "Asked X to" with; otherwise it is quoted under the label. The full request stays one click away.
 */
export const delegationIntent = (request: string | undefined): { imperative: boolean; intent: string } | undefined => {
  const text = request?.replace(/\s+/g, ' ').trim()
  if (!text) {
    return undefined
  }
  const sentence = /^(.+?[.?!])(\s|$)/.exec(text)?.[1] ?? text
  const imperative = IMPERATIVE.test(sentence)
  const body = imperative ? sentence.replace(/[.!]$/, '') : sentence
  return { imperative, intent: clampText(imperative ? body[0].toLowerCase() + body.slice(1) : body, INTENT_MAX) }
}

/** What a mapper decides: which message the call is, its params, and what grouping and detail need. */
interface Parts {
  key: AppMessageKey
  params: Record<string, string | number>
  fold?: AppMessageKey
  detail?: string
  namespace?: string
  object?: string
}

type Mapper = (args: Record<string, unknown>, entry: EvidenceEntry) => Parts

/** The detail line: its parts, in order, joined; undefined when there are none. */
const joined = (...parts: (string | undefined)[]): string | undefined => parts.filter(Boolean).join(' · ') || undefined

const quoted = (text: string): string => t('app.agentiko.step.quoted', { text })

/** "Read Pods" — a verb and the object of a resource-shaped call. */
const resourceStep = (key: AppMessageKey, fold: AppMessageKey): Mapper => (args) => {
  const parts = resourceObject(args)
  const namespace = scope(args)
  return { detail: namespace, fold, key, namespace, object: parts.object, params: objectParams(parts) }
}

/** A line with no object; `fold` makes a run of them "Read 3 event lists", absent makes it "<text> · 3 times". */
const fixed = (key: AppMessageKey, fold?: AppMessageKey): Mapper => (args) => {
  const namespace = scope(args)
  return { detail: namespace, ...(fold ? { fold } : {}), key, namespace, params: {} }
}

/** Where a repo read came from: `krateo-platformops/frontend @ v1.2.3`. */
const repoDetail = (entry: EvidenceEntry, args: Record<string, unknown>): string | undefined => {
  const repo = entry.source?.repo ?? str(args.repo)
  if (!repo) {
    return undefined
  }
  const org = entry.source?.org ? `${entry.source.org}/` : ''
  const ref = entry.source?.ref ?? str(args.ref)
  return `${org}${repo}${ref && ref !== 'HEAD' ? ` @ ${ref}` : ''}`
}

/** kagent-tools: Kubernetes reads */
const K8S_READS: Record<string, Mapper> = {
  // Not a read: it runs a curl pod, waits, execs into it and deletes it. The approved table words it
  // as the check it is.
  k8s_check_service_connectivity: (args): Parts => {
    const service = str(args.service_name) ?? t('app.agentiko.step.some.service')
    const namespace = scope(args)
    return { detail: namespace, key: 'app.agentiko.step.check-connectivity', namespace, object: service, params: { service } }
  },
  k8s_describe_resource: resourceStep('app.agentiko.step.describe-resource', 'app.agentiko.step.fold.describe-resource'),
  k8s_generate_resource: (args): Parts => {
    const type = str(args.resource_type)
    return type
      ? { key: 'app.agentiko.step.generate-resource', params: { kind: kindOf(type) } }
      : { key: 'app.agentiko.step.generate-resource-any', params: {} }
  },
  k8s_get_available_api_resources: fixed('app.agentiko.step.list-api-resources'),
  k8s_get_cluster_configuration: fixed('app.agentiko.step.cluster-config'),
  k8s_get_events: fixed('app.agentiko.step.get-events', 'app.agentiko.step.fold.get-events'),
  k8s_get_pod_logs: (args): Parts => {
    const pod = str(args.pod_name) ?? t('app.agentiko.step.some.pod')
    const namespace = scope(args)
    const container = str(args.container)
    return {
      detail: joined(container ? t('app.agentiko.step.detail.container', { container }) : undefined, namespace),
      fold: 'app.agentiko.step.fold.pod-logs',
      key: 'app.agentiko.step.pod-logs',
      namespace,
      object: pod,
      params: { pod },
    }
  },
  k8s_get_resource_yaml: (args): Parts => {
    const parts = resourceObject(args)
    const namespace = scope(args)
    return { detail: namespace, fold: 'app.agentiko.step.fold.resource-yaml', key: 'app.agentiko.step.resource-yaml', namespace, object: parts.object, params: objectParams(parts) }
  },
  k8s_get_resources: resourceStep('app.agentiko.step.get-resources', 'app.agentiko.step.fold.get-resources'),
  k8s_wait: (args): Parts => {
    const parts = resourceObject(args)
    const condition = str(args.condition)
    const namespace = scope(args)
    return { detail: joined(condition, namespace), key: 'app.agentiko.step.wait', namespace, object: parts.object, params: objectParams(parts) }
  },
}

/** kagent-tools: Kubernetes writes */
const K8S_WRITES: Record<string, Mapper> = {
  k8s_annotate_resource: resourceStep('app.agentiko.step.annotate-resource', 'app.agentiko.step.fold.annotate-resource'),
  k8s_apply_manifest: fixed('app.agentiko.step.apply-manifest', 'app.agentiko.step.fold.apply-manifest'),
  k8s_create_resource: fixed('app.agentiko.step.create-resource', 'app.agentiko.step.fold.create-resource'),
  k8s_create_resource_from_url: (args): Parts => {
    const url = str(args.url)
    const namespace = scope(args)
    return url
      ? { detail: namespace, key: 'app.agentiko.step.create-from-url', namespace, params: { url } }
      : { detail: namespace, key: 'app.agentiko.step.create-from-url-any', namespace, params: {} }
  },
  k8s_delete_resource: resourceStep('app.agentiko.step.delete-resource', 'app.agentiko.step.fold.delete-resource'),
  k8s_execute_command: (args): Parts => {
    const pod = str(args.pod_name) ?? t('app.agentiko.step.some.pod')
    const command = str(args.command)
    const namespace = scope(args)
    return { detail: joined(command ? clampText(command, 60) : undefined, namespace), key: 'app.agentiko.step.execute-command', namespace, object: pod, params: { pod } }
  },
  k8s_label_resource: resourceStep('app.agentiko.step.label-resource', 'app.agentiko.step.fold.label-resource'),
  k8s_patch_resource: resourceStep('app.agentiko.step.patch-resource', 'app.agentiko.step.fold.patch-resource'),
  k8s_patch_status: (args): Parts => {
    const parts = resourceObject(args)
    const namespace = scope(args)
    return { detail: namespace, key: 'app.agentiko.step.patch-status', namespace, object: parts.object, params: objectParams(parts) }
  },
  k8s_remove_annotation: (args): Parts => {
    const parts = resourceObject(args)
    const key = str(args.annotation_key)
    const namespace = scope(args)
    return key
      ? { detail: namespace, key: 'app.agentiko.step.remove-annotation', namespace, object: parts.object, params: { key, ...objectParams(parts) } }
      : { detail: namespace, key: 'app.agentiko.step.remove-annotation-any', namespace, object: parts.object, params: objectParams(parts) }
  },
  k8s_remove_label: (args): Parts => {
    const parts = resourceObject(args)
    const key = str(args.label_key)
    const namespace = scope(args)
    return key
      ? { detail: namespace, key: 'app.agentiko.step.remove-label', namespace, object: parts.object, params: { key, ...objectParams(parts) } }
      : { detail: namespace, key: 'app.agentiko.step.remove-label-any', namespace, object: parts.object, params: objectParams(parts) }
  },
  k8s_rollout: (args): Parts => {
    const parts = resourceObject(args)
    const action = str(args.action)
    const namespace = scope(args)
    return action
      ? { detail: namespace, key: 'app.agentiko.step.rollout', namespace, object: parts.object, params: { action, ...objectParams(parts) } }
      : { detail: namespace, key: 'app.agentiko.step.rollout-any', namespace, object: parts.object, params: objectParams(parts) }
  },
  k8s_scale: (args): Parts => {
    const name = str(args.name) ?? t('app.agentiko.step.some.deployment')
    const namespace = scope(args)
    return typeof args.replicas === 'number'
      ? { detail: namespace, key: 'app.agentiko.step.scale-to', namespace, object: name, params: { name, replicas: args.replicas } }
      : { detail: namespace, key: 'app.agentiko.step.scale', namespace, object: name, params: { name } }
  },
}

/** kagent-tools: Helm */
const HELM: Record<string, Mapper> = {
  helm_get_release: (args): Parts => {
    const name = str(args.name) ?? t('app.agentiko.step.some.release')
    const namespace = scope(args)
    const resource = str(args.resource)
    const fold = 'app.agentiko.step.fold.helm-release'
    return resource && resource !== 'all'
      ? { detail: namespace, fold, key: 'app.agentiko.step.helm-release-part', namespace, object: name, params: { name, resource } }
      : { detail: namespace, fold, key: 'app.agentiko.step.helm-release', namespace, object: name, params: { name } }
  },
  helm_list_releases: fixed('app.agentiko.step.helm-list', 'app.agentiko.step.fold.helm-list'),
  helm_repo_add: (args): Parts => {
    const name = str(args.name) ?? t('app.agentiko.step.some.repository')
    return { detail: str(args.url), key: 'app.agentiko.step.helm-repo-add', params: { name } }
  },
  helm_repo_update: fixed('app.agentiko.step.helm-repo-update'),
  helm_uninstall: (args): Parts => {
    const name = str(args.name) ?? t('app.agentiko.step.some.release')
    const namespace = scope(args)
    return { detail: namespace, key: 'app.agentiko.step.helm-uninstall', namespace, object: name, params: { name } }
  },
  helm_upgrade: (args): Parts => {
    const name = str(args.name) ?? t('app.agentiko.step.some.release')
    const chart = str(args.chart)
    const version = str(args.version)
    const namespace = scope(args)
    const chartRef = chart ? `${chart}${version ? `@${version}` : ''}` : undefined
    return { detail: joined(chartRef, namespace), key: args.dry_run === true ? 'app.agentiko.step.helm-upgrade-dry' : 'app.agentiko.step.helm-upgrade', namespace, object: name, params: { name } }
  },
}

/** config-refs-mcp-server */
const CONFIG_REFS: Record<string, Mapper> = {
  config_refs: (args): Parts => {
    const kind = str(args.kind)
    const name = str(args.name)
    const namespace = scope(args)
    const parts = kind && name ? named(kind, name) : other(name ?? t('app.agentiko.step.some.workload'))
    return { detail: namespace, key: 'app.agentiko.step.config-refs', namespace, object: parts.object, params: objectParams(parts) }
  },
  k8s_analyze: (args): Parts => {
    const namespace = scope(args)
    const parts = str(args.kind) ? resourceObject(args, 'kind', 'name') : other(str(args.name) ?? namespace ?? t('app.agentiko.step.some.namespace'))
    return { detail: namespace, key: 'app.agentiko.step.analyze', namespace, object: parts.object, params: objectParams(parts) }
  },
}

/** repo-mcp-server: the source corpus */
const REPO: Record<string, Mapper> = {
  list_blueprints: () => ({ key: 'app.agentiko.step.list-blueprints', params: {} }),
  list_repo_files: (args, entry): Parts => {
    const repo = entry.source?.repo ?? str(args.repo) ?? t('app.agentiko.step.some.repository')
    const glob = str(args.glob)
    return { detail: joined(glob, repoDetail(entry, args)), key: 'app.agentiko.step.list-repo-files', object: repo, params: { repo } }
  },
  list_repos: () => ({ key: 'app.agentiko.step.list-repos', params: {} }),
  read_repo_file: (args, entry): Parts => {
    const path = entry.source?.path ?? str(args.path) ?? t('app.agentiko.step.some.file')
    return { detail: joined(repoDetail(entry, args), entry.note), fold: 'app.agentiko.step.fold.read-repo-file', key: 'app.agentiko.step.read-repo-file', object: path, params: { path } }
  },
  search_repo: (args, entry): Parts => {
    const repo = entry.source?.repo ?? str(args.repo) ?? t('app.agentiko.step.some.repository')
    const pattern = str(args.pattern)
    const shown = pattern ? quoted(clampText(pattern, 40)) : undefined
    return {
      detail: joined(repoDetail(entry, args), entry.note),
      fold: 'app.agentiko.step.fold.search-repo',
      key: shown ? 'app.agentiko.step.search-repo' : 'app.agentiko.step.search-repo-any',
      object: shown ?? repo,
      params: shown ? { pattern: shown, repo } : { repo },
    }
  },
  validate_manifest: () => ({ fold: 'app.agentiko.step.fold.validate-manifest', key: 'app.agentiko.step.validate-manifest', params: {} }),
}

/** repo-mcp-server: the graph and knowledge layer */
const GRAPH: Record<string, Mapper> = {
  get_neighbors: () => ({ fold: 'app.agentiko.step.fold.node-connections', key: 'app.agentiko.step.node-connections', params: {} }),
  graph_find: (args): Parts => {
    const query = str(args.query)
    return query
      ? { fold: 'app.agentiko.step.fold.graph-find', key: 'app.agentiko.step.graph-find', object: query, params: { query: quoted(clampText(query, 40)) } }
      : { fold: 'app.agentiko.step.fold.graph-find', key: 'app.agentiko.step.graph-find-any', params: {} }
  },
  graph_map: (args): Parts => {
    const topic = str(args.topic)
    return topic
      ? { key: 'app.agentiko.step.graph-map', object: topic, params: { topic: clampText(topic, 50) } }
      : { key: 'app.agentiko.step.graph-map-any', params: {} }
  },
  graph_neighbors: (args): Parts => {
    const node = str(args.node)
    return node
      ? { fold: 'app.agentiko.step.fold.graph-neighbors', key: 'app.agentiko.step.graph-neighbors', object: node, params: { node: clampText(node, 50) } }
      : { fold: 'app.agentiko.step.fold.node-connections', key: 'app.agentiko.step.node-connections', params: {} }
  },
  graph_path: (args): Parts => {
    const src = str(args.src)
    const dst = str(args.dst)
    return src && dst
      ? { key: 'app.agentiko.step.graph-path', params: { dst: clampText(dst, 30), src: clampText(src, 30) } }
      : { key: 'app.agentiko.step.graph-path-any', params: {} }
  },
  graph_stats: () => ({ key: 'app.agentiko.step.graph-stats', params: {} }),
  knowledge_lookup: (args): Parts => {
    const topic = str(args.topic)
    return topic
      ? { fold: 'app.agentiko.step.fold.knowledge', key: 'app.agentiko.step.knowledge', object: topic, params: { topic: clampText(topic, 50) } }
      : { fold: 'app.agentiko.step.fold.knowledge', key: 'app.agentiko.step.knowledge-any', params: {} }
  },
  query_graph: () => ({ fold: 'app.agentiko.step.fold.query-graph', key: 'app.agentiko.step.query-graph', params: {} }),
  shortest_path: () => ({ key: 'app.agentiko.step.graph-path-any', params: {} }),
}

/** clickhouse-mcp-server: telemetry */
const TELEMETRY: Record<string, Mapper> = {
  list_databases: () => ({ key: 'app.agentiko.step.list-databases', params: {} }),
  list_tables: (args): Parts => {
    const database = str(args.database)
    return database
      ? { key: 'app.agentiko.step.list-tables', params: { database } }
      : { key: 'app.agentiko.step.list-tables-any', params: {} }
  },
  run_query: (args): Parts => {
    const query = str(args.query)
    return { detail: query ? clampText(query.replace(/\s+/g, ' '), 90) : undefined, fold: 'app.agentiko.step.fold.run-query', key: 'app.agentiko.step.run-query', params: {} }
  },
}

const TOOLS: Record<string, Mapper> = { ...K8S_READS, ...K8S_WRITES, ...HELM, ...CONFIG_REFS, ...REPO, ...GRAPH, ...TELEMETRY }

/** The words for one call. Arguments pass through the same redactor as the copied evidence. */
export const labelStep = (entry: EvidenceEntry): StepLabel => {
  const args = (redactValue(entry.args ?? {}) ?? {}) as Record<string, unknown>
  if (entry.agent) {
    const intent = delegationIntent(entry.request)
    return {
      ...(intent && !intent.imperative ? { detail: quoted(intent.intent) } : {}),
      groupKey: `delegation:${entry.id}`,
      text: intent?.imperative ? t('app.agentiko.step.asked-to', { agent: entry.agent, intent: intent.intent }) : t('app.agentiko.step.asked', { agent: entry.agent }),
    }
  }
  const mapper = TOOLS[entry.tool]
  if (!mapper) {
    const namespace = scope(args)
    return { detail: namespace, groupKey: `${entry.tool}|${namespace ?? ''}`, namespace, text: t('app.agentiko.step.unknown-tool', { tool: toolInWords(entry.tool) }) }
  }
  const { detail, fold, key, namespace, object, params } = mapper(args, entry)
  return {
    ...(detail === undefined ? {} : { detail }),
    ...(fold ? { fold } : {}),
    groupKey: `${entry.tool}|${namespace ?? entry.source?.repo ?? ''}`,
    ...(namespace === undefined ? {} : { namespace }),
    ...(object === undefined ? {} : { object }),
    text: t(key, params),
  }
}

/** What a paused write tool wants to do, for "k8s-agent wants to apply a manifest". */
const APPROVAL_INTENTS: Record<string, AppMessageKey> = {
  helm_uninstall: 'app.agentiko.step.approve.helm-uninstall',
  helm_upgrade: 'app.agentiko.step.approve.helm-upgrade',
  k8s_annotate_resource: 'app.agentiko.step.approve.k8s-annotate-resource',
  k8s_apply_manifest: 'app.agentiko.step.approve.k8s-apply-manifest',
  k8s_create_resource: 'app.agentiko.step.approve.k8s-create-resource',
  k8s_create_resource_from_url: 'app.agentiko.step.approve.k8s-create-resource-from-url',
  k8s_delete_resource: 'app.agentiko.step.approve.k8s-delete-resource',
  k8s_execute_command: 'app.agentiko.step.approve.k8s-execute-command',
  k8s_label_resource: 'app.agentiko.step.approve.k8s-label-resource',
  k8s_patch_resource: 'app.agentiko.step.approve.k8s-patch-resource',
  k8s_patch_status: 'app.agentiko.step.approve.k8s-patch-status',
  k8s_rollout: 'app.agentiko.step.approve.k8s-rollout',
  k8s_scale: 'app.agentiko.step.approve.k8s-scale',
}

export const approvalIntent = (toolName: string): string =>
  (Object.prototype.hasOwnProperty.call(APPROVAL_INTENTS, toolName) ? t(APPROVAL_INTENTS[toolName]) : t('app.agentiko.step.approve.other', { tool: toolInWords(toolName) }))
