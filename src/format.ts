export function formatIDR(value: number): string {
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(Math.round(value));
  const s = abs.toString();
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 === 0) out += '.';
    out += s[i];
  }
  return `${sign}Rp ${out}`;
}

export function formatCompact(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1).replace('.0', '')} M`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace('.0', '')} jt`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(0)} rb`;
  return `${Math.round(value)}`;
}

export function parseAmountInput(text: string): number {
  const digits = text.replace(/[^0-9]/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

export function todayISO(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

export function formatDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return `${d} ${MONTHS[m - 1] ?? ''} ${y}`;
}

export function formatDateShort(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  return `${d} ${MONTHS[m - 1] ?? ''}`;
}

export function relativeDay(dateStr: string): string {
  const t = todayISO();
  if (dateStr === t) return 'Hari ini';
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  if (dateStr === y) return 'Kemarin';
  return formatDate(dateStr);
}

export function formatBytes(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)} MB`;
  if (n >= 1_000) return `${Math.round(n / 1000)} KB`;
  return `${n} B`;
}

export function sourceLabel(source: string): string {
  switch (source) {
    case 'notification':
      return 'Notifikasi';
    case 'mirage_camera':
      return 'Mirage · Kamera';
    case 'mirage_share':
      return 'Mirage · Share';
    case 'mirage_gallery':
      return 'Mirage · Galeri';
    case 'whistle':
      return 'Whistle · Suara';
    case 'manual':
      return 'Manual';
    default:
      return source;
  }
}

export function sourceTone(source: string): 'accent' | 'success' | 'warning' | 'default' {
  if (source.startsWith('mirage')) return 'accent';
  if (source === 'whistle') return 'success';
  if (source === 'notification') return 'warning';
  return 'default';
}
