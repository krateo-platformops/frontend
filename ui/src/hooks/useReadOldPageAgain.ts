import { type InfiniteData, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import type { Widget } from '../types/Widget'

/**
 * A page of a list that is shown AGAIN from the cache with an answer that may be out of date (`mayBeOld`, ./widgetRequest) is read once.
 * The live refresh follows the page read last, so nothing else would end what is said about this one. Its new answer decides. Any other
 * page is left as it is: one whose answer says nothing of the kind, and one that is itself the page read last.
 */
export const useReadOldPageAgain = (widgetId: string, serverPage: number | undefined, refetch: (options: { cancelRefetch: boolean }) => Promise<unknown>): void => {
  const queryClient = useQueryClient()
  useEffect(() => {
    if (serverPage === undefined) { return }
    const pages = queryClient.getQueryCache().findAll({ queryKey: JSON.parse(widgetId) as unknown[] })
    const shown = pages.find((query) => query.queryKey.at(-1) === serverPage)
    const answer = (shown?.state.data as InfiniteData<Widget> | undefined)?.pages.at(-1)
    if (!shown || !answer?.mayBeOld) { return }
    if (!pages.some((query) => query.state.dataUpdatedAt > shown.state.dataUpdatedAt)) { return }
    // Joins a read that is already under way instead of making a second one.
    void refetch({ cancelRefetch: false })
  }, [queryClient, refetch, serverPage, widgetId])
}
