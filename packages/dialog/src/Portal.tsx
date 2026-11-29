import { omit, Show } from 'solid-js'
import { type ComponentProps, Portal } from '@solidjs/web'
import { some } from '@corvu-next/utils/reactivity'
import { useInternalDialogContext } from '@src/context'

export type DialogPortalProps = {
  /**
   * Whether the dialog portal should be forced to render. Useful when using third-party animation libraries.
   * @defaultValue `false`
   */
  forceMount?: boolean
  /**
   * The `id` of the dialog context to use.
   */
  contextId?: string
}

/** Portals its children at the end of the body element to ensure that the dialog always rendered on top. */
const DialogPortal = (
  props: DialogPortalProps & ComponentProps<typeof Portal>,
) => {
  const otherProps = omit(props,
    'forceMount',
    'contextId',
  )

  const context = useInternalDialogContext(props.contextId)

  // Gated on the presences alone: each already means "open, or still
  // playing its exit animation", and they land one pass after `open` — a
  // fold of the two would run twice for one write of `open`.
  const show = () =>
    some(
      () => props.forceMount,
      context.contentPresent,
      context.overlayPresent,
    )

  return (
    <Show when={show()}>
      <Portal {...otherProps} />
    </Show>
  )
}

export default DialogPortal
