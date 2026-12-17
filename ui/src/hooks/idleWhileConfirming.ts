import type { ActionContext } from './useHandleActions'

/**
 * The loading state (a Button's spinner) belongs to a request that is RUNNING. The confirmation dialog is a person deciding:
 * nothing runs, so while it is open the control reads idle, and it starts loading only when the person confirms (Cancel
 * leaves it idle). An action with no confirmation never reaches `confirm`, so it raises the state at the click as before.
 */
export const idleWhileConfirming = (ctx: ActionContext, displaysLoading: boolean): ActionContext => (
  displaysLoading
    ? {
      ...ctx,
      confirm: async (...args) => {
        ctx.setLoading(false)
        const confirmed = await ctx.confirm(...args)
        if (confirmed) { ctx.setLoading(true) }
        return confirmed
      },
    }
    : ctx
)
