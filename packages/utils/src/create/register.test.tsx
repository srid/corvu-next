import { describe, expect, test } from 'vitest'
import { createSignal, flush, onSettled, Show } from 'solid-js'
import createRegister from '@src/create/register'
import { render } from '@solidjs/web'

describe('createRegister', () => {
  /**
   * The shape every caller has: a component that describes something —
   * a label, a description, a trigger — registers its id once the render has
   * settled, and gives it back when it unmounts. The settle phase is where
   * the write belongs; a component body is the one scope that refuses one,
   * which is why the signal behind this carries no `ownedWrite`.
   */
  test('a component registers its value from the settle and gives it back', () => {
    const [mounted, setMounted] = createSignal(false)
    let labelId!: () => string | undefined

    const container = document.createElement('div')
    document.body.appendChild(container)
    const dispose = render(() => {
      const [id, register, unregister] = createRegister({
        value: () => 'label-1',
      })
      labelId = id
      const Label = () => {
        onSettled(() => {
          register()
          return () => unregister()
        })
        return <h2>Title</h2>
      }
      return (
        <Show when={mounted()}>
          <Label />
        </Show>
      )
    }, container)
    flush()

    // Nothing has registered, so the value is not handed out.
    expect(labelId()).toBeUndefined()

    setMounted(true)
    flush()
    expect(labelId()).toBe('label-1')

    setMounted(false)
    flush()
    expect(labelId()).toBeUndefined()

    dispose()
    container.remove()
  })
})
