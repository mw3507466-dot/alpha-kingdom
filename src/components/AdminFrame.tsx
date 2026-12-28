import type { ReactNode } from 'react';

// إطار صورة متحرك لحساب شارلوك بس.
export default function AdminFrame({
  username,
  children,
}: {
  username?: string | null;
  children: ReactNode;
}) {
  if (username !== 'شارلوك') return <>{children}</>;
  return (
    <span className="admin-frame">
      <span className="admin-frame-gem" aria-hidden="true" />
      <span className="admin-frame-ring" aria-hidden="true" />
      <span className="admin-frame-pic">
        {children}
        <span className="admin-frame-rain" aria-hidden="true">
          <span style={{ left: '18%', animationDuration: '3.2s' }}>code()</span>
          <span style={{ left: '42%', animationDuration: '2.6s', animationDelay: '-1s' }}>0101</span>
          <span style={{ left: '62%', animationDuration: '3.8s', animationDelay: '-2s' }}>alpha</span>
          <span style={{ left: '80%', animationDuration: '2.9s', animationDelay: '-.5s' }}>{'</>'}</span>
        </span>
      </span>
      <span className="admin-frame-badge">ADMIN</span>
    </span>
  );
}
