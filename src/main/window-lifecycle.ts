export function shouldKeepWindowInTray(isQuitting: boolean, closeToTray: boolean): boolean {
  return closeToTray && !isQuitting
}

interface VisibilityWindow {
  isVisible(): boolean
  isMinimized(): boolean
  isDestroyed(): boolean
  on(event: string, listener: () => void): unknown
  removeListener(event: string, listener: () => void): unknown
}

/** Some macOS show/hide transitions change native state without an event. */
export function observeWindowVisibility(window: VisibilityWindow, publish: (visible: boolean) => void): () => void {
  let previous: boolean | undefined
  let stopped = false
  const events = ['show', 'hide', 'minimize', 'restore']
  const check = (): void => {
    if (stopped) return
    if (window.isDestroyed()) { stop(); return }
    const visible = window.isVisible() && !window.isMinimized()
    if (visible !== previous) { previous = visible; publish(visible) }
  }
  // This reads two native flags, never system/process metrics. IPC is sent only
  // on a change; the Renderer then stops or resumes its sampling timer.
  const timer = setInterval(check, 1_000)
  timer.unref()
  const stop = (): void => {
    stopped = true
    clearInterval(timer)
    for (const event of events) window.removeListener(event, check)
  }
  for (const event of events) window.on(event, check)
  check()
  return stop
}
