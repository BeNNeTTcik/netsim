// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Edytor pliku w terminalu Pingwinka (polecenie nano). Własny, prosty widok: pole tekstowe, Zapisz i Zamknij.
// Zapis przechodzi przez silnik (saveFile) – ta sama walidacja co echo … | sudo tee <plik>.
import { useEffect, useRef, useState } from 'react';
import type { CliResult, EditFile } from '@netsim/engine/cli';
import styles from './styles.module.css';
import { Button } from './ui/Button';

interface Props {
  file: EditFile;
  /** zapis treści; zwraca wynik polecenia (błędy składni pliku) */
  onSave: (text: string) => CliResult | null;
  onClose: () => void;
}

export function FileEditor({ file, onSave, onClose }: Props) {
  const [text, setText] = useState(file.text);
  const [saved, setSaved] = useState(file.text);
  const [msg, setMsg] = useState<CliResult | null>(null);
  /** pierwsze Zamknij przy niezapisanych zmianach tylko ostrzega */
  const [armClose, setArmClose] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const dirty = text !== saved;

  useEffect(() => {
    area.current?.focus();
  }, []);

  const save = () => {
    if (!file.writable || !dirty) return;
    const r = onSave(text);
    setMsg(r);
    if (r && !r.error) setSaved(text);
  };
  const close = () => {
    if (dirty && !armClose) {
      setArmClose(true);
      return;
    }
    onClose();
  };

  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      save();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'Tab' && !e.shiftKey && file.writable) {
      // Tab wstawia wcięcie (Shift+Tab nadal wychodzi z pola)
      e.preventDefault();
      const el = e.currentTarget;
      const a = el.selectionStart;
      setText(text.slice(0, a) + '  ' + text.slice(el.selectionEnd));
      requestAnimationFrame(() => el.setSelectionRange(a + 2, a + 2));
    }
    if (e.key !== 'Escape') setArmClose(false);
  };

  const lines = msg?.lines.filter((l) => l.kind !== 'os' && l.text.trim()) ?? [];
  return (
    <div className={styles.editor} role="region" aria-label={`Edytor pliku ${file.path}`}>
      <div className={styles.editorHead}>
        <span className={styles.editorPath}>{file.path}</span>
        {!file.writable && <span className={styles.editorBadge}>tylko do odczytu</span>}
        {file.writable && dirty && <span className={styles.editorBadge}>niezapisane zmiany</span>}
      </div>
      {file.note && <div className={styles.t_tip}>{file.note}</div>}
      <textarea
        ref={area}
        className={styles.editorArea}
        value={text}
        readOnly={!file.writable}
        onChange={(e) => {
          setText(e.target.value);
          setMsg(null);
        }}
        onKeyDown={onKey}
        spellCheck={false}
        autoComplete="off"
        aria-label={`Treść pliku ${file.path}`}
      />
      {lines.length > 0 && (
        <div className={styles.editorMsg} role="status">
          {lines.map((l, i) => (
            <div key={i} className={styles['t_' + l.kind]}>
              {l.text}
            </div>
          ))}
        </div>
      )}
      <div className={styles.editorFoot}>
        <span className={styles.editorKeys}>{file.writable ? 'Ctrl+S – zapisz · Esc – zamknij · Tab – wcięcie' : 'Esc – zamknij'}</span>
        {file.writable && (
          <Button variant="primary" onClick={save} disabled={!dirty}>
            Zapisz
          </Button>
        )}
        <Button onClick={close}>{armClose ? 'Zamknij bez zapisu' : 'Zamknij'}</Button>
      </div>
    </div>
  );
}
