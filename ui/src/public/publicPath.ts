/**
 * Whether a path is in the public space, which no shell route (nav or Builder) may take. Its own module so that
 * components PublicPage renders (WidgetStates) can ask it without importing PublicPage back.
 */
export const isPublicPath = (path: string | undefined): boolean => !!path && (path === '/public' || path.startsWith('/public/'))
