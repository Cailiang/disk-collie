import { EventEmitter } from 'node:events'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { observeWindowVisibility, shouldKeepWindowInTray } from './window-lifecycle'

afterEach(() => vi.useRealTimers())

describe('window lifecycle', () => {
  it('keeps an ordinary close in the tray when enabled', () => {
    expect(shouldKeepWindowInTray(false, true)).toBe(true)
  })

  it('allows updater shutdown to close the window even when tray mode is enabled', () => {
    expect(shouldKeepWindowInTray(true, true)).toBe(false)
  })

  it('recovers from missing native visibility events without repeatedly publishing unchanged state', () => {
    vi.useFakeTimers()
    let visible = true, minimized = false
    const window = Object.assign(new EventEmitter(), { isVisible: () => visible, isMinimized: () => minimized, isDestroyed: () => false })
    const publish = vi.fn(), stop = observeWindowVisibility(window, publish)
    visible = false
    vi.advanceTimersByTime(1000)
    vi.advanceTimersByTime(5000)
    expect(publish.mock.calls).toEqual([[true], [false]])
    visible = true
    vi.advanceTimersByTime(1000)
    minimized = true; window.emit('minimize')
    minimized = false; window.emit('restore')
    expect(publish.mock.calls).toEqual([[true], [false], [true], [false], [true]])
    stop(); visible = false; vi.advanceTimersByTime(5000); window.emit('hide')
    expect(publish).toHaveBeenCalledTimes(5)
    expect(vi.getTimerCount()).toBe(0)
    expect(window.listenerCount('hide')).toBe(0)
  })

  it('disposes the fallback when its native window is destroyed', () => {
    vi.useFakeTimers()
    let destroyed = false
    const window = Object.assign(new EventEmitter(), { isVisible: () => true, isMinimized: () => false, isDestroyed: () => destroyed })
    observeWindowVisibility(window, vi.fn())
    destroyed = true; vi.advanceTimersByTime(1000)
    expect(vi.getTimerCount()).toBe(0)
    expect(window.listenerCount('show')).toBe(0)
  })
})
