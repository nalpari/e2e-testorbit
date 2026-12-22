import { EventEmitter } from 'node:events'
import type { ChildProcess } from 'node:child_process'
import { describe, expect, it, vi } from 'vitest'
import { killOnAbort } from './ego.ts'

function fakeChild() {
  const child = new EventEmitter() as EventEmitter & { kill: ReturnType<typeof vi.fn> }
  child.kill = vi.fn()
  return child
}

describe('killOnAbort', () => {
  it('kills only after abort', () => {
    const child = fakeChild()
    const ac = new AbortController()
    killOnAbort(child as unknown as ChildProcess, ac.signal)
    expect(child.kill).toHaveBeenCalledTimes(0)
    ac.abort()
    expect(child.kill).toHaveBeenCalledTimes(1)
  })

  it('kills at once when already aborted', () => {
    const child = fakeChild()
    killOnAbort(child as unknown as ChildProcess, AbortSignal.abort())
    expect(child.kill).toHaveBeenCalledTimes(1)
  })

  it('does nothing when the child exited first', () => {
    const child = fakeChild()
    const ac = new AbortController()
    killOnAbort(child as unknown as ChildProcess, ac.signal)
    child.emit('exit', 0)
    ac.abort()
    expect(child.kill).toHaveBeenCalledTimes(0)
  })

  it('ignores a missing signal', () => {
    const child = fakeChild()
    killOnAbort(child as unknown as ChildProcess)
    expect(child.kill).toHaveBeenCalledTimes(0)
  })
})
