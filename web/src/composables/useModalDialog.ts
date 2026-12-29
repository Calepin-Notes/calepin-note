import { onBeforeUnmount, onMounted, watch, type Ref } from 'vue'
import { focusIsLost } from '@/helpers/focus'
import { focusMainIfLost } from '@/helpers/skip_link'

/**
 * Native modal `<dialog>` following an open state: the browser traps the
 * focus inside it and closes it on Escape. Closing it gives the focus back
 * to the control that had it before it opened (the trigger), even when the
 * browser did not (the dialog's content unmounted first, another dialog in
 * between). Without one (the dialog opened by itself, its trigger is gone),
 * the focus goes to the main content rather than nowhere.
 */
export interface ModalDialogOptions {
  /** Whether the dialog should be shown. */
  isOpen: () => boolean
  /** The dialog closed by itself (Escape, a `method="dialog"` form): the state follows. */
  onClosed: () => void
  /** After `showModal`, rendered (focus a field, for instance). */
  onShown?: () => void | Promise<void>
  /**
   * While true, the user cannot dismiss the dialog (Escape, the browser's
   * back gesture): only the open state closes it. For a request whose
   * answer is shown once, and for that answer.
   */
  isLocked?: () => boolean
}

export function useModalDialog(dialog: Ref<HTMLDialogElement | null>, options: ModalDialogOptions) {
  let returnTo: HTMLElement | null = null

  function restoreFocus(): void {
    const target = returnTo
    returnTo = null
    if (target?.isConnected && focusIsLost(document)) target.focus()
    focusMainIfLost()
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

  const isLocked = () => options.isLocked?.() === true

  /** The `cancel` event (Escape): refused while locked. */
  function onCancel(event: Event): void {
    if (isLocked()) event.preventDefault()
  }

  /** The `close` event, whatever closed the dialog. */
  function onClose(): void {
    // A browser may close on a repeated Escape without asking: shown again at once.
    if (isLocked() && options.isOpen()) return void dialog.value?.showModal?.()
    restoreFocus()
    if (options.isOpen()) options.onClosed()
  }

  // After render, so the browser focuses the first field of the content.
  watch(options.isOpen, sync, { flush: 'post' })
  onMounted(() => {
    dialog.value?.addEventListener('close', onClose)
    dialog.value?.addEventListener('cancel', onCancel)
    void sync(options.isOpen())
  })
  onBeforeUnmount(() => {
    dialog.value?.removeEventListener('close', onClose)
    dialog.value?.removeEventListener('cancel', onCancel)
  })
}
