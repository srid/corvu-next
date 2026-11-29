import { type Context, createContext, useContext } from 'solid-js'

const keyedContexts = new Map<string, Context<unknown>>()

/**
 * Creates a keyed context that can be obtained and used with `getKeyedContext` and `useKeyedContext`.
 *
 * @param key - The key of the context.
 * @param defaultValue - The default value of the context.
 * @returns ```typescript
 * Context<T | null>
 * ```
 */
const createKeyedContext = <T>(key: string, defaultValue?: T) => {
  if (keyedContexts.has(key)) {
    return keyedContexts.get(key) as Context<T | null>
  }
  // `null`, never `undefined`: a context whose default is `undefined` is
  // default-less in Solid 2, and `useContext` throws `ContextNotFoundError`
  // outside a provider instead of answering. Every caller here is written
  // for the optional form — they check the value and throw the error that
  // says which Root to wrap the component in, which an `undefined` default
  // makes unreachable.
  const keyedContext = createContext<T | null>(defaultValue ?? null)
  keyedContexts.set(key, keyedContext as Context<unknown>)
  return keyedContext
}

/**
 * Gets a keyed context created with `createKeyedContext`.
 *
 * @param key - The key of the context.
 * @returns ```typescript
 * Context<T | null> | undefined
 * ```
 */
const getKeyedContext = <T>(key: string) => {
  const keyedContext = keyedContexts.get(key)
  return keyedContext as Context<T | null> | undefined
}

/**
 * Use a keyed context created with `createKeyedContext` to receive a scoped state from a parent's Context.Provider.
 *
 * @param key - The key of the context.
 * @returns ```typescript
 * T | null
 * ```
 * `null` both when no context was created for the key and when no provider
 * for it is an ancestor.
 */
const useKeyedContext = <T>(key: string) => {
  const keyedContext = keyedContexts.get(key)
  if (!keyedContext) return null
  return useContext(keyedContext) as T | null
}

export { createKeyedContext, getKeyedContext, useKeyedContext }
