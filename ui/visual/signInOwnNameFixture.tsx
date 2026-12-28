import { ConfigContext, type Config } from '../src/context/ConfigContext'
import Login from '../src/pages/Login'

import { config, type Fixtures, params } from './harness'

/**
 * `?fixture=sign-in-own-name&name=<name>&logo=1`: the sign-in page of an install that saved its own name (`login.name` of the brand file),
 * with its own logo (`logo=1`) or with the bundled one. signInOwnName.spec.ts serves /strategies and reads the line under the heading.
 */
const MARK = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="40" viewBox="0 0 160 40"><rect width="40" height="40" rx="8" fill="#fff"/><text x="52" y="28" font-family="sans-serif" font-size="22" font-weight="700" fill="#fff">Acme</text></svg>')}`

const signIn = () => {
  const name = params.get('name') ?? undefined
  const own = params.get('logo') === '1'
  const login = { ...(name ? { name } : {}), ...(own ? { logoAlt: 'Acme', logoUrl: MARK } : {}) }
  const withName = { ...config, login } as Config

  return (
    <ConfigContext.Provider value={{ config: withName, isLoading: false, refetch: (() => Promise.resolve(undefined)) as never }}>
      <Login />
    </ConfigContext.Provider>
  )
}

export const fixtures: Fixtures = { 'sign-in-own-name': signIn }
export const followsLang = ['sign-in-own-name']
export const pageFixtures = ['sign-in-own-name']
