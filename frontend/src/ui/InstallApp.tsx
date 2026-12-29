import { useEffect, useState } from 'react'
import { canInstall, isInstalled, onInstallChange, promptInstall } from '../lib/install'
import { Sheet } from './kit'
import { Icon } from './Icon'

const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

/**
 * Android and desktop: shown only while the browser can install, and one tap installs.
 * iPhone and iPad give a web page no install command, so there it shows the steps.
 */
export function InstallApp() {
  const [, redraw] = useState(0), [help, setHelp] = useState(false)
  useEffect(() => onInstallChange(() => redraw((n) => n + 1)), [])
  const ios = isIos()
  if (isInstalled() || !(canInstall() || ios)) return null
  return (
    <>
      <button type="button" className="card row gap tap install-app" onClick={() => { if (canInstall()) void promptInstall().catch(() => undefined); else setHelp(true) }}>
        <span className="ico-box"><Icon n="home" size={22} /></span>
        <span className="grow"><b>Install the app</b><br /><span className="small muted">Add it to your home screen for one-tap access</span></span>
        <Icon n="right" size={18} />
      </button>
      <Sheet open={help} title="Add to home screen" onClose={() => setHelp(false)}>
        <ol className="install-steps">
          <li>Open this page in Safari.</li>
          <li>Tap the Share button (a square with an arrow). In some versions it is inside the ⋯ menu.</li>
          <li>Tap “Add to Home Screen”, then “Add”.</li>
        </ol>
      </Sheet>
    </>
  )
}
