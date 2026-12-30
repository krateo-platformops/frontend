import type { ReactNode } from 'react'
import { createContext, useState, useContext, useEffect } from 'react'

import { useEvents } from '../../hooks/useEvents'
import type { TableWidgetData } from '../../widgets/Table/Table'

import { type FilterType, matchesFilter } from './filterMatch'

export type { FilterType } from './filterMatch'

type FilterMap = Record<string, FilterType[]>
type TableRow = NonNullable<TableWidgetData['dataSource']>[number]
type FilterableRow = Record<string, unknown> | TableRow

type FiltersContextType = {
  setFilters: (prefix: string, filters: FilterType[]) => void
  getFilteredData: (data: FilterableRow[], prefix: string) => FilterableRow[]
  isWidgetFilteredByProps: (widgetData: unknown, prefix: string) => boolean
  clearFilters: (prefix: string) => void
  getFilters: (prefix: string) => FilterType[]
}

type FilterEvent = {
  setFilters: { prefix: string; filters: FilterType[] }
  clearFilters: { prefix: string }
  setData: { componentId: string; prefix: string; data: unknown[] }
}

const FiltersContext = createContext<FiltersContextType | undefined>(undefined)

const getTableValue = (cell: TableRow[number]): unknown => {
  const { arrayValue, booleanValue, decimalValue, kind, numberValue, resourceRefId, stringValue, type } = cell

  switch (kind) {
    case 'icon':
      return stringValue ?? null

    case 'widget':
      return resourceRefId ?? stringValue ?? null

    case 'jsonSchemaType':
      if (!type) { return null }
      switch (type) {
        case 'string':
          return stringValue ?? null
        case 'number':
        case 'integer':
          // A `number` with a fraction comes as `decimalValue` (#1538).
          return numberValue ?? decimalValue ?? null
        case 'boolean':
          return booleanValue ?? null
        case 'array':
          return arrayValue ?? null
        case 'null':
          return null
        default:
          return null
      }

    default:
      return null
  }
}

const FiltersProvider = ({ children }: { children: ReactNode }) => {
  const [filterMap, setFilterMap] = useState<FilterMap>({})
  const { off, on } = useEvents<FilterEvent>()

  const setFilters = (prefix: string, filters: FilterType[]) => {
    setFilterMap((prev) => ({
      ...prev,
      [prefix]: filters.filter(({ fieldValue }) => fieldValue !== undefined),
    }))
  }

  const getFilters = (prefix: string) => filterMap[prefix]

  const clearFilters = (prefix: string) => {
    setFilterMap((prev) => {
      const { [prefix]: _, ...rest } = prev
      return rest
    })
  }

  useEffect(() => {
    on('setFilters', ({ filters, prefix }) => setFilters(prefix, filters))
    on('clearFilters', ({ prefix }) => clearFilters(prefix))

    return () => {
      off('setFilters', ({ filters, prefix }) => setFilters(prefix, filters))
      off('clearFilters', ({ prefix }) => clearFilters(prefix))
    }
  }, [off, on])

  const getValueByPath = (obj: FilterableRow, path: string): unknown => {
    return path.split('.').reduce<unknown>((acc, part) => (acc as Record<string, unknown>)?.[part], obj)
  }

  const getFilteredData = (data: FilterableRow[], prefix: string): FilterableRow[] => {
    const filters: FilterType[] = (filterMap[prefix]) ?? []

    if (filters.length === 0) { return data }

    return data.filter(row =>
      filters.every(filter =>
        filter.fieldName.some(fieldName => {
          let value: unknown

          if (Array.isArray(row)) {
            const cell = row.find(({ valueKey }) => valueKey === fieldName)
            if (!cell) { return false }
            value = getTableValue(cell)
          } else {
            value = getValueByPath(row, fieldName)
          }

          return matchesFilter(value, filter)
        })
      )
    )
  }

  const isWidgetFilteredByProps = (widgetData: unknown, prefix: string): boolean => {
    if (typeof widgetData !== 'object' || widgetData === null || ('prefix' in widgetData)) {
      return false
    }
    const dataObj = widgetData as Record<string, unknown>
    const filters: FilterType[] = (filterMap[prefix]) ?? []

    if (filters.length === 0) { return false }

    for (const filter of filters) {
      const allFieldsFail = filter.fieldName.every(fieldPath => {
        const value = getValueByPath(dataObj, fieldPath)
        return value === undefined || !matchesFilter(value, filter)
      })

      if (allFieldsFail) {
        // None of the specified properties match the filter → The widget is filtered out by this filter
        return true
      }
    }

    return false
  }

  return (
    <FiltersContext.Provider value={{
      clearFilters,
      getFilteredData,
      getFilters,
      isWidgetFilteredByProps,
      setFilters,
    }}>
      {children}
    </FiltersContext.Provider>
  )
}

export default FiltersProvider

export const useFilter = () => {
  const context = useContext(FiltersContext)
  if (!context) {
    throw new Error('user useFilter into FiltersProvider')
  }
  return context
}
