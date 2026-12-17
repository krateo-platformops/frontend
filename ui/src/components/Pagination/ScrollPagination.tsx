import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Spin } from 'antd'
import { useEffect } from 'react'
import { useInView } from 'react-intersection-observer'

import styles from './Pagination.module.css'

export const ScrollPagination = ({
  children,
  fetchNextPage,
  hasNextPage,
  isFetching,
  isFetchingNextPage,
  isFetchingResourcesRefs,
}: {
  fetchNextPage: () => Promise<unknown> | void
  hasNextPage: boolean
  children: React.ReactNode
  isFetching: boolean
  isFetchingNextPage: boolean
  isFetchingResourcesRefs: boolean
}) => {
  const { inView, ref } = useInView()

  useEffect(() => {
    if (inView && hasNextPage && !isFetchingNextPage && !isFetchingResourcesRefs) {
      void fetchNextPage()
    }
  }, [fetchNextPage, hasNextPage, inView, isFetchingNextPage, isFetchingResourcesRefs])

  return (
    <>
      {children}

      {/* The row that watches for the end of the list, and shows the spinner while a page loads. With no page left and
          nothing loading it holds nothing, and as an empty flex item of the card's body it still cost the body's gap
          (8px) under the last entry; so it is drawn only while there is something to watch or to show. */}
      {(hasNextPage || isFetching) && (
        <div className={styles.loading} ref={ref}>
          {isFetching && <Spin indicator={<FontAwesomeIcon icon={['fas', 'spinner'] as IconProp} spin />} size='large' spinning />}
        </div>
      )}
    </>
  )
}
