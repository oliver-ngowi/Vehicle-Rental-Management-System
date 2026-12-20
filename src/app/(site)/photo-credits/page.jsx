import PHOTO_CREDITS from '@/lib/photoCredits';

export const metadata = { title: 'Photo credits' };

// Attribution for the vehicle photos (required by their CC BY / CC BY-SA licences).
export default function PhotoCredits() {
  return (
    <div className="s-container" style={{ padding: '40px 24px 60px', maxWidth: 900 }}>
      <h1 style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.03em' }}>Photo credits</h1>
      <p className="muted" style={{ marginTop: 8 }}>
        The vehicle photos on this site come from Wikimedia Commons and are used under the licences below. Each photo shows the
        model; the colour and trim of the car you rent may differ.
      </p>
      <div className="s-section-card" style={{ marginTop: 24, padding: 0, overflow: 'hidden' }}>
        <table className="table">
          <thead>
            <tr><th>Model</th><th>Author</th><th>Licence</th><th>Source</th></tr>
          </thead>
          <tbody>
            {PHOTO_CREDITS.map((c) => (
              <tr key={c.slug}>
                <td><b>{c.model}</b></td>
                <td>{c.author}</td>
                <td>{c.license}</td>
                <td><a className="s-link" href={c.source} target="_blank" rel="noreferrer">Wikimedia Commons</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
