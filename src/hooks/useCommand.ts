import { useEffect, useRef } from 'react'
import { onCommand, type Command } from '../lib/commands'

/** Subscribes to a global keyboard-triggered command while keeping the latest handler. */
export function useCommand(command: Command, handler: () => void) {
  const ref = useRef(handler)
  ref.current = handler

  useEffect(() => onCommand(command, () => ref.current()), [command])
}
