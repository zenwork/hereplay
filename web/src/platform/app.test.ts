// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GameModule } from '../games/contract'
import { mountApp } from './app'

function fakeGame(id: string) {
  const unmount = vi.fn()
  const mount = vi.fn((root: HTMLElement) => {
    root.textContent = `${id} game`
    return unmount
  })
  const module: GameModule = { id, title: id, description: 'Test game', minPlayers: 1, maxPlayers: 4, mount }
  return { module, mount, unmount }
}

afterEach(() => { document.body.replaceChildren(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('game catalog', () => {
  it('mounts the only game directly and cleans it up', () => {
    const root = document.createElement('div')
    const game = fakeGame('one')
    const dispose = mountApp(root, [game.module])
    expect(root.textContent).toBe('one game')
    dispose()
    expect(game.unmount).toHaveBeenCalledOnce()
    expect(root.textContent).toBe('')
  })

  it('lets players choose games and confirms before leaving a game', () => {
    const root = document.createElement('div')
    document.body.append(root)
    const one = fakeGame('one'), two = fakeGame('two')
    mountApp(root, [one.module, two.module])
    expect(root.querySelectorAll('.catalog-game')).toHaveLength(2)
    ;(root.querySelectorAll<HTMLButtonElement>('.catalog-game')[1]).click()
    expect(root.textContent).toContain('two game')
    expect(two.mount).toHaveBeenCalledOnce()
    const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true)
    vi.stubGlobal('confirm', confirm)
    root.querySelector<HTMLButtonElement>('.catalog-back')!.click()
    expect(two.unmount).not.toHaveBeenCalled()
    root.querySelector<HTMLButtonElement>('.catalog-back')!.click()
    expect(confirm).toHaveBeenCalledTimes(2)
    expect(two.unmount).toHaveBeenCalledOnce()
    expect(root.querySelectorAll('.catalog-game')).toHaveLength(2)
  })
})
