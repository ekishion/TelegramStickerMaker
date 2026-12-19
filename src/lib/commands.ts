export type Command = 'convert-all' | 'upload'

type Handler = () => void

const listeners = new Map<Command, Set<Handler>>()

export function onCommand(command: Command, handler: Handler) {
  const set = listeners.get(command) ?? new Set<Handler>()
  set.add(handler)
  listeners.set(command, set)
  return () => {
    set.delete(handler)
  }
}

export function emitCommand(command: Command) {
  listeners.get(command)?.forEach(handler => handler())
}
