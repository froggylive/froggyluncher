import type { FROGGYApi } from '../../../preload/index'

declare global {
  interface Window {
    FROGGY: FROGGYApi
  }
}

export const api = window.FROGGY

