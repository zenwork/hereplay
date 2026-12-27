/** Rules are deterministic and independent of the UI and transport. */
export interface GameRules<State, Move, View, Options> {
  setup(seats: string[], options: Options, seed: number): State
  apply(state: State, seat: string, move: Move, options: Options): State
  view(state: State, seat: string): View
}

/** A game owns its presentation; the platform only mounts and unmounts it. */
export interface GameModule {
  id: string
  title: string
  description: string
  minPlayers: number
  maxPlayers: number
  mount(root: HTMLElement): () => void
}
