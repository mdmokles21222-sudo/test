import { createRoot } from 'react-dom/client'
import './styles.css'
import './newlook.css'
import { startMotion } from './lib/motion'
import { SharePage } from './screens/SharePage'
import App from './App'
import { listenForInstall } from './lib/install'

listenForInstall()
startMotion()

createRoot(document.getElementById('root')!).render(location.pathname === '/share' ? <SharePage /> : <App />)
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => undefined))
