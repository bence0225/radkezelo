/** Dátum és idő magyarul, röviden: "2026. dec. 16. 14:05". */
export function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString('hu-HU', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}
