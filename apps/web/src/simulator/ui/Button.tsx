// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Atom przycisku – jedna implementacja dla pasków narzędzi, okien urządzeń i dialogów (skill atomic-design).
import type { ButtonHTMLAttributes } from 'react';
import styles from '../styles.module.css';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** wariant: główna akcja sekcji */
  variant?: 'primary';
  /** stan włączony: wybrane narzędzie, otwarte menu */
  on?: boolean;
};

export function Button({ variant, on, className, type = 'button', ...rest }: Props) {
  const cls = [styles.btn, variant === 'primary' && styles.primary, on && styles.btnOn, className].filter(Boolean).join(' ');
  return <button {...rest} type={type} className={cls} aria-pressed={on === undefined ? rest['aria-pressed'] : on} />;
}
