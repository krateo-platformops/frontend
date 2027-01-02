import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { Spin } from 'antd'
import { useEffect } from 'react'
import { useInView } from 'react-intersection-observer'

import { FontAwesomeIcon } from '../../icons/FontAwesomeIcon'

import styles from './Pagination.module.css'

export const ScrollPagination = ({
  children,
  fetchNextPage,
  hasNextPage,
  isFetchingNextPage,
  isFetchingResourcesRefs,
}: {
  fetchNextPage: () => Promise<unknown> | void
  hasNextPage: boolean
  children: React.ReactNode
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

      {/* The row that watches for the end of the list, and shows the spinner while a FURTHER page loads. With no page left and
          none loading it holds nothing, and as an empty flex item of the card's body it still cost the body's gap
          (8px) under the last entry; so it is drawn only while there is something to watch or to show.
          A new read of what the list already shows is not a further page: it draws nothing here. The spinner it used to
          draw came and went under every list of a page, and pushed down what stands below. */}
      {(hasNextPage || isFetchingNextPage) && (
        <div className={styles.loading} ref={ref}>
          {isFetchingNextPage && <Spin indicator={<FontAwesomeIcon icon={['fas', 'spinner'] as IconProp} spin />} size='large' spinning />}
        </div>
      )}
    </>
  )
}
