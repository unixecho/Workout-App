"use client";

import Link from "next/link";
import { GetApp } from "@/components/GetApp";
import { useEffect, useState, type ReactNode } from "react";
import { regenerateWeek } from "@/app/(tabs)/plan/actions";
import { unblockUser } from "@/app/(tabs)/friends/actions";
import { deleteAccount, updateBodyStats, updateCoach, updateIdentity, updateNotificationPref, updateTraining, updateUnits, updateVisibility } from "@/app/(tabs)/profile/actions";
import { GlassHeader } from "@/components/glass/Header";
import { Icon, type IconName } from "@/components/glass/Icon";
import { Seg, Toggle, toast } from "@/components/glass/controls";
import { SaveProgress } from "@/components/guest/SaveProgress";
import { Sheet } from "@/components/Sheet";
import { StatSlider } from "@/components/StatSlider";
import { Choices, DayPicker, GearPicker, PlacePicker } from "@/components/training/pickers";
import { saveMyData } from "@/lib/device";
import { signOut } from "@/lib/auth-client";
import { setLocale } from "@/lib/i18n/actions";
import { useI18n } from "@/lib/i18n/client";
import { reminderState, turnOffReminders, turnOnReminders, type ReminderState } from "@/lib/reminders";
import { LEVELS, type Level } from "@/lib/plan/level";
import { heightText, weightText, type UnitPref, inchRows, poundRows } from "@/lib/units";
import { useRun } from "@/lib/use-run";
import { cleanHandle } from "@/lib/handle";
import { LIMITATIONS, TONES, type Tone } from "@/lib/validation";

const GOALS = ["lose_weight", "build_muscle", "get_stronger", "endurance", "stay_healthy"];
const HOURS = Array.from({ length: 24 }, (_, h) => h);
type PrefKey = "workout_reminder_enabled" | "streak_risk_enabled" | "fuel_enabled" | "friend_activity_enabled" | "badge_earned_enabled";
type Panel = null | "identity" | "body" | "goal" | "level" | "days" | "place" | "limits" | "tone" | "why" | "hours" | "blocked" | "delete";

interface Props {
  isGuest: boolean; displayName: string; handle: string; email: string; joined: string;
  stats: { streak: number; badges: number; workouts: number };
  body: { age: number | null; heightCm: number | null; weightKg: number | null };
  unit: UnitPref; goal: string; level: Level; days: number[]; place: string; gear: string[]; limitations: string[];
  coach: { tone: Tone; why: string; quietStart: number; quietEnd: number; reminderHour: number };
  notif: Record<PrefKey, boolean>; visibility: "friends" | "private"; blocked: { id: string; name: string }[];
}

export function ProfileScreen(p: Props) {
  const { locale, t } = useI18n();
  const s = t.profile;
  const [busy, run] = useRun();
  const [panel, setPanel] = useState<Panel>(null);
  const [notif, setNotif] = useState(p.notif);
  const [unit, setUnit] = useState(p.unit);
  const [visibility, setVisibility] = useState(p.visibility);
  const [push, setPush] = useState<ReminderState | null>(null);
  const [d, setD] = useState(() => draftOf(p));
  const [reason, setReason] = useState<"taken" | "invalid" | null>(null);
  const set = (part: Partial<ReturnType<typeof draftOf>>) => setD((x) => ({ ...x, ...part }));
  const open = (next: Panel) => { setD(draftOf(p)); setReason(null); setPanel(next); };
  const close = () => setPanel(null);
  const save = (action: () => Promise<unknown>) => run(async () => { await action(); setPanel(null); toast(t.common.saved, "ok"); });
  /** Anything that changes what you can train rebuilds the days still ahead. */
  const saveTraining = (fields: Parameters<typeof updateTraining>[0], full = false) => run(async () => { await updateTraining(fields); await regenerateWeek(full); setPanel(null); toast(s.weekRebuilt, "ok"); });
  useEffect(() => { reminderState().then(setPush, () => setPush("unsupported")); }, []);
  const hour = (h: number) => `${String(h).padStart(2, "0")}:00`;
  const pref = (key: PrefKey) => (on: boolean) => { setNotif((n) => ({ ...n, [key]: on })); run(() => updateNotificationPref(key, on), () => setNotif((n) => ({ ...n, [key]: !on }))); };
  const switchPush = (on: boolean) => run(async () => {
    const next = on ? await turnOnReminders() : await turnOffReminders();
    setPush(next);
    toast(next === "on" ? (on ? s.pushOn : s.pushInSettings) : next === "blocked" ? s.pushBlocked : s.pushOff, next === "blocked" ? "bad" : "ok");
  });

  return (
    <main className="gl-page">
      <GlassHeader back="/today" title={t.tabs.profile} />
      <div className="gl-stack">
        <section className="gl-surf" style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span aria-hidden style={{ width: 66, height: 66, flex: "none", borderRadius: 99, display: "grid", placeItems: "center", fontSize: 25, fontWeight: 800, background: "linear-gradient(135deg, rgba(61,139,253,.55), rgba(48,209,88,.4))" }}>{p.displayName.trim().slice(0, 1).toUpperCase() || "?"}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 style={{ margin: 0, fontSize: 21, overflow: "hidden", textOverflow: "ellipsis" }}>{p.displayName}</h2>
            <span className="gl-note">{p.isGuest ? s.guestLabel : <bdi>@{p.handle}</bdi>}</span>
            <span className="gl-note" style={{ display: "block" }}>{s.joined(p.joined)}</span>
          </div>
          <button type="button" className="gl-iconbtn" aria-label={s.editName} onClick={() => open("identity")}><Icon name="edit" size={18} /></button>
        </section>
        <div className="tiles">{([[`🔥 ${p.stats.streak}`, s.statStreak], [p.stats.badges, s.statBadges], [p.stats.workouts, s.statWorkouts]] as const).map(([n, label]) => <div key={label} className="tile"><b>{n}</b><span>{label}</span></div>)}</div>
        {p.isGuest && <SaveProgress reason="profile" />}

        <Group title={s.groupCoach}>
          <Row icon="target" label={s.why} value={p.coach.why || s.whyEmpty} onClick={() => open("why")} />
          <Row icon="bolt" label={s.tone} value={s.tones[p.coach.tone].name} onClick={() => open("tone")} />
          <Row icon="moon" label={s.hours} value={s.hoursValue(hour(p.coach.reminderHour), hour(p.coach.quietStart), hour(p.coach.quietEnd))} onClick={() => open("hours")} />
        </Group>

        <Group title={s.groupTraining}>
          <Row icon="trophy" label={s.goal} value={s.goals[p.goal] ?? "–"} onClick={() => open("goal")} />
          <Row icon="bolt" label={t.level.label} value={t.level.names[p.level]} onClick={() => open("level")} />
          <Row icon="plan" label={s.availability} value={s.daysPerWeek(p.days.length)} onClick={() => open("days")} />
          <Row icon="pin" label={s.equipment} value={t.places[p.place as keyof typeof t.places] ?? p.place} onClick={() => open("place")} />
          <Row icon="shield" label={s.limitations} value={p.limitations.map((l) => s.limitTags[l] ?? l).join(", ") || s.none} onClick={() => open("limits")} />
          <Row icon="user" label={s.bodyStats} value={[p.body.age && `${p.body.age} ${s.yrs}`, p.body.heightCm && heightText(p.body.heightCm, unit, s.cm), p.body.weightKg && weightText(p.body.weightKg, unit, t)].filter(Boolean).join(" · ") || "–"} onClick={() => open("body")} />
        </Group>

        <Group title={s.groupNotifications}>
          <div className="gl-row gl-row--line">
            <span className="gl-chipicon"><Icon name="bell" size={18} /></span>
            <span style={{ flex: 1 }}><b style={{ fontWeight: 600 }}>{s.pushLabel}</b><span className="gl-note" style={{ display: "block" }}>{push ? s.pushStates[push] : "…"}</span></span>
            {(push === "on" || push === "off") && <Toggle label={s.pushLabel} on={push === "on"} onChange={switchPush} />}
          </div>
          {([["workout_reminder_enabled", s.notifReminder], ["streak_risk_enabled", s.notifStreak], ["fuel_enabled", s.notifFuel], ["friend_activity_enabled", s.notifFriendActivity], ["badge_earned_enabled", s.notifBadgeEarned]] as const).map(([key, label]) => (
            <div key={key} className="gl-row gl-row--line"><span style={{ flex: 1 }}>{label}</span><Toggle label={label} on={notif[key]} onChange={pref(key)} /></div>
          ))}
        </Group>

        <section>
          <h2 className="gl-label">{s.groupApp}</h2>
          <GetApp />
          <div className="gl-surf" style={{ display: "grid", gap: 14 }}>
            <div style={{ display: "grid", gap: 8 }}><span className="gl-note">{s.language}</span><Seg label={s.language} value={locale} onChange={(l) => run(() => setLocale(l))} items={[{ value: "en", label: "English" }, { value: "he", label: "עברית" }]} /></div>
            <div style={{ display: "grid", gap: 8 }}><span className="gl-note">{s.units}</span><Seg label={s.units} value={unit} onChange={(u) => { const was = unit; setUnit(u); run(() => updateUnits(u), () => setUnit(was)); }} items={[{ value: "metric", label: s.metric }, { value: "imperial", label: s.imperial }]} /></div>
            {!p.isGuest && <div style={{ display: "grid", gap: 8 }}><span className="gl-note">{s.activityVisibility}</span><Seg label={s.activityVisibility} value={visibility} onChange={(v) => { const was = visibility; setVisibility(v); run(() => updateVisibility(v), () => setVisibility(was)); }} items={[{ value: "friends", label: s.visFriends }, { value: "private", label: s.visPrivate }]} /></div>}
          </div>
        </section>

        <Group title={s.groupAccount}>
          {!p.isGuest && <div className="gl-row gl-row--line"><span style={{ flex: 1 }}>{s.email}</span><bdi className="gl-note" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{p.email}</bdi></div>}
          {p.blocked.length > 0 && <Row icon="shield" label={s.blockedPeople} value={String(p.blocked.length)} onClick={() => open("blocked")} />}
          <button type="button" className="gl-row gl-row--line" disabled={busy} onClick={() => run(saveMyData)}><span className="gl-chipicon"><Icon name="share" size={18} /></span><span style={{ flex: 1 }}>{s.exportData}</span></button>
          {(["privacy", "terms", "accessibility"] as const).map((page) => <Link key={page} className="gl-row gl-row--line" href={`/legal/${page}`} prefetch={false}><span style={{ flex: 1 }}>{t.legal.titles[page]}</span><Chevron /></Link>)}
        </Group>

        {!p.isGuest && <button type="button" className="gl-btn" onClick={() => run(signOut)}><Icon name="out" size={18} />{s.signOut}</button>}
        <button type="button" className="gl-btn gl-btn--bad" onClick={() => open("delete")}>{p.isGuest ? s.deleteGuest : s.deleteAccount}</button>
        <p className="gl-note" style={{ textAlign: "center", margin: 0 }}>RepUp 2.0</p>
      </div>

      <Sheet open={panel === "identity"} onClose={close} title={s.editName}>
        <form style={{ display: "grid", gap: 14 }} onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await updateIdentity(d.name, d.handle); if (r.ok) { close(); toast(t.common.saved, "ok"); } else setReason(r.reason); }); }}>
          <label style={{ display: "grid", gap: 6 }}><span className="gl-note">{s.nameLabel}</span><input className="gl-field" maxLength={40} required value={d.name} onChange={(e) => set({ name: e.target.value })} /></label>
          {!p.isGuest && <label style={{ display: "grid", gap: 6 }}><span className="gl-note">{s.handleLabel}</span><input className="gl-field" dir="ltr" autoCapitalize="none" spellCheck={false} maxLength={30} minLength={3} required value={d.handle} onChange={(e) => { setReason(null); set({ handle: cleanHandle(e.target.value) }); }} /></label>}
          {reason && <p role="alert" style={{ margin: 0, color: "#ff8a80", fontWeight: 600 }}>{s.handleProblems[reason]}</p>}
          <SaveButton busy={busy} submit />
        </form>
      </Sheet>

      <Sheet open={panel === "why"} onClose={close} title={s.why}>
        <form style={{ display: "grid", gap: 14 }} onSubmit={(e) => { e.preventDefault(); save(() => updateCoach({ why: d.why.trim() || null })); }}>
          <label style={{ display: "grid", gap: 8 }}><span className="gl-note" style={{ fontSize: 15 }}>{s.whyBody}</span><textarea className="gl-field" rows={3} maxLength={160} value={d.why} placeholder={s.whyPlaceholder} onChange={(e) => set({ why: e.target.value })} /></label>
          <SaveButton busy={busy} submit />
        </form>
      </Sheet>

      <Sheet open={panel === "tone"} onClose={close} title={s.tone}>
        <Choices items={TONES.map((tone) => ({ value: tone, title: s.tones[tone].name, body: s.tones[tone].example }))} value={d.tone} onChange={(tone) => set({ tone })} />
        <SaveButton busy={busy} onClick={() => save(() => updateCoach({ tone: d.tone }))} />
      </Sheet>

      <Sheet open={panel === "hours"} onClose={close} title={s.hours}>
        <div style={{ display: "grid", gap: 14 }}>
          {([["reminderHour", s.reminderAt], ["quietStart", s.quietFrom], ["quietEnd", s.quietTo]] as const).map(([key, label]) => (
            <label key={key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}><span>{label}</span>
              <select className="gl-field" dir="ltr" style={{ width: 120 }} value={d[key]} onChange={(e) => set({ [key]: Number(e.target.value) })}>{HOURS.map((h) => <option key={h} value={h}>{hour(h)}</option>)}</select>
            </label>
          ))}
          <p className="gl-note" style={{ margin: 0 }}>{s.quietBody}</p>
        </div>
        <SaveButton busy={busy} onClick={() => save(() => updateCoach({ reminderHour: d.reminderHour, quietStart: d.quietStart, quietEnd: d.quietEnd }))} />
      </Sheet>

      <Sheet open={panel === "level"} onClose={close} title={t.level.label}>
        <Choices items={LEVELS.map((l) => ({ value: l, title: t.level.names[l], body: t.level.blurbs[l] }))} value={d.level} onChange={(level) => set({ level })} />
        <SaveButton busy={busy} label={s.saveRebuild} onClick={() => saveTraining({ experience: d.level }, true)} />
      </Sheet>

      <Sheet open={panel === "goal"} onClose={close} title={s.goal}>
        <Choices items={GOALS.map((g) => ({ value: g, title: s.goals[g] }))} value={d.goal} onChange={(goal) => set({ goal })} />
        <SaveButton busy={busy} label={s.saveRebuild} onClick={() => saveTraining({ goal: d.goal })} />
      </Sheet>

      <Sheet open={panel === "days"} onClose={close} title={s.trainingDays}>
        <DayPicker days={d.days} onChange={(days) => set({ days })} />
        <p className="gl-note" style={{ textAlign: "center" }}>{s.daysPerWeek(d.days.length)}</p>
        <SaveButton busy={busy} label={s.saveRebuild} disabled={d.days.length === 0} onClick={() => saveTraining({ weekdayAvailability: d.days }, true)} />
      </Sheet>

      <Sheet open={panel === "place"} onClose={close} title={s.equipment}>
        <PlacePicker value={d.place} onChange={(place) => set({ place })} />
        {d.place === "basic" && <div style={{ marginTop: 16 }}><GearPicker value={d.gear} onChange={(gear) => set({ gear })} /></div>}
        <SaveButton busy={busy} label={s.saveRebuild} onClick={() => saveTraining({ equipment: d.place, gear: d.place === "basic" ? d.gear : [] })} />
      </Sheet>

      <Sheet open={panel === "limits"} onClose={close} title={s.limitations}>
        <p className="gl-note" style={{ marginTop: 0, fontSize: 15 }}>{s.limitationsBlurb}</p>
        <div className="gl-chips">{LIMITATIONS.map((l) => <button key={l} type="button" className="gl-chip" aria-pressed={d.limits.includes(l)} onClick={() => set({ limits: d.limits.includes(l) ? d.limits.filter((x) => x !== l) : [...d.limits, l] })}>{s.limitTags[l] ?? l}</button>)}</div>
        <SaveButton busy={busy} label={s.saveRebuild} onClick={() => saveTraining({ limitations: d.limits })} />
      </Sheet>

      <Sheet open={panel === "body"} onClose={close} title={s.bodyStats}>
        <StatSlider label={s.age} value={d.age} min={13} max={90} format={(v) => `${v} ${s.yrs}`} onChange={(age) => set({ age })} />
        <StatSlider label={s.height} value={d.height} min={120} max={220} format={(v) => heightText(v, unit, s.cm)} options={unit === "imperial" ? inchRows(120, 220) : undefined} onChange={(height) => set({ height })} />
        <StatSlider label={s.weight} value={d.weight} min={35} max={200} step={0.5} format={(v) => weightText(v, unit, t)} options={unit === "imperial" ? poundRows(35, 200) : undefined} onChange={(weight) => set({ weight })} />
        <SaveButton busy={busy} onClick={() => save(() => updateBodyStats(d.age, Math.round(d.height), d.weight))} />
      </Sheet>

      <Sheet open={panel === "blocked"} onClose={close} title={s.blockedPeople}>
        <div className="gl-surf gl-surf--flush">{p.blocked.map((b) => <div key={b.id} className="gl-row gl-row--line"><span style={{ flex: 1 }}>{b.name}</span><button type="button" className="gl-btn gl-btn--small" disabled={busy} onClick={() => save(() => unblockUser(b.id))}>{s.unblock}</button></div>)}</div>
      </Sheet>

      <Sheet open={panel === "delete"} onClose={close} title={s.deleteTitle}>
        <p style={{ marginTop: 0, color: "var(--ink-dim)", lineHeight: 1.5 }}>{p.isGuest ? s.deleteGuestBody : s.deleteBlurb}</p>
        <div style={{ display: "grid", gap: 10 }}>
          {!p.isGuest && <label style={{ display: "grid", gap: 6 }}><span className="gl-note">{s.typeHandle(p.handle)}</span><input className="gl-field" dir="ltr" autoCapitalize="none" autoComplete="off" spellCheck={false} value={d.confirm} onChange={(e) => set({ confirm: e.target.value })} /></label>}
          <button type="button" className="gl-btn gl-btn--bad" disabled={busy || (!p.isGuest && d.confirm.trim().toLowerCase() !== p.handle)} onClick={() => run(() => deleteAccount(d.confirm))}>{busy ? s.deleting : s.deleteForever}</button>
          <button type="button" className="gl-btn" onClick={close}>{t.common.cancel}</button>
        </div>
      </Sheet>
    </main>
  );
}

const draftOf = (p: Props) => ({
  name: p.displayName, handle: p.handle, why: p.coach.why, tone: p.coach.tone as Tone, reminderHour: p.coach.reminderHour, quietStart: p.coach.quietStart, quietEnd: p.coach.quietEnd,
  goal: p.goal, level: p.level, days: p.days, place: p.place, gear: p.gear, limits: p.limitations, age: p.body.age ?? 28, height: p.body.heightCm ?? 172, weight: p.body.weightKg ?? 72, confirm: "",
});

function Group({ title, children }: { title: string; children: ReactNode }) {
  return <section><h2 className="gl-label">{title}</h2><div className="gl-surf gl-surf--flush">{children}</div></section>;
}
const Chevron = () => <span style={{ color: "var(--ink-faint)" }}><Icon name="next" size={18} flip /></span>;
function Row({ icon, label, value, onClick }: { icon: IconName; label: string; value: string; onClick: () => void }) {
  return (
    <button type="button" className="gl-row gl-row--line" onClick={onClick}>
      <span className="gl-chipicon"><Icon name={icon} size={18} /></span>
      <span style={{ flex: 1, minWidth: 0 }}><span style={{ fontWeight: 600 }}>{label}</span><span className="gl-note" style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis" }}>{value}</span></span>
      <Chevron />
    </button>
  );
}
function SaveButton({ busy, onClick, submit = false, disabled = false, label }: { busy: boolean; onClick?: () => void; submit?: boolean; disabled?: boolean; label?: string }) {
  const { t } = useI18n();
  return <button type={submit ? "submit" : "button"} className="gl-btn gl-btn--main gl-btn--wide" style={{ marginTop: submit ? 0 : 18 }} disabled={busy || disabled} onClick={onClick}>{busy ? t.common.saving : (label ?? t.common.save)}</button>;
}
