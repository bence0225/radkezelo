import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { matches, type SearchOption } from '../lib/search'

interface Props {
  options: SearchOption[]
  value: string
  onChange: (value: string) => void
  placeholder?: string
  required?: boolean
  /** Ha meg van adva, a lista elején egy "üres" választás áll (pl. "Összes" a szűrőknél). */
  emptyLabel?: string
  disabled?: boolean
}

// Ennél több sort nem rajzolunk ki egyszerre: aki ennyit lát, úgyis tovább gépel
const MAX_SHOWN = 100

// Kereshető legördülő a natív <select> helyett: begépelve név (és pl. cikkszám) szerint
// szűr, ékezettől függetlenül. Billentyűzettel is kezelhető (le/fel nyíl, Enter, Esc),
// és vonalkódolvasóval is működni fog, mert az is csak "begépeli" a kódot.
export function SearchSelect({ options, value, onChange, placeholder = 'Kezdj el gépelni…', required, emptyLabel, disabled }: Props) {
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [open, setOpen] = useState(false)
  // null: nem gépel, a mezőben a kiválasztott elem neve látszik
  const [query, setQuery] = useState<string | null>(null)
  const [active, setActive] = useState(0)

  const selected = options.find((o) => o.value === value)

  const { items, more } = useMemo(() => {
    const found = query ? options.filter((o) => matches(`${o.label} ${o.hint ?? ''}`, query)) : options
    const head: SearchOption[] = emptyLabel !== undefined && !query ? [{ value: '', label: emptyLabel }] : []
    return { items: [...head, ...found.slice(0, MAX_SHOWN)], more: Math.max(0, found.length - MAX_SHOWN) }
  }, [options, query, emptyLabel])

  // Kötelező mezőnél a böngésző saját űrlap-ellenőrzése akadályozza meg a mentést,
  // amíg nincs a listából kiválasztott elem (a puszta begépelt szöveg nem elég)
  useEffect(() => {
    inputRef.current?.setCustomValidity(required && !value ? 'Válassz egy elemet a listából.' : '')
  }, [required, value])

  // A billentyűzettel kijelölt sor mindig látszódjon
  useEffect(() => {
    if (open) listRef.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  function openList() {
    if (open) return
    setOpen(true)
    setActive(Math.max(0, items.findIndex((o) => o.value === value)))
  }

  function choose(o: SearchOption) {
    onChange(o.value)
    setQuery(null)
    setOpen(false)
  }

  function close() {
    // Szűrőnél a mező kiürítése = "Összes"
    if (query === '' && emptyLabel !== undefined && value) onChange('')
    setQuery(null)
    setOpen(false)
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (!open) openList()
      else setActive((a) => Math.min(a + 1, items.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => Math.max(a - 1, 0))
    } else if (e.key === 'Enter') {
      // Nyitott listánál az Enter választ, nem küldi el az űrlapot
      if (open && items[active]) {
        e.preventDefault()
        choose(items[active])
      }
    } else if (e.key === 'Escape' && open) {
      e.preventDefault()
      close()
    }
  }

  const listId = `${id}-list`

  return (
    <div className="combo">
      <input
        ref={inputRef}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && items[active] ? `${id}-${active}` : undefined}
        autoComplete="off"
        value={query ?? selected?.label ?? ''}
        placeholder={!value && emptyLabel ? emptyLabel : placeholder}
        disabled={disabled}
        onFocus={(e) => { e.target.select(); openList() }}
        onClick={openList}
        onBlur={close}
        onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(0) }}
        onKeyDown={onKeyDown}
      />
      {open && (
        <ul className="combo__list" role="listbox" id={listId} ref={listRef}>
          {items.map((o, i) => (
            <li
              key={o.value || '__empty'}
              id={`${id}-${i}`}
              role="option"
              aria-selected={o.value === value}
              className={`combo__option${i === active ? ' is-active' : ''}`}
              // mousedown-nál nem engedjük elvenni a fókuszt, különben a blur előbb bezárná a listát
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(o)}
              onMouseEnter={() => setActive(i)}
            >
              <div>{o.label}</div>
              {o.hint && <div className="combo__hint">{o.hint}</div>}
            </li>
          ))}
          {!items.length && <li className="combo__note">Nincs találat.</li>}
          {more > 0 && <li className="combo__note">és még {more} találat — pontosítsd a keresést</li>}
        </ul>
      )}
    </div>
  )
}
