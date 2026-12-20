// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Formularz nauczyciela w panelu bocznym: tytuł, poziom, opis i zadania scenariusza z warunkami sprawdzenia.
// Scenariusz zapisuje się razem z siecią (menu Sieć → Zapisz do pliku), uczeń wczytuje go przez Otwórz z pliku.
import { useId, useState } from 'react';
import { CHECKS, LEVELS, checkProblem, emptyCheck, type CheckSpec, type CheckType, type Lesson, type LessonTask } from '@netsim/engine/lesson';
import { hasIp, isVirtual, maskToPrefix, type Network } from '@netsim/engine/model';
import styles from './styles.module.css';
import { Button } from './ui/Button';

type Draft = Omit<Lesson, 'start'>;

interface Props {
  net: Network;
  /** tytuł podpowiadany przy pierwszym otwarciu (nazwa bieżącego scenariusza) */
  title: string;
  onSave: (l: Draft | null) => void;
  onCancel: () => void;
}

const CHECK_TYPES = Object.keys(CHECKS) as CheckType[];

export function LessonEditor({ net, title, onSave, onCancel }: Props) {
  const [d, setD] = useState<Draft>(() => {
    const l = net.lesson;
    return l
      ? { title: l.title, level: l.level, description: l.description, tasks: structuredClone(l.tasks) }
      : { title, level: 'podstawowy', description: '', tasks: [] };
  });
  const uid = useId();
  const names = net.devices.map((x) => x.name).sort((a, b) => a.localeCompare(b, 'pl', { numeric: true }));
  const addrs = net.devices.flatMap((x) => x.ifaces.filter(hasIp).map((i) => `${i.ip}`));
  const withPrefix = net.devices.flatMap((x) => x.ifaces.filter(hasIp).map((i) => `${i.ip}/${maskToPrefix(i.mask)}`));
  const problems = d.tasks.map((t) => (!t.text.trim() ? 'wpisz treść zadania' : t.check ? checkProblem(t.check, net) : ''));
  const bad = problems.some(Boolean) || !d.title.trim();

  const setTask = (i: number, t: Partial<LessonTask>) => setD((o) => ({ ...o, tasks: o.tasks.map((x, n) => (n === i ? { ...x, ...t } : x)) }));
  const setCheck = (i: number, patch: Record<string, string | number>) =>
    setD((o) => ({ ...o, tasks: o.tasks.map((x, n) => (n === i && x.check ? { ...x, check: { ...x.check, ...patch } as CheckSpec } : x)) }));
  const move = (i: number, by: number) =>
    setD((o) => {
      const t = [...o.tasks];
      const [x] = t.splice(i, 1);
      t.splice(i + by, 0, x);
      return { ...o, tasks: t };
    });

  return (
    <form
      className={styles.lesson}
      aria-label="Opis i zadania scenariusza"
      onSubmit={(e) => {
        e.preventDefault();
        if (!bad) onSave(d);
      }}
    >
      <h3>Opis i zadania</h3>
      <p className={styles.muted}>
        Zbuduj sieć na schemacie, opisz ćwiczenie i dodaj zadania. Zapisz, a potem użyj menu Sieć → Zapisz do pliku. Uczeń otworzy plik przez Sieć → Otwórz z
        pliku.
      </p>
      <label className={styles.lessonField}>
        Tytuł
        <input value={d.title} maxLength={120} onChange={(e) => setD({ ...d, title: e.target.value })} required />
      </label>
      <label className={styles.lessonField}>
        Poziom
        <select value={d.level} onChange={(e) => setD({ ...d, level: e.target.value as Draft['level'] })}>
          {LEVELS.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </label>
      <label className={styles.lessonField}>
        Opis (każdy wiersz to osobny akapit)
        <textarea rows={4} value={d.description} maxLength={5000} onChange={(e) => setD({ ...d, description: e.target.value })} />
      </label>

      <h4>Zadania</h4>
      {!d.tasks.length && <p className={styles.muted}>Brak zadań – uczeń zobaczy tylko opis.</p>}
      <ol className={styles.lessonTasks}>
        {d.tasks.map((t, i) => {
          const fields = t.check ? CHECKS[t.check.type].fields : [];
          const c = t.check as unknown as Record<string, string | number> | undefined;
          const dev = c && net.devices.find((x) => x.name === c.device);
          return (
            <li key={i} className={styles.lessonTask}>
              <div className={styles.lessonTaskHead}>
                <strong>Zadanie {i + 1}</strong>
                <span>
                  <button
                    type="button"
                    className={styles.lessonIcon}
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                    aria-label={`Przesuń zadanie ${i + 1} wyżej`}
                    title="Wyżej"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    className={styles.lessonIcon}
                    disabled={i === d.tasks.length - 1}
                    onClick={() => move(i, 1)}
                    aria-label={`Przesuń zadanie ${i + 1} niżej`}
                    title="Niżej"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className={styles.lessonIcon}
                    onClick={() => setD({ ...d, tasks: d.tasks.filter((_, n) => n !== i) })}
                    aria-label={`Usuń zadanie ${i + 1}`}
                    title="Usuń zadanie"
                  >
                    ✕
                  </button>
                </span>
              </div>
              <label className={styles.lessonField}>
                Treść
                <input value={t.text} maxLength={500} onChange={(e) => setTask(i, { text: e.target.value })} placeholder="np. Wyślij ping z PC1 do PC2." />
              </label>
              <label className={styles.lessonField}>
                Podpowiedź (opcjonalnie)
                <input value={t.hint ?? ''} onChange={(e) => setTask(i, { hint: e.target.value })} placeholder="np. ping 192.168.1.11" />
              </label>
              <label className={styles.lessonField}>
                Sprawdzenie
                <select
                  value={t.check?.type ?? ''}
                  onChange={(e) => setTask(i, { check: e.target.value ? emptyCheck(e.target.value as CheckType) : undefined })}
                >
                  <option value="">uczeń zaznacza sam</option>
                  {CHECK_TYPES.map((k) => (
                    <option key={k} value={k}>
                      {CHECKS[k].label}
                    </option>
                  ))}
                </select>
              </label>
              {c && (
                <div className={styles.lessonCheck}>
                  {fields.map((f) => (
                    <label key={f.key} className={styles.lessonField}>
                      {f.label}
                      {f.kind === 'device' ? (
                        <select value={String(c[f.key])} onChange={(e) => setCheck(i, { [f.key]: e.target.value })}>
                          <option value="">wybierz…</option>
                          {names.map((n) => (
                            <option key={n}>{n}</option>
                          ))}
                        </select>
                      ) : f.kind === 'port' ? (
                        <select value={String(c[f.key])} onChange={(e) => setCheck(i, { [f.key]: e.target.value })} disabled={!dev}>
                          <option value="">wybierz…</option>
                          {dev?.ifaces
                            .filter((x) => !isVirtual(x))
                            .map((x) => (
                              <option key={x.name}>{x.name}</option>
                            ))}
                        </select>
                      ) : (
                        <input
                          type={f.kind === 'number' ? 'number' : 'text'}
                          min={f.kind === 'number' ? 1 : undefined}
                          max={f.kind === 'number' ? 4094 : undefined}
                          value={f.kind === 'number' && !c[f.key] ? '' : String(c[f.key])}
                          placeholder={f.placeholder}
                          list={f.kind === 'address' ? `${uid}-addr` : f.key === 'address' && t.check?.type === 'ip' ? `${uid}-pfx` : undefined}
                          onChange={(e) => setCheck(i, { [f.key]: f.kind === 'number' ? Number(e.target.value) : e.target.value })}
                        />
                      )}
                    </label>
                  ))}
                </div>
              )}
              {problems[i] && (
                <p className={styles.lessonProblem} role="status">
                  {problems[i]}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      <datalist id={`${uid}-addr`}>
        {[...names, ...addrs].map((a) => (
          <option key={a} value={a} />
        ))}
      </datalist>
      <datalist id={`${uid}-pfx`}>
        {withPrefix.map((a) => (
          <option key={a} value={a} />
        ))}
      </datalist>
      <Button onClick={() => setD({ ...d, tasks: [...d.tasks, { text: '' }] })}>+ Dodaj zadanie</Button>

      <div className={styles.lessonFoot}>
        {net.lesson && (
          <Button className={styles.lessonRemove} onClick={() => onSave(null)} title="Sieć zostaje, znikają tylko opis i zadania">
            Usuń opis i zadania
          </Button>
        )}
        <Button onClick={onCancel}>Anuluj</Button>
        <Button type="submit" variant="primary" disabled={bad}>
          Zapisz
        </Button>
      </div>
      <p className={styles.muted}>Zapisz zapamięta też obecną sieć jako stan początkowy – do niego wraca „Reset”.</p>
    </form>
  );
}
