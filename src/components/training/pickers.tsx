"use client";

import { Icon, type IconName } from "@/components/glass/Icon";
import { weekdayDisplayOrder } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/client";
import { GEAR } from "@/lib/validation";

const PLACES = [["full_gym", "dumbbell"], ["basic", "pin"], ["park", "globe"], ["none", "user"]] as const satisfies readonly (readonly [string, IconName])[];

/** Where you train: decides every exercise the plan may use. */
export function PlacePicker({ value, onChange }: { value: string | null; onChange: (place: string) => void }) {
  const { t } = useI18n();
  return (
    <div style={{ display: "grid", gap: 8 }}>
      {PLACES.map(([place, icon]) => (
        <button key={place} type="button" className="pick" aria-pressed={value === place} onClick={() => onChange(place)}>
          <span className="gl-chipicon"><Icon name={icon} /></span>
          <span style={{ flex: 1 }}><b>{t.places[place]}</b><span className="gl-note" style={{ display: "block" }}>{t.placeBlurbs[place]}</span></span>
          {value === place && <Icon name="check" size={20} />}
        </button>
      ))}
    </div>
  );
}

/** What is actually at home, so nobody with only bands gets barbell squats. */
export function GearPicker({ value, onChange }: { value: string[]; onChange: (gear: string[]) => void }) {
  const { t } = useI18n();
  return (
    <div>
      <p style={{ margin: "0 0 4px", fontWeight: 700 }} id="gear">{t.gear.title}</p>
      <p className="gl-note" style={{ margin: "0 0 10px" }}>{t.gear.body}</p>
      <div className="gl-chips" role="group" aria-labelledby="gear">
        {GEAR.map((g) => <button key={g} type="button" className="gl-chip" aria-pressed={value.includes(g)} onClick={() => onChange(value.includes(g) ? value.filter((x) => x !== g) : [...value, g])}>{t.gear.items[g]}</button>)}
      </div>
    </div>
  );
}

export function Choices<T extends string>({ items, value, onChange }: { items: { value: T; title: string; body?: string }[]; value: T | null; onChange: (v: T) => void }) {
  return (
    <div style={{ display: "grid", gap: 8 }}>
      {items.map((i) => (
        <button key={i.value} type="button" className="pick" aria-pressed={value === i.value} onClick={() => onChange(i.value)}>
          <span style={{ flex: 1 }}><b>{i.title}</b>{i.body && <span className="gl-note" style={{ display: "block" }}>{i.body}</span>}</span>
          {value === i.value && <Icon name="check" size={20} />}
        </button>
      ))}
    </div>
  );
}
export function DayPicker({ days, onChange }: { days: number[]; onChange: (days: number[]) => void }) {
  const { locale, t } = useI18n();
  return (
    <div role="group" aria-label={t.profile.trainingDays} style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 6 }}>
      {weekdayDisplayOrder(locale).map((i) => (
        <button key={i} type="button" className="gl-chip" style={{ padding: 0, height: 48, justifyContent: "center" }} aria-pressed={days.includes(i)} onClick={() => onChange(days.includes(i) ? days.filter((x) => x !== i) : [...days, i].sort((a, b) => a - b))}><span aria-hidden>{t.today.weekLetters[i]}</span><span className="sr-only">{t.plan.dayLong[i]}</span></button>
      ))}
    </div>
  );
}
