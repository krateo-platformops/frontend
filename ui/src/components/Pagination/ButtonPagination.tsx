import { Button } from 'antd'

import { useTranslation } from '../../i18n'

export const ButtonPagination = ({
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
  const { t } = useTranslation()
  return (
    <>
      {children}

      <div>
        {hasNextPage && (
          <Button disabled={isFetchingNextPage || isFetchingResourcesRefs} onClick={() => { void fetchNextPage() }}>
            {t('app.common.pagination.load-more')}
          </Button>
        )}
      </div>
    </>
  )
}
