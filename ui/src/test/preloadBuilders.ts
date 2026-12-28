import { preloadBuilderHost } from '../builders/host/builderRoutes'
import { preloadBuilderSlots } from '../builders/pluginRegistry'

/** The Builder host and the slots' drawing code are fetched on a Builder's page; a test that reads one right after mounting waits for them first. */
export const preloadBuilders = async (): Promise<void> => { await Promise.all([preloadBuilderHost(), preloadBuilderSlots()]) }
