export default function App() {
  // المشروع اتقفل، والموقع موقوف.
  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: 24,
        textAlign: 'center',
      }}
    >
      <div className="card" style={{ maxWidth: 480 }}>
        <h1 className="brand text-2xl">مملكة ألفا موقوفة</h1>
        <p className="muted mt-3">الموقع متوقف حاليًا والمشروع اتقفل. شكرًا لكل اللي شاركوا.</p>
      </div>
    </main>
  );
}
