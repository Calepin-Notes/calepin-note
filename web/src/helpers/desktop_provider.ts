/**
 * Desktop app (issue #205): the native side sends the AI assistant's calls
 * only under the base address the SPA declared
 * (desktop/src-tauri/src/provider_api.rs, `set_assistant_provider`). The
 * assistant store declares it when the settings load or change; a call
 * waits for the declaration of its own base first.
 */

/** The app's command (declared in desktop/src-tauri/build.rs). */
export const SET_ASSISTANT_PROVIDER_COMMAND = 'set_assistant_provider'

/** Sends a base address to the native side (`''`: none). */
export type SendProviderBase = (base: string) => Promise<unknown>

/** Declares a base address; resolves once the native side has it, never rejects. */
export type DeclareProvider = (base: string) => Promise<void>

/**
 * A declarer that sends each base once while it stays the same: the
 * settings and every call share the same pending declaration. A refused
 * one (a base the native side rejects) is sent again next time; the call
 * that follows then fails on the native side, as a network error would.
 */
export function providerDeclarer(send: SendProviderBase): DeclareProvider {
  let last: { base: string; done: Promise<void> } | null = null
  return (base) => {
    if (last?.base === base) return last.done
    const current = {
      base,
      done: send(base).then(
        () => undefined,
        () => {
          if (last === current) last = null
        }
      ),
    }
    last = current
    return current.done
  }
}

/** The Tauri command, loaded on demand: the web bundle never runs Tauri code. */
async function sendToNative(base: string): Promise<unknown> {
  const { invoke } = await import('@tauri-apps/api/core')
  return invoke(SET_ASSISTANT_PROVIDER_COMMAND, { base })
}

/** The declarer of this window, shared by the store and the calls. */
export const declareAssistantProvider: DeclareProvider = providerDeclarer(sendToNative)
