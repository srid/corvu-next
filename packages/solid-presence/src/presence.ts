import { access, type MaybeAccessor } from '@corvu-next/utils/reactivity'
import { type Accessor, createEffect, createSignal, untrack } from 'solid-js'

/** Whether the element is in the DOM, and why: `hiding` is present, with an
 *  exit animation still playing. */
type PresenceState = 'present' | 'hiding' | 'hidden'

/**
 * Manages the presence of an element in the DOM while being aware of pending animations.
 *
 * @param props.show - Whether the presence is showing.
 * @param props.element - The element which animations should be tracked.
 * @param props.onStateChange - Callback fired when the presence state changes.
 * @returns ```typescript
 * {
 *   present: Accessor<boolean>
 * }
 * ```
 */
const createPresence = (props: {
  show: MaybeAccessor<boolean>
  element: MaybeAccessor<HTMLElement | null>
  onStateChange?: (state: PresenceState) => void
}): {
  present: Accessor<boolean>
  state: Accessor<PresenceState>
} => {
  /** The element the presence follows, as a plain reference: the measurement
   *  below runs in an apply phase, where reading the prop would be an
   *  untracked read. The effect that follows the prop keeps it, and is
   *  created first so that an element arriving in the same flush is already
   *  here when the measurement runs. */
  let currentElement: HTMLElement | null = null

  /** The animation the element last started playing, from its own
   *  `animationstart` event: plain state, because a DOM event is not a
   *  reactive source, and the only reader is the measurement below, at the
   *  one moment `show` turns off. */
  let startedAnimationName = 'none'

  /** The state, and the plain copy every writer decides from — reading the
   *  signal in an apply phase or in an event listener would be an untracked
   *  read, and both writers below keep the two in step. The initial read of
   *  `show` is the seed, not a dependency: the effect is what follows it. */
  let state: PresenceState = untrack(() => access(props.show))
    ? 'present'
    : 'hidden'
  const [presentState, setPresentState] = createSignal<PresenceState>(state)

  /** The one way the state moves. The state a presence is already in is not
   *  a change, so the consumer hears about changes only — the state it was
   *  created in included. */
  const changeState = (next: PresenceState) => {
    if (next === state) return
    state = next
    setPresentState(next)
    props.onStateChange?.(next)
  }

  // The element's own animation events: `animationstart` records what is
  // playing, and the end of an exit animation ends the hiding.
  createEffect(
    () => access(props.element),
    (element) => {
      currentElement = element
      if (!element) return

      const handleAnimationStart = (event: AnimationEvent) => {
        if (event.target === element) {
          startedAnimationName = getComputedStyle(element).animationName
        }
      }

      const handleAnimationEnd = (event: AnimationEvent) => {
        if (
          event.target === element &&
          state === 'hiding' &&
          getComputedStyle(element).animationName.includes(event.animationName)
        ) {
          changeState('hidden')
        }
      }

      element.addEventListener('animationstart', handleAnimationStart)
      element.addEventListener('animationcancel', handleAnimationEnd)
      element.addEventListener('animationend', handleAnimationEnd)

      return () => {
        element.removeEventListener('animationstart', handleAnimationStart)
        element.removeEventListener('animationcancel', handleAnimationEnd)
        element.removeEventListener('animationend', handleAnimationEnd)
      }
    },
  )

  /**
   * `show` decides the state in every case but one: turning it off while the
   * element has an exit animation to play keeps the element present, as
   * `hiding`, until that animation ends.
   *
   * Which animation the element has to play is a MEASUREMENT of its computed
   * style, and an exit animation is declared for the state the element is
   * moving to — `[data-closed]`, a closed class — so the measurement is only
   * true once this flush's DOM writes have landed. That is why it sits in an
   * apply phase: a derivation of `show` runs before the attributes it would
   * have to read, which the same flush writes, so it samples the element as
   * it still looks — no exit animation yet — and unmounts it before the
   * animation ever starts.
   */
  createEffect(
    () => access(props.show),
    (show) => {
      if (show) {
        // The animation an exit animation is told apart from is the one that
        // starts while the element is open; the last exit animation is not
        // it.
        startedAnimationName = 'none'
        changeState('present')
        return
      }
      if (state === 'hidden') return

      const element = currentElement
      const styles = element === null ? null : getComputedStyle(element)
      const animationName = styles?.animationName ?? 'none'
      if (
        animationName === 'none' ||
        styles?.display === 'none' ||
        // An exit animation is one the element has not started playing yet:
        // the name it carries now differs from the one that last started.
        animationName === startedAnimationName
      ) {
        changeState('hidden')
        return
      }
      changeState('hiding')
    },
  )

  return {
    present: () => presentState() === 'present' || presentState() === 'hiding',
    state: presentState,
  }
}

export default createPresence
