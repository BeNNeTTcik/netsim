// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Organizm panelu bocznego: opis scenariusza i lista zadań. Widać cel (pierwszy akapit) i zadania,
// a dane, wskazówki i podpowiedzi są schowane do rozwinięcia, żeby panel nie był ścianą tekstu.
import { useState } from 'react';
import styles from './styles.module.css';
import { Button } from './ui/Button';

interface TaskView {
  text: string;
  hint?: string;
  /** zadanie sprawdzane automatycznie */
  check?: unknown;
}

interface Props {
  title: string;
  /** poziom – tylko gdy zadania są włączone */
  level?: string;
  fromFile: boolean;
  description: string;
  tasksOn: boolean;
  tasks: TaskView[];
  done: Record<number, boolean>;
  onToggle: (i: number) => void;
  onEdit: () => void;
}

export function ScenarioInfo({ title, level, fromFile, description, tasksOn, tasks, done, onToggle, onEdit }: Props) {
  const [hint, setHint] = useState<number | null>(null);
  const paras = description.split('\n').filter((l) => l.trim());
  const doneCount = tasks.filter((_, i) => done[i]).length;
  return (
    <div className={styles.tasks}>
      <h3>{title}</h3>
      {(level || fromFile) && (
        <div className={styles.scMeta}>
          {level && <span className={styles.chip}>{level}</span>}
          {fromFile && <span className={styles.chip}>z pliku</span>}
        </div>
      )}
      {paras[0] && <p className={styles.scGoal}>{paras[0]}</p>}
      {paras.length > 1 && (
        <details className={styles.scMore}>
          <summary>Dane i wskazówki</summary>
          {paras.slice(1).map((l, i) => (
            <p key={i}>{l}</p>
          ))}
        </details>
      )}

      {tasksOn && tasks.length > 0 && (
        <section className={styles.taskBox} aria-label="Zadania">
          <div className={styles.taskHead}>
            <strong>Zadania</strong>
            <span className={styles.muted}>
              {doneCount} / {tasks.length}
            </span>
          </div>
          <div className={styles.taskBar} aria-hidden="true">
            <span style={{ width: `${(100 * doneCount) / tasks.length}%` }} />
          </div>
          <ol className={styles.taskList}>
            {tasks.map((t, i) => (
              <li key={i} className={done[i] ? styles.taskDone : ''}>
                <label>
                  <input type="checkbox" checked={!!done[i]} disabled={!!t.check} onChange={() => onToggle(i)} />
                  <span className={styles.taskText}>{t.text}</span>
                </label>
                <span className={styles.taskTools}>
                  {!!t.check && (
                    <span className={styles.auto} title="Sprawdzane automatycznie">
                      auto
                    </span>
                  )}
                  {t.hint && (
                    <button
                      type="button"
                      className={styles.hintBtn}
                      aria-expanded={hint === i}
                      aria-label={`Podpowiedź do zadania ${i + 1}`}
                      title="Podpowiedź"
                      onClick={() => setHint(hint === i ? null : i)}
                    >
                      ?
                    </button>
                  )}
                </span>
                {hint === i && t.hint && <p className={styles.taskHint}>{t.hint}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}
      {tasksOn && !tasks.length && <p className={styles.muted}>Bez zadań – eksperymentuj.</p>}
      {!tasksOn && <p className={styles.muted}>Sieć → Reset przywraca stan początkowy.</p>}
      <Button className={styles.lessonEditBtn} onClick={onEdit} title="Dla nauczyciela: własny opis i zadania z automatycznym sprawdzeniem">
        {fromFile ? 'Edytuj opis i zadania' : 'Dodaj własny opis i zadania'}
      </Button>
    </div>
  );
}
