// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Okno „Link do scenariusza”: nauczyciel wybiera scenariusz, stan początkowy, zadania i blokadę wyboru,
// a symulator buduje adres (?scenario=…&variant=…&tasks&lock), który uczeń otwiera od razu we właściwym miejscu.
import { useEffect, useId, useRef, useState } from 'react';
import { loadScenario, scenarioById, scenarioLoaded, type ScenarioMeta } from '@netsim/engine/scenarios';
import styles from './styles.module.css';
import { Button } from './ui/Button';

interface ShareOptions {
  scenario: string;
  variant?: string;
  tasks: boolean;
  lock: boolean;
}

/** adres symulatora z wybranymi ustawieniami; parametry jak w App.tsx (propsFromUrl) */
function shareUrl(base: string, o: ShareOptions): string {
  const q = [`scenario=${encodeURIComponent(o.scenario)}`];
  if (o.variant) q.push(`variant=${encodeURIComponent(o.variant)}`);
  if (o.tasks) q.push('tasks');
  if (o.lock) q.push('lock');
  return `${base}?${q.join('&')}`;
}

interface Props {
  scenarios: ScenarioMeta[];
  current: ShareOptions;
  onClose: () => void;
}

export function ShareLink({ scenarios, current, onClose }: Props) {
  const [o, setO] = useState<ShareOptions>(current);
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  // warianty są w pliku scenariusza – inny scenariusz wczytujemy przy wyborze (import())
  const [, setLoaded] = useState(0);
  const variants = scenarioLoaded(o.scenario) ? (scenarioById(o.scenario).variants ?? []) : [];
  useEffect(() => {
    if (!scenarioLoaded(o.scenario))
      loadScenario(o.scenario).then(
        () => setLoaded((n) => n + 1),
        () => {},
      );
  }, [o.scenario]);
  const url = shareUrl(`${window.location.origin}${window.location.pathname}`, o);

  useEffect(() => {
    ref.current?.querySelector<HTMLSelectElement>('select')?.focus();
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, [onClose]);

  const set = (p: Partial<ShareOptions>) => {
    setO((x) => ({ ...x, ...p }));
    setCopied(false);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // przeglądarka nie pozwoliła na schowek – zaznaczamy adres, żeby skopiować go ręcznie (Ctrl+C)
      ref.current?.querySelector<HTMLInputElement>('input[readonly]')?.select();
    }
  };

  return (
    <div className={styles.setBackdrop} onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={styles.setDialog} role="dialog" aria-modal="true" aria-labelledby="netsim-share-title" ref={ref}>
        <div className={styles.setHead}>
          <h2 id="netsim-share-title">Link do scenariusza</h2>
          <button type="button" className={styles.winBtn} onClick={onClose} aria-label="Zamknij okno linku" title="Zamknij (Esc)">
            ✕
          </button>
        </div>
        <p className={styles.muted}>Uczeń otworzy od razu ten scenariusz.</p>
        <div className={styles.shareForm}>
          <label>
            <span id={`${id}-sc`}>Scenariusz</span>
            <select aria-labelledby={`${id}-sc`} value={o.scenario} onChange={(e) => set({ scenario: e.target.value, variant: undefined })}>
              {scenarios.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </label>
          {variants.length > 0 && (
            <label>
              <span id={`${id}-var`}>Stan początkowy</span>
              <select aria-labelledby={`${id}-var`} value={o.variant ?? ''} onChange={(e) => set({ variant: e.target.value || undefined })}>
                <option value="">domyślny (uczeń wybiera sam)</option>
                {variants.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                    {v.hidden ? ' (ukryty – dla prowadzącego)' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className={styles.shareCheck}>
            <input type="checkbox" checked={o.tasks} onChange={(e) => set({ tasks: e.target.checked })} />
            Pokaż listę zadań ze sprawdzaniem
          </label>
          <label className={styles.shareCheck}>
            <input type="checkbox" checked={o.lock} onChange={(e) => set({ lock: e.target.checked })} />
            Ukryj wybór scenariusza (uczeń zostaje w tym ćwiczeniu)
          </label>
          <label>
            <span id={`${id}-url`}>Adres</span>
            <input
              aria-labelledby={`${id}-url`}
              type="text"
              readOnly
              value={url}
              onFocus={(e) => e.currentTarget.select()}
              aria-describedby="netsim-share-note"
            />
          </label>
          <p id="netsim-share-note" className={styles.muted}>
            Postęp ucznia zapisuje się w jego przeglądarce. Link z innym stanem początkowym zaczyna ćwiczenie od nowa.
          </p>
        </div>
        <div className={styles.setFoot}>
          <span role="status" className={styles.muted}>
            {copied ? 'Skopiowano do schowka.' : ''}
          </span>
          <Button onClick={() => window.open(url, '_blank', 'noopener')}>Otwórz w nowej karcie</Button>
          <Button variant="primary" onClick={copy}>
            Kopiuj link
          </Button>
        </div>
      </div>
    </div>
  );
}
