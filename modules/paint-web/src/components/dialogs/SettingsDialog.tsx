/** The gear > Settings: what the browser keeps, and how to delete it. */
export function SettingsDialog({ onClose }: { onClose: () => void }) {
  return (
    <div className="dialog-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog settings-dialog" role="dialog" aria-labelledby="settings-title" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <h2 id="settings-title">Settings</h2>

        <section>
          <h3>Saved pictures</h3>
          <p>
            Your pictures are kept in this browser, on this device, so they come back after a reload. Those from closed
            tabs are deleted after 7 days, the next time you open the app; until then, File &gt; Restore closed picture
            brings them back or deletes them.
          </p>
          <p>
            To delete everything now, open your browser's settings, find the site data (usually under Privacy), and
            remove <strong>{location.hostname}</strong>. This also deletes the picture you have open, so save it first.
          </p>
        </section>

        <div className="buttons">
          <button type="button" onClick={onClose} autoFocus>Close</button>
        </div>
      </div>
    </div>
  )
}
