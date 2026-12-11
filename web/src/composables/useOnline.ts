import { onScopeDispose, ref, type Ref } from 'vue'

/**
 * Whether the device says it is online (`navigator.onLine`), kept up to
 * date while the calling scope lives. For screens that need the server
 * (creating a token): the notes themselves never wait for the network.
 */
export function useOnline(): Ref<boolean> {
  const online = ref(navigator.onLine)
  const update = () => {
    online.value = navigator.onLine
  }
  window.addEventListener('online', update)
  window.addEventListener('offline', update)
  onScopeDispose(() => {
    window.removeEventListener('online', update)
    window.removeEventListener('offline', update)
  })
  return online
}
