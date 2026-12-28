import type { GameModule } from '../games/contract'

export function mountApp(root: HTMLElement, games: readonly GameModule[]): () => void {
  let unmountGame: (() => void) | undefined

  function showCatalog() {
    unmountGame?.()
    unmountGame = undefined
    root.replaceChildren()
    const shell = document.createElement('div')
    shell.className = 'shell catalog'
    const heading = document.createElement('h1')
    heading.className = 'type-title'
    heading.textContent = 'Choose a game.'
    shell.append(heading)
    for (const game of games) {
      const button = document.createElement('button')
      button.className = 'catalog-game'
      button.dataset.theme = 'yellow'
      const title = document.createElement('strong')
      title.textContent = game.title
      const description = document.createElement('span')
      description.textContent = `${game.description} · ${game.minPlayers}–${game.maxPlayers} players`
      button.append(title, description)
      button.addEventListener('click', () => showGame(game))
      shell.append(button)
    }
    if (games.length === 0) shell.append('No games available yet.')
    root.append(shell)
  }

  function showGame(game: GameModule) {
    root.replaceChildren()
    const gameRoot = document.createElement('div')
    if (games.length > 1) {
      const back = document.createElement('button')
      back.className = 'catalog-back text'
      back.textContent = 'All games'
      back.addEventListener('click', () => {
        if (window.confirm('Leave this game? The current game will be lost.')) showCatalog()
      })
      root.append(back)
    }
    root.append(gameRoot)
    unmountGame = game.mount(gameRoot)
  }

  if (games.length === 1) showGame(games[0])
  else showCatalog()
  return () => { unmountGame?.(); root.replaceChildren() }
}
