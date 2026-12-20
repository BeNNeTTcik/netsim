// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Układ katalogów komputera i serwera w trybie Pingwinek (wzorowany na typowym podziale katalogów systemów uniksowych).
// Katalogi i pliki usług (/etc, /var/www/html, /srv/ftp, /etc/bind, /var/mail…) budujemy z danych urządzenia.
// Pozostałe (/bin, /usr, /proc, /tmp…) to atrapy: są w drzewie, żeby uczeń mógł się po nim poruszać, ale symulator ich nie używa.
import type { Device } from './model';

/** katalog domowy ucznia (na komputerze i na serwerze) */
export const HOME = '/home/uczen';

export interface DirEntry {
  name: string;
  dir: boolean;
}

export interface DirInfo {
  entries: DirEntry[];
  /** katalog-atrapa: jest w drzewie, ale symulator nic w nim nie przechowuje */
  dummy: boolean;
  /** katalog tylko dla administratora (sudo) */
  rootOnly?: boolean;
}

/** czym jest katalog-atrapa – krótki opis dla ucznia (ls, cd) */
export const DUMMY_NOTE: Record<string, string> = {
  '/bin': 'programy poleceń',
  '/sbin': 'programy administratora',
  '/boot': 'pliki startu systemu',
  '/dev': 'urządzenia jako pliki',
  '/lib': 'biblioteki programów',
  '/media': 'punkty montowania nośników wymiennych',
  '/mnt': 'miejsce na ręcznie montowane dyski',
  '/opt': 'dodatkowe programy',
  '/proc': 'informacje o działających procesach',
  '/run': 'dane działających usług',
  '/sys': 'informacje o sprzęcie',
  '/tmp': 'pliki tymczasowe',
  '/usr': 'programy i biblioteki użytkowników',
  '/usr/bin': 'programy poleceń',
  '/usr/lib': 'biblioteki programów',
  '/usr/local': 'programy instalowane ręcznie',
  '/usr/sbin': 'programy administratora',
  '/usr/share': 'dane wspólne programów',
  '/var/cache': 'pamięć podręczna programów',
  '/var/log': 'dzienniki systemu',
  '/var/tmp': 'pliki tymczasowe',
  '/var/lib': 'dane programów',
  '/srv': 'dane usług serwera',
  '/etc/ssh': 'ustawienia zdalnego logowania',
};

/** pliki-atrapy: są w drzewie, ale symulator ich nie czyta */
const DUMMY_FILES = new Set(['/etc/fstab', '/etc/group', '/dev/null', '/dev/zero', '/etc/ssl/private/serwer.key']);

const dirs = (...names: string[]): DirEntry[] => names.map((name) => ({ name, dir: true }));
const files = (...names: string[]): DirEntry[] => names.map((name) => ({ name, dir: false }));

export function zoneOf(d: Device, name: string): string {
  const dom = d.mailDomain;
  if (dom && (name === dom || name.endsWith(`.${dom}`))) return dom;
  return name.split('.').slice(-2).join('.');
}

/** strefy DNS serwera (pliki /etc/bind/db.<strefa>) */
export function zones(d: Device): string[] {
  const z = new Set<string>();
  if (d.mailDomain) z.add(d.mailDomain);
  for (const r of d.records) z.add(zoneOf(d, r.name));
  return [...z].sort();
}

const webName = (path: string) => (path === '/' ? 'index.html' : path.replace(/^\//, ''));

/** Ścieżka bezwzględna: rozwija ~, ., .. i ścieżki względne wobec bieżącego katalogu. */
export function resolvePath(cwd: string, path: string): string {
  const p = path === '~' ? HOME : path.startsWith('~/') ? HOME + path.slice(1) : path.startsWith('/') ? path : `${cwd}/${path}`;
  const out: string[] = [];
  for (const part of p.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return '/' + out.join('/');
}

/** bieżący katalog urządzenia (domyślnie domowy) */
export const cwdOf = (d: Device) => d.cwd || HOME;

/** Ścieżka w znaku zachęty: ~ dla katalogu domowego. */
export function shortPath(path: string): string {
  return path === HOME ? '~' : path.startsWith(HOME + '/') ? '~' + path.slice(HOME.length) : path;
}

/** Zawartość katalogu albo null, gdy takiego katalogu nie ma. */
export function listDir(d: Device, path: string): DirInfo | null {
  const srv = d.type === 'server';
  const real = (entries: DirEntry[]): DirInfo => ({ entries, dummy: false });
  const dummy = (entries: DirEntry[] = []): DirInfo => ({ entries, dummy: true });
  const users = srv ? d.users.map((u) => u.name) : [];
  switch (path) {
    case '/':
      return real(dirs('bin', 'boot', 'dev', 'etc', 'home', 'lib', 'media', 'mnt', 'opt', 'proc', 'root', 'run', 'sbin', 'srv', 'sys', 'tmp', 'usr', 'var'));
    case '/etc':
      return real([
        ...(srv ? dirs('bind', 'dhcp') : []),
        ...files('fstab', 'group', 'hostname', 'hosts'),
        ...(srv ? files('mailname') : []),
        ...files('passwd', 'resolv.conf'),
        ...dirs('ssh', ...(srv ? ['ssl'] : [])),
      ]);
    case '/home':
      return real(dirs('uczen', ...users.filter((u) => u !== 'uczen')));
    case HOME:
      return real(files(...(srv ? [] : d.downloads.map((f) => f.name))));
    case '/root':
      return { entries: [], dummy: false, rootOnly: true };
    case '/dev':
      return dummy(files('null', 'zero'));
    case '/usr':
      return dummy(dirs('bin', 'lib', 'local', 'sbin', 'share'));
    case '/var':
      return real(dirs('cache', 'lib', 'log', ...(srv ? ['mail'] : []), 'tmp', ...(srv ? ['www'] : [])));
  }
  if (srv) {
    switch (path) {
      case '/etc/bind':
        return real(files(...zones(d).map((z) => `db.${z}`), 'named.conf.options'));
      case '/etc/dhcp':
        return real(files('dhcpd.conf'));
      case '/etc/ssl':
        return real(dirs('certs', 'private'));
      case '/etc/ssl/certs':
        return real(files('serwer.crt'));
      case '/etc/ssl/private':
        return { entries: files('serwer.key'), dummy: false, rootOnly: true };
      case '/srv':
        return real(dirs('ftp'));
      case '/srv/ftp':
        return real(files(...d.files.map((f) => f.name)));
      case '/var/lib':
        return real(dirs('dhcp'));
      case '/var/lib/dhcp':
        return real(files('dhcpd.leases'));
      case '/var/mail':
        return real(files(...users));
      case '/var/www':
        return real(dirs('html'));
      case '/var/www/html':
        return real(files(...d.web.map((w) => webName(w.path))));
    }
    if (path.startsWith('/home/') && users.includes(path.slice('/home/'.length))) return dummy();
  }
  if (path in DUMMY_NOTE) return dummy();
  return null;
}

export const isDir = (d: Device, path: string) => listDir(d, path) !== null;

/** czy plik jest atrapą (w drzewie, ale symulator go nie używa) */
export const isDummyFile = (path: string) => DUMMY_FILES.has(path);

/** opis katalogu-atrapy (dla katalogów domowych kont serwera – wspólny) */
export function dummyNote(path: string): string {
  return DUMMY_NOTE[path] ?? (path.startsWith('/home/') ? 'katalog domowy konta' : 'katalog systemu');
}

/** Podpowiedzi Tab: ścieżki pasujące do wpisanego początku (katalogi z „/” na końcu). */
export function completePath(d: Device, typed: string): string[] {
  const cut = typed.lastIndexOf('/');
  const head = cut >= 0 ? typed.slice(0, cut + 1) : '';
  const base = head ? resolvePath(cwdOf(d), head) : cwdOf(d);
  const info = listDir(d, base);
  if (!info) return [];
  const rest = typed.slice(head.length);
  return info.entries.filter((x) => x.name.startsWith(rest)).map((x) => `${head}${x.name}${x.dir ? '/' : ''}`);
}
