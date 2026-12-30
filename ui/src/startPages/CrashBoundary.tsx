import { Component, type ReactNode } from 'react'

import { CrashPage } from './CrashPage'

/** What stands around the whole program: an error outside the pages (the router's own boundary sees only them) used to leave an empty screen. */
export class CrashBoundary extends Component<{ children: ReactNode }, { broke: { error: unknown } | null }> {
  state: { broke: { error: unknown } | null } = { broke: null }

  static getDerivedStateFromError(error: unknown) {
    return { broke: { error } }
  }

  render() {
    return this.state.broke ? <CrashPage error={this.state.broke.error} outside /> : this.props.children
  }
}
