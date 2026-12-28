/**
 * Limit Monitor — logika halaman.
 * Berkas sumber: src/app.ts. Hasil build (js/app.js) jangan diedit manual.
 * Build: npm run build
 */

interface WindowQuota {
  remaining_percent: number | null;
  resets_at: string | null;
}

interface Bucket {
  from: string;
  until?: string;
  request_count: number;
  partial?: boolean;
}

interface ModelGroup {
  model: string;
  request_count: number;
}

interface Usage {
  range: string;
  totals: { request_count: number; groups?: ModelGroup[] };
  buckets: Bucket[];
}

interface CheckData {
  session: WindowQuota | null;
  weekly: WindowQuota | null;
  purchased_usd: number;
  usage: Usage | null;
}

interface CheckResult {
  ok: boolean;
  key: string;
  error?: string;
  data?: CheckData;
}

interface CheckResponse {
  results?: CheckResult[];
  error?: string;
}

function byId<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`elemen #${id} tidak ditemukan`);
  return node as T;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string | null,
  text?: string | number | null,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = String(text);
  return node;
}

function color(pct: number): string {
  if (pct < 20) return '#EF4444';
  if (pct < 50) return '#FBBF24';
  return '#22C55E';
}

function statusPill(pct: number): HTMLElement {
  const tone = pct < 20 ? 'pill-bad' : pct < 50 ? 'pill-warn' : 'pill-ok';
  const label = pct < 20 ? 'kritis' : pct < 50 ? 'waspada' : 'aman';
  return el('span', `pill ${tone}`, label);
}

const ICON_KEY =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3 20 3m-3.5 3.5L20 10m-5.5-5.5L18 8"/></svg>';

function emptyState(text: string): HTMLElement {
  const box = el('div', 'empty');
  box.innerHTML = ICON_KEY;
  box.append(el('span', null, text));
  return box;
}

function skeleton(): HTMLElement {
  const box = el('div', 'skeleton');
  for (const cls of ['sk sk-wide', 'sk sk-half', 'sk']) box.append(el('div', cls));
  return box;
}

function countdown(iso: string | null | undefined): string {
  if (!iso) return 'waktu reset tidak tersedia';
  const ms = new Date(iso).getTime() - Date.now();
  if (!Number.isFinite(ms)) return 'waktu reset tidak tersedia';
  if (ms <= 0) return 'sudah reset, menunggu data baru';
  const h = Math.floor(ms / 3.6e6);
  const m = Math.floor((ms % 3.6e6) / 6e4);
  const short = h ? `${h} jam ${m} menit` : `${m} menit`;
  const at = new Date(iso).toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  return `reset dalam ${short} · ${at} WIB`;
}

function ring(pct: number | null | undefined, label: string, note: string): HTMLElement {
  const box = el('div', 'gauge');
  const p = Math.max(0, Math.min(100, Number(pct) || 0));
  const r = 30;
  const circ = 2 * Math.PI * r;
  box.innerHTML =
    `<svg width="80" height="80" viewBox="0 0 80 80" aria-hidden="true">
      <circle class="ring-bg" cx="40" cy="40" r="${r}" fill="none" stroke-width="8"/>
      <circle class="ring-fg" cx="40" cy="40" r="${r}" fill="none" stroke-width="8" stroke="${color(p)}"
        stroke-linecap="round" transform="rotate(-90 40 40)"
        stroke-dasharray="${circ}" stroke-dashoffset="${circ * (1 - p / 100)}"/>
    </svg>`;
  const info = el('div');
  info.append(
    el('div', 'val', `${p.toFixed(1)}%`),
    el('div', 'lbl', label),
    el('div', 'note', note),
    statusPill(p),
  );
  box.append(info);
  return box;
}

function barChart(buckets: Bucket[]): HTMLElement {
  const wrap = el('div', 'bars');
  const total = buckets.reduce((acc, b) => acc + (Number(b.request_count) || 0), 0);
  wrap.setAttribute('role', 'img');
  wrap.setAttribute('aria-label', `Grafik request per hari, total ${total.toLocaleString('id-ID')} request dalam ${buckets.length} hari`);
  const max = Math.max(1, ...buckets.map((b) => Number(b.request_count) || 0));
  for (const b of buckets) {
    const n = Number(b.request_count) || 0;
    const col = el('div', 'bar');
    const bar = el('i');
    bar.style.height = `${Math.max(3, (n / max) * 100)}%`;
    const day = b.from ? new Date(b.from) : null;
    const label = day ? `${day.getUTCDate()}/${day.getUTCMonth() + 1}` : '';
    bar.title = `${label}: ${n.toLocaleString('id-ID')} request`;
    col.append(bar, el('span', null, label));
    wrap.append(col);
  }
  return wrap;
}

function modelTable(groups: ModelGroup[]): HTMLElement {
  const totals = new Map<string, number>();
  for (const g of groups) {
    // Versi model (":1214", ":1017") digabung supaya satu model jadi satu baris.
    const name = String(g.model || 'lainnya').replace(/:[\w.-]+$/, '');
    totals.set(name, (totals.get(name) ?? 0) + (Number(g.request_count) || 0));
  }
  const rows = [...totals.entries()].sort((a, b) => b[1] - a[1]);
  const sum = rows.reduce((acc, [, n]) => acc + n, 0) || 1;
  const table = document.createElement('table');
  table.innerHTML = '<thead><tr><th>Model</th><th class="num">Request</th><th>Porsi</th></tr></thead>';
  const body = document.createElement('tbody');
  for (const [name, n] of rows) {
    const pct = (n / sum) * 100;
    const share = el('td');
    const bar = el('span', 'track');
    const fill = el('i', 'fill');
    fill.style.width = `${pct.toFixed(1)}%`;
    bar.append(fill);
    const cell = el('div', 'share');
    cell.append(bar, el('span', 'pct', `${pct.toFixed(1)}%`));
    share.append(cell);
    const tr = document.createElement('tr');
    tr.append(el('td', null, name), el('td', 'num', n.toLocaleString('id-ID')), share);
    body.append(tr);
  }
  table.append(body);
  return table;
}

function card(result: CheckResult): HTMLElement {
  const box = el('article', 'card');
  const head = el('div', 'card-head');
  head.append(el('h2', null, result.key));

  if (!result.ok || !result.data) {
    box.classList.add('err');
    head.append(el('span', 'meta', 'gagal'));
    box.append(head, el('p', null, result.error ?? 'terjadi kesalahan'));
    return box;
  }

  const checkedAt = new Date()
    .toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' })
    .replace('.', ':');
  head.append(el('span', 'meta', `dicek ${checkedAt} WIB`));

  const { session, weekly, purchased_usd: purchased, usage } = result.data;
  const gauges = el('div', 'gauges');
  gauges.append(
    ring(session?.remaining_percent, 'Jendela 5 jam', countdown(session?.resets_at)),
    ring(weekly?.remaining_percent, 'Kuota mingguan', countdown(weekly?.resets_at)),
  );

  const stats: Array<[string, string]> = [
    ['Total request 7 hari', (usage?.totals.request_count ?? 0).toLocaleString('id-ID')],
    ['Saldo kredit', `$${Number(purchased || 0).toFixed(2)}`],
  ];
  const strip = el('div', 'strip');
  strip.replaceChildren(
    ...stats.map(([k, v]) => {
      const s = el('div', 'stat');
      s.append(el('div', 'k', k), el('div', 'v', v));
      return s;
    }),
  );

  box.append(head, gauges, strip);

  const buckets = usage?.buckets ?? [];
  if (buckets.length) {
    box.append(el('h3', null, 'Request per hari (7 hari terakhir)'), barChart(buckets));
  }

  const groups = usage?.totals.groups ?? [];
  if (groups.length) {
    box.append(el('h3', null, 'Pemakaian per model'), modelTable(groups));
  }

  return box;
}

async function check(keys: string[]): Promise<CheckResult[]> {
  const res = await fetch('/api/check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ keys }),
  });
  const data = (await res.json().catch(() => ({ error: `HTTP ${res.status}` }))) as CheckResponse;
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data.results ?? [];
}

function boot(): void {
  const form = byId<HTMLFormElement>('form');
  const input = byId<HTMLTextAreaElement>('keys');
  const go = byId<HTMLButtonElement>('go');
  const results = byId<HTMLElement>('results');

  results.append(emptyState('Tempel API key di atas, lalu klik Cek limit.'));

  form.addEventListener('submit', async (event: SubmitEvent) => {
    event.preventDefault();
    const keys = input.value
      .split(/\r?\n|,/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (!keys.length) {
      results.replaceChildren(emptyState('Tempel dulu API key Anda di kotak atas.'));
      return;
    }

    go.disabled = true;
    go.textContent = 'Mengecek…';
    results.setAttribute('aria-busy', 'true');
    results.replaceChildren(...keys.map(skeleton));
    try {
      const list = await check(keys);
      results.replaceChildren(...list.map(card));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      results.replaceChildren(el('div', 'empty', `Gagal: ${message}`));
    } finally {
      results.setAttribute('aria-busy', 'false');
      go.disabled = false;
      go.textContent = 'Cek limit';
    }
  });
}

boot();
