import { onBeforeUnmount, onMounted, watch, type Ref } from 'vue'
import { focusIsLost } from '@/helpers/focus'

/**
 * Native modal `<dialog>` following an open state: the browser traps the
 * focus inside it and closes it on Escape. Closing it gives the focus back
 * to the control that had it before it opened (the trigger), even when the
 * browser did not (the dialog's content unmounted first, another dialog in
 * between).
 */
export interface ModalDialogOptions {
  /** Whether the dialog should be shown. */
  isOpen: () => boolean
  /** The dialog closed by itself (Escape, a `method="dialog"` form): the state follows. */
  onClosed: () => void
  /** After `showModal`, rendered (focus a field, for instance). */
  onShown?: () => void | Promise<void>
}

export function useModalDialog(dialog: Ref<HTMLDialogElement | null>, options: ModalDialogOptions) {
  let returnTo: HTMLElement | null = null

  function restoreFocus(): void {
    const target = returnTo
    returnTo = null
    if (target?.isConnected && focusIsLost(document)) target.focus()
  }

  async function show(element: HTMLDialogElement): Promise<void> {
    const active = document.activeElement
    returnTo = active instanceof HTMLElement && active !== document.body ? active : null
    element.showModal?.()
    await options.onShown?.()
  }

  async function sync(isOpen: boolean): Promise<void> {
    const element = dialog.value
    if (!element) return
    if (isOpen && !element.open) return show(element)
    if (!isOpen && element.open) element.close()
  }

  /** The `close` event, whatever closed the dialog. */
  function onClose(): void {
    restoreFocus()
    if (options.isOpen()) options.onClosed()
  }

  // After render, so the browser focuses the first field of the content.
  watch(options.isOpen, sync, { flush: 'post' })
  onMounted(() => {
    dialog.value?.addEventListener('close', onClose)
    void sync(options.isOpen())
  })
  onBeforeUnmount(() => dialog.value?.removeEventListener('close', onClose))
}
