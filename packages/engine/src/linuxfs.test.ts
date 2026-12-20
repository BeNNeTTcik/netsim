// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Układ katalogów Pingwinka: ścieżki, katalogi usług, atrapy i uzupełnianie Tab.
import { describe, expect, it } from 'vitest';
import { HOME, completePath, listDir, resolvePath, shortPath } from './linuxfs';
import { buildScenario } from './scenarios';

const net = buildScenario('services');
const srv = net.devices.find((d) => d.type === 'server')!;
const pc = net.devices.find((d) => d.type === 'pc')!;
const names = (path: string, d = srv) => listDir(d, path)?.entries.map((x) => x.name);

describe('ścieżki', () => {
  it('rozwija ~, . i .. oraz ścieżki względne', () => {
    expect(resolvePath('/etc', 'hosts')).toBe('/etc/hosts');
    expect(resolvePath('/var/www/html', '../../lib/./dhcp')).toBe('/var/lib/dhcp');
    expect(resolvePath('/etc', '~/plik.txt')).toBe(`${HOME}/plik.txt`);
    expect(resolvePath('/', '../..')).toBe('/');
    expect(resolvePath('/tmp', '/etc//bind/')).toBe('/etc/bind');
  });

  it('znak zachęty skraca katalog domowy do ~', () => {
    expect(shortPath(HOME)).toBe('~');
    expect(shortPath(`${HOME}/notatki`)).toBe('~/notatki');
    expect(shortPath('/etc')).toBe('/etc');
  });
});

describe('katalogi', () => {
  it('katalogi usług serwera mają treść z danych urządzenia', () => {
    expect(names('/var/www/html')).toContain('index.html');
    expect(names('/etc/bind')).toEqual(expect.arrayContaining(['db.szkola.lab', 'named.conf.options']));
    expect(names('/srv/ftp')).toEqual(srv.files.map((f) => f.name));
    expect(listDir(srv, '/var/www/html')?.dummy).toBe(false);
  });

  it('pozostałe katalogi to atrapy, a /root jest tylko dla administratora', () => {
    expect(listDir(pc, '/usr')?.dummy).toBe(true);
    expect(listDir(pc, '/tmp')).toEqual({ entries: [], dummy: true });
    expect(listDir(pc, '/root')?.rootOnly).toBe(true);
  });

  it('komputer nie ma katalogów usług serwera', () => {
    expect(listDir(pc, '/var/www/html')).toBeNull();
    expect(listDir(pc, '/etc/bind')).toBeNull();
    expect(listDir(pc, '/srv')?.dummy).toBe(true);
  });
});

describe('uzupełnianie Tab', () => {
  it('katalog z ukośnikiem, plik bez', () => {
    expect(completePath(srv, '/va')).toEqual(['/var/']);
    expect(completePath(srv, '/etc/res')).toEqual(['/etc/resolv.conf']);
    expect(completePath(srv, '/etc/h')).toEqual(['/etc/hostname', '/etc/hosts']);
    expect(completePath(srv, '/nie/ma')).toEqual([]);
  });
});
