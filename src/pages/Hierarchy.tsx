import { useEffect, useState, type PointerEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import CopyName from '../components/CopyName';
import {
  POSITION_GROUPS,
  fetchDbHolders,
  holdersFor,
  localHolders,
  type PositionHolders,
} from '../lib/hierarchy';

// Card that leans a little toward the pointer, like a real 3D card.
// Plain on touch and when the user prefers reduced motion.
export function Tilt({ children, className = '' }: { children: ReactNode; className?: string }) {
  const [style, setStyle] = useState<Record<string, string>>({});
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    setStyle({ '--ry': `${(x * 7).toFixed(2)}deg`, '--rx': `${(-y * 7).toFixed(2)}deg` });
  };
  return (
    <div
      className={`tilt ${className}`}
      style={style}
      onPointerMove={move}
      onPointerLeave={() => setStyle({})}
    >
      {children}
    </div>
  );
}

// The full rank structure of one branch, same in every branch.
export function HierarchySection({ slug }: { slug: string }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [local] = useState<PositionHolders>(localHolders);
  const [db, setDb] = useState<PositionHolders | null>(null);
  useEffect(() => {
    let live = true;
    void fetchDbHolders().then((rows) => live && setDb(rows));
    return () => {
      live = false;
    };
  }, [slug]);
  return (
    <section>
      <h2 className="brand text-2xl mb-1">👑 {t('guilds.hierarchyTitle')}</h2>
      <p className="muted text-sm mb-3">{t('guilds.hierarchyNote')}</p>
      <div className="grid gap-3 lg:grid-cols-2">
        {POSITION_GROUPS.map((group) => (
          <Tilt key={group.key}>
            <article className="card card-3d h-full">
              <h3 className="brand text-lg text-center">
                {group.icon} {lang === 'ar' ? group.name_ar : group.name_en} {group.icon}
              </h3>
              <div className="gold-divider" aria-hidden="true">
                <span>☸</span>
                <span className="gold-line" />
                <span>🍀</span>
                <span className="gold-line" />
                <span>☸</span>
              </div>
              <ul className="space-y-1.5">
                {group.positions.map((p) => {
                  const holders = holdersFor(slug, p, local, db);
                  return (
                    <li key={p.key} className="position-row">
                      <span className="font-semibold">
                        {p.icon} {lang === 'ar' ? p.name_ar : p.name_en}
                      </span>
                      <span className="muted" aria-hidden="true">
                        ⤷
                      </span>
                      {holders.length ? (
                        <span className="flex gap-1 flex-wrap">
                          {holders.map((name) => (
                            <span key={name} className="badge holder-badge">
                              「 <CopyName text={name} /> 」
                            </span>
                          ))}
                        </span>
                      ) : (
                        <span className="badge badge-open">{t('guilds.positionOpen')}</span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </article>
          </Tilt>
        ))}
      </div>
    </section>
  );
}
