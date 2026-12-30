import { Field } from '../../components/ui'
import { fmtNum } from '../../lib/packaging'
import type { PackagingEditorState } from './usePackagingEditor'

// A termék-űrlap csomagolási része: szintek (karton, raklap …) és a "szokásos beérkezés"
export function PackagingEditor({ ed, base }: { ed: PackagingEditorState; base: string }) {
  const { packs, bases } = ed
  return (
    <>
      <fieldset className="packs">
        <legend>Csomagolás (opcionális)</legend>
        {!packs.length && (
          <p className="packs__empty muted">Csak {base}ban kezelve. Ha kartonban, raklapon is érkezik, add hozzá a szinteket.</p>
        )}
        {packs.map((r, i) => (
          <div className="packs__row" key={r.key}>
            <input aria-label="Csomagolás neve" placeholder="pl. karton" value={r.nev} required
              onChange={(e) => ed.update(r.key, { nev: e.target.value })} />
            <span className="packs__eq">=</span>
            <input aria-label="Tartalom" type="number" min="0" step="any" placeholder="db" value={r.tartalom} required
              onChange={(e) => ed.update(r.key, { tartalom: e.target.value })} />
            <select aria-label="Mértékegység" value={r.ref} onChange={(e) => ed.update(r.key, { ref: Number(e.target.value) })}>
              <option value={0}>{base}</option>
              {packs.slice(0, i).map((o) => <option key={o.key} value={o.key}>{o.nev.trim() || '(névtelen)'}</option>)}
            </select>
            <button type="button" className="link danger packs__remove" aria-label="Szint törlése" title="Szint törlése"
              onClick={() => ed.remove(r.key)}>×</button>
            {r.ref !== 0 && Number.isFinite(bases.get(r.key)) && !!bases.get(r.key) && (
              <small className="packs__hint">= {fmtNum(bases.get(r.key)!)} {base}</small>
            )}
          </div>
        ))}
        <button type="button" className="link" onClick={ed.add}>+ Csomagolási szint hozzáadása</button>
      </fieldset>
      {!!packs.length && (
        <Field label="Szokásos beérkezés (a Bevételezés ezt ajánlja)">
          <select value={ed.defaultKey} onChange={(e) => ed.setDefaultKey(Number(e.target.value))}>
            <option value={0}>{base}</option>
            {packs.map((r) => <option key={r.key} value={r.key}>{r.nev.trim() || '(névtelen)'}</option>)}
          </select>
        </Field>
      )}
    </>
  )
}
