import { createContext, useContext } from 'react'
/** Screens kept alive in the background (Writing, Reading, Listening) get false here while another tab is open. */
const V = createContext(true)
export const ScreenVisible = V.Provider
export const useScreenVisible = () => useContext(V)
