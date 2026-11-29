import { omit, Show } from 'solid-js'
import { type ComponentProps, Portal } from '@solidjs/web'
import { some } from '@corvu-next/utils/reactivity'
import { useInternalTooltipContext } from '@src/context'

export type TooltipPortalProps = {
  /**
   * Whether the tooltip portal should be forced to render. Useful when using third-party animation libraries.
   * @defaultValue `false`
   */
  forceMount?: boolean
  /**
   * The `id` of the tooltip context to use.
   */
  contextId?: string
}

/** Portals its children at the end of the body element to ensure that the tooltip always rendered on top. */
const TooltipPortal = (
  props: TooltipPortalProps & ComponentProps<typeof Portal>,
) => {
  const otherProps = omit(props,
    'forceMount',
    'contextId',
  )

  const context = useInternalTooltipContext(props.contextId)

  // Gated on the presence alone: it already means "open, or still playing
  // its exit animation", and it lands one pass after `open` — a fold of the
  // two would run twice for one write of `open`.
  const show = () => some(() => props.forceMount, context.contentPresent)

  return (
    <Show when={show()}>
      <Portal {...otherProps} />
    </Show>
  )
}

export default TooltipPortal
