import { combineStyle, type ElementOf, type Ref } from '@corvu-next/utils/dom'
import { Show } from 'solid-js'
import type { JSX, ValidComponent } from '@solidjs/web'
import { Dynamic, type DynamicProps } from '@corvu-next/utils/dynamic'
import { mergeRefs, some } from '@corvu-next/utils/reactivity'
import { dataIf } from '@corvu-next/utils'
import Dismissible from '@corvu-next/dismissible'
import { useInternalDialogContext } from '@src/context'
import { omit } from 'solid-js'

export type DialogContentCorvuProps = {
  /**
   * Whether the dialog content should be forced to render. Useful when using third-party animation libraries.
   * @defaultValue `false`
   */
  forceMount?: boolean
  /**
   * The `id` of the dialog context to use.
   */
  contextId?: string
}

export type DialogContentSharedElementProps<T extends ValidComponent = 'div'> =
  {
    ref: Ref<ElementOf<T>>
    style: string | JSX.CSSProperties
  }

export type DialogContentElementProps = DialogContentSharedElementProps & {
  id: string
  role: 'dialog' | 'alertdialog'
  tabIndex: '-1'
  'aria-describedby': string | undefined
  'aria-labelledby': string | undefined
  'aria-modal': 'true' | 'false'
  'data-closed': '' | undefined
  'data-open': '' | undefined
  'data-corvu-dialog-content': '' | null
}

export type DialogContentProps<T extends ValidComponent = 'div'> =
  DialogContentCorvuProps & Partial<DialogContentSharedElementProps<T>>

/** Content of the dialog. Can be animated.
 *
 * @data `data-corvu-dialog-content` - Present on every dialog content element.
 * @data `data-open` - Present when the dialog is open.
 * @data `data-closed` - Present when the dialog is closed.
 */
const DialogContent = <T extends ValidComponent = 'div'>(
  props: DynamicProps<T, DialogContentProps<T>>,
) => {
  const otherProps = omit(props as DialogContentProps,
    'forceMount',
    'contextId',
    'ref',
    'style',
  )

  const context = useInternalDialogContext(props.contextId)

  // The presence answers "open, or still playing its exit animation" on its
  // own, and it answers it from the phase that can measure the element —
  // one pass after `open` is written. Folding `open` in beside it would run
  // this twice for one write of `open`, the first time against the presence
  // of the pass before.
  const show = () =>
    some(
      () => (props as DialogContentProps).forceMount,
      context.contentPresent,
    )

  return (
    <Dismissible
      element={context.contentRef}
      enabled={context.open()}
      dismissibleId={context.dialogId()}
      onDismiss={() => context.setOpen(false)}
      dismissOnEscapeKeyDown={context.closeOnEscapeKeyDown}
      dismissOnOutsideFocus={context.closeOnOutsideFocus}
      dismissOnOutsidePointer={context.closeOnOutsidePointer}
      outsidePointerStrategy={context.closeOnOutsidePointerStrategy}
      outsidePointerIgnore={() => [context.triggerRef()]}
      noOutsidePointerEvents={context.noOutsidePointerEvents}
      onEscapeKeyDown={context.onEscapeKeyDown}
      onOutsideFocus={context.onOutsideFocus}
      onOutsidePointer={context.onOutsidePointer}
    >
      {(dismissibleProps) => (
        <Show when={show()}>
          <Dynamic<DialogContentElementProps>
            as="div"
            // === SharedElementProps ===
            ref={mergeRefs(context.setContentRef, (props as DialogContentProps).ref)}
            style={combineStyle(
              {
                'pointer-events': dismissibleProps.isLastLayer ? 'auto' : undefined,
              },
              (props as DialogContentProps).style,
            )}
            // === ElementProps ===
            id={context.dialogId()}
            role={context.role()}
            tabIndex="-1"
            aria-describedby={context.descriptionId()}
            aria-labelledby={context.labelId()}
            aria-modal={context.modal() ? 'true' : 'false'}
            data-closed={dataIf(!context.open())}
            data-open={dataIf(context.open())}
            data-corvu-dialog-content=""
            {...otherProps}
          />
        </Show>
      )}
    </Dismissible>
  )
}

export default DialogContent
