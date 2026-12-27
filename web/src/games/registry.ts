import { bankOrRoll } from './bank-or-roll'
import type { GameModule } from './contract'

// Add a game module here; the platform does not need to know its rules or UI.
export const games: readonly GameModule[] = [bankOrRoll]
