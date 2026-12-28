import { useEffect, useState } from 'react';

/**
 * Dev-only viewer for the PNG pose guides in /references.
 * The whole component is compiled out of production builds, and the reference
 * folder itself is never copied into dist/.
 */
export function ReferenceGuides() {
  const dev = import.meta.env.DEV;
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<string[] | null>(null);

  useEffect(() => {
    if (!dev || !open || files !== null) return;
    let cancelled = false;
    fetch('/references/manifest.json')
      .then((res) => (res.ok ? res.json() : { files: [] }))
      .then((data: { files?: string[] }) => {
        if (!cancelled) setFiles(Array.isArray(data.files) ? data.files : []);
      })
      .catch(() => {
        if (!cancelled) setFiles([]);
      });
    return () => {
      cancelled = true;
    };
  }, [dev, open, files]);

  if (!dev) return null;

  return (
    <div className={`refs ${open ? 'refs-open' : ''}`}>
      <div className="refs-panel">
        {open && (
          <div className="refs-body" data-testid="refs-body">
            <p className="refs-note">
              Dev only. PNGs in <code>/references</code> are visual proportion and stance guides.
              They are never bundled into the game.
            </p>
            {files === null && <p className="refs-empty">Loading…</p>}
            {files !== null && files.length === 0 && (
              <p className="refs-empty">No PNG files in /references yet.</p>
            )}
            {files !== null &&
              files.map((file) => (
                <figure key={file} className="refs-figure">
                  <img src={`/references/${encodeURIComponent(file)}`} alt={`Pose guide ${file}`} />
                  <figcaption>{file}</figcaption>
                </figure>
              ))}
          </div>
        )}
        <button
          type="button"
          className="refs-toggle"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          data-testid="refs-toggle"
        >
          {open ? 'Hide guides' : 'Pose guides'}
        </button>
      </div>
    </div>
  );
}
