// A választott téma már az első rajzolás előtt érvényes (nincs világos/sötét villanás).
// Külön fájlban, mert a Content-Security-Policy nem enged beágyazott (inline) szkriptet.
try { var t = localStorage.getItem('tema'); if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t } catch { /* privát mód */ }
