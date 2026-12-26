/**
 * THE ADDRESS GUARD. A widget writes the address's parameters only through `useAddressParams`, which starts from the
 * address as it is at the moment of writing. `setSearchParams` starts from the router's earlier copy, which misses what
 * another part of the page wrote behind the router's back (the Tabs' `?tab=`), so the page jumped back to its first
 * tab when a range, a choice or a search was written.
 *
 *   1. The detector finds a `setSearchParams` taken from `useSearchParams`, or a `useSearchParams` that is bound to a
 *      second name. It is proved on injected code.
 *   2. The whole of src, tests excluded, has none outside the hook itself.
 */
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

const SRC = join(__dirname, '..')

/** The lines of a source that take the writer out of `useSearchParams` (a `[x, y] = useSearchParams()` destructuring with two names). */
export const writersOfTheAddress = (source: string): number[] => source.split('\n').flatMap((line, index) => (/\[[^\]]*,\s*\w+\s*\]\s*=\s*useSearchParams\(/.test(line) || /\bsetSearchParams\b/.test(line) ? [index + 1] : []))

describe('the address guard', () => {
  it('finds a writer taken from useSearchParams, with or without a read beside it', () => {
    expect(writersOfTheAddress('const [params, setParams] = useSearchParams()')).toEqual([1])
    expect(writersOfTheAddress('const [, set] = useSearchParams()')).toEqual([1])
    expect(writersOfTheAddress('x\nsetSearchParams(next)')).toEqual([2])
  })

  it('leaves a read alone', () => {
    expect(writersOfTheAddress('const [searchParams] = useSearchParams()')).toEqual([])
    expect(writersOfTheAddress('const [searchParams] = useSearchParams()\nsearchParams.get("a")')).toEqual([])
  })

  it('has no direct writer anywhere in src, tests aside, but the hook', () => {
    const files = execSync('git ls-files "*.ts" "*.tsx"', { cwd: SRC, encoding: 'utf8' })
      .split('\n').filter((file) => file !== '' && !/\.test\.tsx?$/.test(file) && file !== 'hooks/useAddressParams.ts')
    const offenders = files.flatMap((file) => writersOfTheAddress(readFileSync(join(SRC, file), 'utf8')).map((line) => `${file}:${line}`))
    expect(offenders).toEqual([])
  })
})
