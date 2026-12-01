import { useEffect, useState } from 'react'

export function useWindowVisible(): boolean {
  const [documentVisible, setDocumentVisible] = useState(!document.hidden)
  const [nativeVisible, setNativeVisible] = useState(true)
  useEffect(() => {
    const update = (): void => setDocumentVisible(!document.hidden)
    document.addEventListener('visibilitychange', update)
    let disposed = false, receivedEvent = false
    const stop = window.diskCollie?.onWindowVisibility(visible => { receivedEvent = true; setNativeVisible(visible) })
    void window.diskCollie?.getWindowVisibility().then(visible => {
      if (!disposed && !receivedEvent) setNativeVisible(visible)
    }).catch(() => undefined)
    return () => { disposed = true; stop?.(); document.removeEventListener('visibilitychange', update) }
  }, [])
  return documentVisible && nativeVisible
}
