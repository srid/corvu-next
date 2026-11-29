import { access, type MaybeAccessor } from '@corvu-next/utils/reactivity'
import {
  type Accessor,
  createEffect,
  createMemo,
  createSignal,
  untrack,
} from 'solid-js'

/** Whether the element is in the DOM, and why: `hiding` is present, with an
 *  exit animation still to play or playing. */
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
   *  created first, so an element arriving in the same flush is already here
   *  when the measurement runs. */
  let currentElement: HTMLElement | null = null

  /** The animation the element last started playing, from its own
   *  `animationstart` event: plain state, because a DOM event is not a
   *  reactive source, and the only reader is the measurement below, at the
   *  one moment `show` turns off. */
  let startedAnimationName = 'none'

  /**
   * The state, DERIVED from `show` for everything `show` decides.
   *
   * `show` on is `present`, in the flush it is written in: an effect writing
   * that made every reader folding `show` with the presence run twice for
   * one open, the first time against the presence of the pass before.
   *
   * `show` off leaves one question — whether the element has an exit
   * animation to play — and the element stays mounted as `hiding` while it
   * is answered. The answer is a measurement, and the measurement is the
   * effect below; writes to this signal hold until `show` changes again,
   * which is what lets `hidden` land on top of `hiding`.
   */
  const [presentState, setPresentState] = createSignal<PresenceState>(
    (prev): PresenceState => {
      if (access(props.show)) return 'present'
      if (prev === undefined || prev === 'hidden') return 'hidden'
      return 'hiding'
    },
    { name: 'createPresence.presentState' },
  )

  /** The state the consumer has been told about. The state a presence is
   *  created in is not a change, so it is seeded here and never announced. */
  let announcedState = untrack(presentState)

  createEffect(presentState, (next) => {
    if (next === announcedState) return
    announcedState = next
    props.onStateChange?.(next)
  })

  // The element's own animation events: `animationstart` records what is
  // playing, and the end of an exit animation ends the hiding. A listener is
  // not a tracking scope and not a strict-read window, so it reads the state
  // it decides from directly.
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
          presentState() === 'hiding' &&
          getComputedStyle(element).animationName.includes(event.animationName)
        ) {
          // The next close tells its exit animation apart from the animation
          // that played while the element was open, and this one is over.
          startedAnimationName = 'none'
          setPresentState('hidden')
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
   * The one thing `show` cannot decide: whether the closing element has an
   * exit animation to play. That is a MEASUREMENT of its computed style, and
   * an exit animation is declared for the state the element is moving to —
   * `[data-closed]`, a closed class — so the measurement is only true once
   * this flush's DOM writes have landed. That is why it sits in an apply
   * phase: a derivation of `show` runs before the attributes it would have
   * to read, which the same flush writes, so it samples the element as it
   * still looks — no exit animation yet — and unmounts it before the
   * animation ever starts.
   *
   * Which pass measures is DERIVED, by a pure fold of `show` that counts the
   * closes: the measurement runs once per close and never for an open, and
   * no copy of the state has to be kept outside the graph to tell the two
   * apart.
   */
  const edge = createMemo((prev?: { shown: boolean; closes: number }) => {
    const shown = access(props.show)
    return {
      shown,
      closes: (prev?.closes ?? 0) + (prev?.shown === true && !shown ? 1 : 0),
    }
  })
  const closes = createMemo(() => edge().closes)

  createEffect(
    closes,
    () => {
      const element = currentElement
      if (element !== null) {
        const styles = getComputedStyle(element)
        const animationName = styles.animationName
        if (
          animationName !== 'none' &&
          styles.display !== 'none' &&
          // An exit animation is one the element has not started playing
          // yet: the name it carries now differs from the one that last
          // started. Until it ends the element stays `hiding`, and
          // `animationend` / `animationcancel` end the hiding.
          animationName !== startedAnimationName
        ) {
          return
        }
      }
      // No element to animate, or nothing for it to play: the close is over.
      startedAnimationName = 'none'
      setPresentState('hidden')
    },
    { defer: true, name: 'createPresence.exit' },
  )

  return {
    present: () => presentState() === 'present' || presentState() === 'hiding',
    state: presentState,
  }
}

export default createPresence
