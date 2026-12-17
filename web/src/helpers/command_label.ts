import type { CommandInfo } from '@/commands/types'

/** The label of a command: a plugin's own text, or the app's translated one. */
export function commandLabel(
  command: Pick<CommandInfo, 'label' | 'text'>,
  t: (key: string) => string
): string {
  return command.text ?? t(command.label)
}
