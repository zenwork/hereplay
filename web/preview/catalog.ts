/// <reference types="vite/client" />
import type { PreviewGame } from '../src/games/preview'
import { Table, type Settings } from './table'

const modules = import.meta.glob<PreviewGame>('../src/games/*/preview.ts', { eager: true, import: 'default' })
export const createTable = (settings?: Settings) => new Table(Object.values(modules), settings)
