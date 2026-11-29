import { afterEach, describe, expect, test, vi } from 'vitest'
import {
  createEffect,
  createMemo,
  createRoot,
  createSignal,
  flush,
  Show,
} from 'solid-js'
import createPresence from '@src/presence'
import { render } from '@solidjs/web'
import { takeDiagnostics } from '../../../vitest.setup'

let dispose: (() => void) | null = null
let element: HTMLElement | null = null
let sheet: HTMLStyleElement | null = null

const mountPresence = (show: () => boolean) =>
  createRoot((disposeRoot) => {
    dispose = disposeRoot
    element = document.createElement('div')
    document.body.appendChild(element)
    return createPresence({ show, element: () => element })
  })

afterEach(() => {
  dispose?.()
  element?.remove()
  sheet?.remove()
  dispose = null
  element = null
  sheet = null
})

describe('createPresence', () => {
  /**
   * The case every consumer has: the element is mounted closed and shown
   * later. The effect's compute depends on the element's styles as well as
   * on `show`, and the element ref commits in the same flush as `show`
   * flips, so a compute that ran twice before the apply used to leave the
   * state at `hidden` — with everything gated on it, a dialog's scroll lock
   * most visibly, never engaging.
   */
  test('showing after the mount makes it present', () => {
    const onStateChange = vi.fn()
    const [show, setShow] = createSignal(false)
    const { present, state } = createRoot((disposeRoot) => {
      dispose = disposeRoot
      element = document.createElement('div')
      document.body.appendChild(element)
      return createPresence({ show, element: () => element, onStateChange })
    })

    expect(present()).toBe(false)
    expect(state()).toBe('hidden')

    setShow(true)
    flush()

    expect(state()).toBe('present')
    expect(present()).toBe(true)
    expect(onStateChange).toHaveBeenLastCalledWith('present')
  })

  test('a presence mounted shown is present from the start', () => {
    const { present, state } = mountPresence(() => true)

    expect(state()).toBe('present')
    expect(present()).toBe(true)
  })

  test('hiding with no animation to run hides it at once', () => {
    const [show, setShow] = createSignal(true)
    const { present, state } = mountPresence(show)
    element!.style.animationName = 'none'

    expect(present()).toBe(true)

    setShow(false)
    flush()

    // The element says it has no animation, so there is nothing to wait for.
    expect(state()).toBe('hidden')
    expect(present()).toBe(false)

    // What the measurement costs, and all it costs: the state the element
    // is closing into is measured after the close has rendered, so a reader
    // of the presence ran once in the flush `show` changed and once after
    // the measurement landed. Solid grades it `info` — the cost of
    // measuring — and the announcing effect is the reader here.
    expect(takeDiagnostics()).toEqual([
      '[info] EFFECT_RELAY_TEAR createPresence.exit wrote createPresence.presentState',
    ])
  })

  test('showing, hiding and showing again is followed every time', () => {
    const [show, setShow] = createSignal(false)
    const { state } = mountPresence(show)
    element!.style.animationName = 'fade'

    setShow(true)
    flush()
    expect(state()).toBe('present')

    setShow(false)
    flush()
    // An element with an animation to run goes through `hiding`, and counts
    // as present while it does.
    expect(state()).toBe('hiding')

    setShow(true)
    flush()
    expect(state()).toBe('present')
  })

  /**
   * The shape a dialog has: the element is rendered when `show` turns on, so
   * its ref commits in the same flush as `show` flips. The effect's compute
   * reads both, so it runs again for the element after it has run for
   * `show`, and only the last result reaches the apply phase. Deriving "what
   * `show` was before" from the previous compute result lost the edge there,
   * and the presence stayed `hidden` — with everything gated on it, a
   * dialog's scroll lock most visibly, never engaging.
   */
  test('an element rendered with the show still makes it present', () => {
    const [show, setShow] = createSignal(false)
    const [shownElement, setShownElement] = createSignal<HTMLElement | null>(
      null,
    )
    let present!: () => boolean
    let state!: () => 'present' | 'hiding' | 'hidden'

    const container = document.createElement('div')
    document.body.appendChild(container)
    dispose = render(
      () => {
        const presence = createPresence({ show, element: shownElement })
        present = presence.present
        state = presence.state
        return (
          <Show when={show()}>
            <div ref={setShownElement}>content</div>
          </Show>
        )
      },
      container,
    )
    flush()

    expect(state()).toBe('hidden')

    setShow(true)
    flush()

    expect(state()).toBe('present')
    expect(present()).toBe(true)

    container.remove()
  })

  /**
   * The presence is derived from `show`, not written to by an effect: an
   * effect that wrote it made every reader run twice for one write of
   * `show` — once against the presence of the frame before, once after the
   * write landed — so `<Show when={present()}>` painted a frame of the old
   * presence under the new `show`.
   */
  test('a reader of the presence runs once for one write of show', () => {
    const [show, setShow] = createSignal(false)
    let runs = 0

    const { present, visible } = createRoot((disposeRoot) => {
      dispose = disposeRoot
      element = document.createElement('div')
      document.body.appendChild(element)
      const presence = createPresence({ show, element: () => element })
      const visible = createMemo(() => {
        runs++
        return presence.present()
      })
      return { present: presence.present, visible }
    })

    expect(visible()).toBe(false)
    const runsAfterMount = runs

    setShow(true)
    flush()

    expect(visible()).toBe(true)
    expect(present()).toBe(true)
    expect(runs).toBe(runsAfterMount + 1)
  })

  /**
   * Opening needs no measurement: `show` on IS present, so a reader folding
   * the two answers once, in the flush `show` was written in. An effect
   * writing the presence instead put the presence one pass behind `show`,
   * and this reader ran twice for every open — the frame between them
   * showing an open presence that was not there yet.
   */
  test('an open reaches a reader folding show and the presence in one pass', () => {
    const [show, setShow] = createSignal(false)
    const seen: string[] = []

    createRoot((disposeRoot) => {
      dispose = disposeRoot
      element = document.createElement('div')
      element.style.animationName = 'none'
      document.body.appendChild(element)
      const presence = createPresence({ show, element: () => element })
      createEffect(
        () => `${show()}/${presence.present()}`,
        (pair) => {
          seen.push(pair)
        },
      )
    })
    flush()
    expect(seen).toEqual(['false/false'])

    for (let open = 0; open < 3; open++) {
      setShow(true)
      flush()
      expect(seen.at(-1)).toBe('true/true')
      expect(takeDiagnostics()).toEqual([])

      // And the close, which does measure: the element says it has no exit
      // animation, so the reader runs once on `hiding` and once on the
      // measurement — Solid's `info`, the cost of measuring, named for the
      // effect that measures. Nothing on the repeats beyond that one.
      setShow(false)
      flush()
      expect(seen.at(-1)).toBe('false/false')
      expect(takeDiagnostics()).toEqual(
        open === 0
          ? ['[info] EFFECT_RELAY_TEAR createPresence.exit wrote createPresence.presentState']
          : [],
      )
    }

    // Three opens, and every one of them one pass: three `true/true`.
    expect(seen.filter((pair) => pair === 'true/true')).toHaveLength(3)
  })

  /**
   * What the measurement exists for: the exit animation is declared for the
   * CLOSED element (`[data-closed]`, the shape every corvu content has), and
   * the attribute that closes it is written in the same flush as `show`
   * turns off. A decision taken before that write samples the element as it
   * still looks — open, with no animation — and unmounts it before its exit
   * animation can start.
   */
  test('an exit animation declared on the closed element is waited for', () => {
    sheet = document.createElement('style')
    sheet.textContent =
      '.panel { animation-name: none; } .panel[data-closed] { animation-name: fade-out; animation-duration: 200ms; }'
    document.head.appendChild(sheet)

    const onStateChange = vi.fn()
    const [show, setShow] = createSignal(true)
    const [panel, setPanel] = createSignal<HTMLElement | null>(null)
    let state!: () => 'present' | 'hiding' | 'hidden'

    const container = document.createElement('div')
    document.body.appendChild(container)
    dispose = render(() => {
      const presence = createPresence({
        show,
        element: panel,
        onStateChange,
      })
      state = presence.state
      return (
        <div
          class="panel"
          ref={setPanel}
          data-open={show() ? '' : undefined}
          data-closed={show() ? undefined : ''}
        />
      )
    }, container)
    flush()

    expect(state()).toBe('present')

    setShow(false)
    flush()

    // The element carries `data-closed` now, so the animation it has to play
    // is the exit animation: it stays present until that animation ends.
    expect(state()).toBe('hiding')
    expect(onStateChange).toHaveBeenLastCalledWith('hiding')

    panel()!.dispatchEvent(
      new AnimationEvent('animationend', { animationName: 'fade-out' }),
    )
    flush()

    expect(state()).toBe('hidden')
    expect(onStateChange).toHaveBeenLastCalledWith('hidden')

    container.remove()
  })

  /**
   * A consumer that renders no element at all — a `Dialog.Root` without an
   * overlay — still closes. There is no element to carry an exit animation,
   * so there is nothing to wait for: the close reaches `hidden` instead of
   * latching at `hiding` for the life of the primitive.
   */
  test('a presence with no element closes to hidden', () => {
    const [show, setShow] = createSignal(true)
    const onStateChange = vi.fn()

    const { present, state } = createRoot((disposeRoot) => {
      dispose = disposeRoot
      return createPresence({ show, element: () => null, onStateChange })
    })

    expect(state()).toBe('present')

    setShow(false)
    flush()

    expect(state()).toBe('hidden')
    expect(present()).toBe(false)
    expect(onStateChange).toHaveBeenLastCalledWith('hidden')
    expect(takeDiagnostics()).toEqual([
      '[info] EFFECT_RELAY_TEAR createPresence.exit wrote createPresence.presentState',
    ])
  })
})
