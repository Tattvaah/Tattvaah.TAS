import { useEffect } from 'react'

/** Sets the document title so screen readers and browser history are meaningful. */
export function useDocumentTitle(title: string): void {
  useEffect(() => {
    const previous = document.title
    document.title = `${title} · TAS One Role`
    return () => {
      document.title = previous
    }
  }, [title])
}
