// © 2026 Mateusz Dampc. Wszelkie prawa zastrzeżone. Szczegóły: plik LICENSE.
// Polecenie nano (Pingwinek): otwarcie pliku w edytorze i zapis z tą samą walidacją co sudo tee.
import { describe, expect, it } from 'vitest';
import { CliActions, runCommand, saveFile } from './cli';
import { ALL_PACKS } from './packs';
import { buildScenario } from './scenarios';

const act = new Proxy({}, { get: () => () => {} }) as unknown as CliActions;

function server() {
  const net = buildScenario('services');
  const srv = net.devices.find((d) => d.type === 'server')!;
  return { net, srv, run: (l: string) => runCommand(net, srv, l, act, ALL_PACKS, true) };
}

describe('nano', () => {
  it('bez sudo – plik usługi tylko do odczytu, z sudo – do zapisu', () => {
    const { run } = server();
    const ro = run('nano /var/www/html/index.html').edit!;
    expect(ro.writable).toBe(false);
    expect(ro.text).toContain('Witaj na serwerze szkolnym!');
    expect(ro.note).toContain('sudo nano /var/www/html/index.html');
    expect(run('sudo nano /var/www/html/index.html').edit?.writable).toBe(true);
  });

  it('ścieżka względna, nowy plik, atrapa i katalog', () => {
    const { run } = server();
    run('cd /var/www/html');
    expect(run('sudo nano nowa').edit).toMatchObject({ path: '/var/www/html/nowa', text: '', writable: true, note: 'nowy plik – powstanie po zapisie' });
    expect(run('sudo nano /etc/fstab').edit?.writable).toBe(false);
    const dir = run('nano /etc');
    expect(dir.error).toBe(true);
    expect(dir.edit).toBeUndefined();
  });

  it('zapis zmienia stronę WWW, a błędny wiersz strefy DNS niczego nie psuje', () => {
    const { net, srv } = server();
    const ok = saveFile(net, srv, '/var/www/html/index.html', '<h1>Plan lekcji</h1>\n', true, act, ALL_PACKS);
    expect(ok.error).toBe(false);
    expect(ok.lines.map((l) => l.text)).toContain('zapisano: /var/www/html/index.html (1 wiersz)');
    expect(srv.web.find((w) => w.path === '/')?.body).toBe('<h1>Plan lekcji</h1>');

    const before = srv.records.map((r) => `${r.name} ${r.value}`);
    const bad = saveFile(net, srv, '/etc/bind/db.szkola.lab', 'www IN A 999.1.1.1', true, act, ALL_PACKS);
    expect(bad.error).toBe(true);
    expect(srv.records.map((r) => `${r.name} ${r.value}`)).toEqual(before);
  });

  it('zapis bez sudo – podpowiedź z sudo', () => {
    const { net, srv } = server();
    const r = saveFile(net, srv, '/etc/hosts', '127.0.0.1 localhost', false, act, ALL_PACKS);
    expect(r.error).toBe(true);
    expect(r.lines.map((l) => l.text)).toContain('sugestia: sudo nano /etc/hosts');
  });
});
