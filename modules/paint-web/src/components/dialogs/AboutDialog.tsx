/** File > About Paint Forever: what the app is, where its code lives, the license. */
import { HELP_URL, PRIVACY_URL, REPO_URL } from '../ui'

export function AboutDialog({ onClose }: { onClose: () => void }) {
  return (
    <div className="dialog-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog about-dialog" role="dialog" aria-labelledby="about-title" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <img className="about-icon" src={`${import.meta.env.BASE_URL}icon-256.png`} width={64} height={64} alt="" />
        <h2 id="about-title">Paint Forever</h2>
        <p className="about-small about-version">
          Version {__APP_VERSION__} · build{' '}
          {__APP_BUILD__ === 'local'
            ? 'local'
            : <a href={`${REPO_URL}/commit/${__APP_BUILD__}`} target="_blank" rel="noreferrer">{__APP_BUILD__}</a>}
          {' · '}{__APP_BUILD_DATE__}
        </p>
        <p>A simple paint program in the spirit of the classic Windows Paint, for the Mac and the web.</p>
        <p>
          <a href={REPO_URL} target="_blank" rel="noreferrer">Source code on GitHub</a>
          {' · '}
          <a href={HELP_URL} target="_blank" rel="noreferrer">Help</a>
          {' · '}
          <a href={PRIVACY_URL} target="_blank" rel="noreferrer">Privacy</a>
          {' · '}
          <a href="https://dc8.app" target="_blank" rel="noreferrer">dc8.app</a>
        </p>
        <p className="about-small">MIT license. Not affiliated with Microsoft.</p>
        <div className="buttons">
          <button type="button" onClick={onClose} autoFocus>OK</button>
        </div>
      </div>
    </div>
  )
}
