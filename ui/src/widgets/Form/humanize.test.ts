import { describe, expect, it } from 'vitest'

import { humanizeKey } from './humanize'

describe('humanizeKey', () => {
  it.each([
    ['instances', 'Instances'],
    ['imageName', 'Image name'],
    ['enablePDB', 'Enable PDB'],
    ['enableSuperuserAccess', 'Enable superuser access'],
    ['primaryUpdateStrategy', 'Primary update strategy'],
    ['HTTPServer', 'HTTP server'],
    ['apiURL', 'Api URL'],
    ['storage.size', 'Storage size'],
  ])('camelCase and dotted: %s is %s', (key, label) => {
    expect(humanizeKey(key)).toBe(label)
  })

  it.each([
    ['max_connections', 'Max connections'],
    ['shared_buffers_mb', 'Shared buffers mb'],
    ['primary-update-strategy', 'Primary update strategy'],
    ['__composition_name__', 'Composition name'],
    ['ENABLE_TLS', 'ENABLE TLS'],
  ])('snake_case and kebab-case: %s is %s', (key, label) => {
    expect(humanizeKey(key)).toBe(label)
  })

  it('keeps digits with their word and leaves a key with no letters as it is', () => {
    expect(humanizeKey('ipv6Enabled')).toBe('Ipv6 enabled')
    expect(humanizeKey('k8sVersion')).toBe('K8s version')
    expect(humanizeKey('___')).toBe('___')
  })
})
