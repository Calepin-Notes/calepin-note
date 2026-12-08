import { defineComponent, h } from 'vue'

/** Stand-in for a pane component: renders a test id and exposes the given spies. */
export function stubPane(testId: string, exposed: Record<string, unknown>) {
  return defineComponent({
    setup: (_props, { expose }) => {
      expose(exposed)
      return () => h('div', { 'data-testid': testId })
    },
  })
}
