import { useEffect, useRef } from 'react'
import { onFiles } from '../lib/fileIntake'

/** Receives files pasted or dropped anywhere in the window. */
export function useFileIntake(handler: (files: File[]) => void) {
  const ref = useRef(handler)
  ref.current = handler

  useEffect(() => onFiles(files => ref.current(files)), [])
}
