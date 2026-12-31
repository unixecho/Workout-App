"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { blockUser, cancelRequest, pokeFriend, removeFriend, reportUser, respondToRequest, sendFriendRequest, toggleFistBump } from "@/app/(tabs)/friends/actions";
import { GlassHeader, ProfileButton } from "@/components/glass/Header";
import { Icon } from "@/components/glass/Icon";
import { Seg, toast } from "@/components/glass/controls";
import { SaveProgress } from "@/components/guest/SaveProgress";
import { Sheet } from "@/components/Sheet";
import type { FeedItem } from "@/lib/feed";
import { useI18n } from "@/lib/i18n/client";
import { tapFeedback } from "@/lib/native";
import { createClient } from "@/lib/supabase/client";
import { useRun } from "@/lib/use-run";
import { useLiveFeed } from "./useLiveFeed";

export interface FriendCard { userId: string; handle: string; name: string; streak: number; relation: "friend" | "incoming" | "outgoing" }
type Found = { user_id: string; handle: string; display_name: string | null };
const REASONS = ["name", "harassment", "spam", "other"] as const;

/** Friends need someone who can be found again, so a guest saves their progress first. */
export function FriendsTab({ name, member }: { name: string; member: { feed: FeedItem[]; people: FriendCard[]; userId: string } | null }) {
  const { t } = useI18n();
  if (member) return <FriendsScreen {...member} name={name} />;
  return (
    <main className="gl-page">
      <GlassHeader title={t.friendsScreen.title} actions={<ProfileButton name={name} />} />
      <div className="gl-stack"><SaveProgress reason="friends" /></div>
    </main>
  );
}

function FriendsScreen({ feed, people, userId, name }: { feed: FeedItem[]; people: FriendCard[]; userId: string; name: string }) {
  const { locale, t } = useI18n();
  const f = t.friendsScreen;
  const [tab, setTab] = useState<"activity" | "friends">("activity");
  const [adding, setAdding] = useState(false);
  const [menu, setMenu] = useState<FriendCard | null>(null);
  const [step, setStep] = useState<"menu" | "report" | "block">("menu");
  const [poked, setPoked] = useState<ReadonlySet<string>>(new Set());
  const [busy, run] = useRun();
  const { items, setItems, fresh } = useLiveFeed(feed, userId, locale);
  const by = (r: FriendCard["relation"]) => people.filter((p) => p.relation === r);
  const [friends, incoming, outgoing] = [by("friend"), by("incoming"), by("outgoing")];

  const bump = (item: FeedItem) => {
    const flip = () => setItems((list) => list.map((i) => (i.eventId === item.eventId ? { ...i, bumpedByMe: !i.bumpedByMe, bumpCount: Math.max(0, i.bumpCount + (i.bumpedByMe ? -1 : 1)) } : i)));
    tapFeedback();
    flip();
    run(() => toggleFistBump(item.eventId, !item.bumpedByMe), flip);
  };
  const poke = (id: string) => {
    if (poked.has(id)) return;
    tapFeedback();
    setPoked((set) => new Set(set).add(id));
    run(() => pokeFriend(id), () => setPoked((set) => new Set([...set].filter((x) => x !== id))));
  };
  const openMenu = (p: FriendCard) => { setStep("menu"); setMenu(p); };
  const done = (action: (id: string) => Promise<unknown>, message?: string) => { const id = menu!.userId; setMenu(null); run(async () => { await action(id); if (message) toast(message, "ok"); }); };

  return (
    <main className="gl-page">
      <GlassHeader title={f.title} actions={<><button type="button" className="gl-iconbtn" aria-label={f.addFriend} onClick={() => setAdding(true)}><Icon name="plus" /></button><ProfileButton name={name} /></>} />
      <div className="gl-stack">
        <Seg label={f.title} value={tab} onChange={setTab} items={[
          { value: "activity", label: f.segmentActivity },
          { value: "friends", label: <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>{f.segmentFriends}{incoming.length > 0 && <span aria-label={f.pendingRequests(incoming.length)} style={{ minWidth: 18, padding: "0 5px", borderRadius: 9, background: "#d92d20", color: "#fff", fontSize: 11.5, fontWeight: 800, lineHeight: "18px" }}>{incoming.length > 9 ? "9+" : incoming.length}</span>}</span> },
        ]} />

        {tab === "activity" ? (items.length === 0 ? <Empty onAdd={() => setAdding(true)} /> : items.map((i) => (
          <article key={i.eventId} className={`gl-surf${i.type === "badge" ? " gl-surf--warm" : i.type === "poke" ? " gl-surf--accent" : ""}`} style={{ display: "flex", alignItems: "center", gap: 12, padding: 14, animation: fresh.has(i.eventId) ? "feed-in .45s cubic-bezier(.4,0,.2,1) both" : undefined }}>
            <Avatar name={i.name} glyph={i.type === "poke" ? "👊" : i.type === "friendship" ? "🤝" : i.type === "badge" ? "🏅" : undefined} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ margin: 0, lineHeight: 1.35 }}><b>{i.name}</b> {i.text}</p>
              <span className="gl-note">{i.context && <>{i.context} · </>}{i.when}</span>
              {i.type === "badge" && i.own && <Link href="/badges" className="gl-note" style={{ display: "block", padding: "6px 0", color: "var(--blue-ink)", fontWeight: 700 }}>{f.viewBadges}</Link>}
            </div>
            {(i.type === "session" || i.type === "badge") && <button type="button" className="gl-chip" aria-pressed={i.bumpedByMe} aria-label={f.bumpEvent(i.bumpCount)} onClick={() => bump(i)}>👊{i.bumpCount > 0 && <span style={{ marginInlineStart: 5 }}>{i.bumpCount}</span>}</button>}
            {i.type === "poke" && i.actorUserId && <button type="button" className="gl-btn gl-btn--small gl-btn--soft" disabled={poked.has(i.actorUserId)} onClick={() => poke(i.actorUserId!)}>{poked.has(i.actorUserId) ? <Icon name="check" size={16} /> : f.bumpBack}</button>}
          </article>
        ))) : (
          <>
            {incoming.length > 0 && <Group title={f.requests}>{incoming.map((p) => (
              <Person key={p.userId} p={p}>
                <button type="button" className="gl-btn gl-btn--small gl-btn--soft" disabled={busy} onClick={() => run(() => respondToRequest(p.userId, true))}>{f.accept}</button>
                <button type="button" className="gl-iconbtn" disabled={busy} aria-label={`${f.decline}: ${p.name}`} onClick={() => run(() => respondToRequest(p.userId, false))}><Icon name="close" size={18} /></button>
              </Person>
            ))}</Group>}
            {friends.length > 0 && <Group title={f.friendsSection}>{friends.map((p) => (
              <Person key={p.userId} p={p}>
                <span aria-label={t.player.streakNow(p.streak)} style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>🔥 {p.streak}</span>
                <button type="button" className="gl-iconbtn" aria-label={poked.has(p.userId) ? f.bumpedAria(p.name) : f.bumpAria(p.name)} disabled={poked.has(p.userId)} onClick={() => poke(p.userId)}>{poked.has(p.userId) ? <Icon name="check" size={18} /> : "👊"}</button>
                <button type="button" className="gl-iconbtn" style={{ background: "none", boxShadow: "none", marginInlineStart: -8 }} aria-label={f.options(p.name)} onClick={() => openMenu(p)}><Icon name="more" /></button>
              </Person>
            ))}</Group>}
            {outgoing.length > 0 && <Group title={f.sentSection}>{outgoing.map((p) => (
              <Person key={p.userId} p={p}><button type="button" className="gl-btn gl-btn--small" disabled={busy} onClick={() => run(() => cancelRequest(p.userId))}>{t.common.cancel}</button></Person>
            ))}</Group>}
            {people.length === 0 && <Empty onAdd={() => setAdding(true)} />}
          </>
        )}
      </div>

      <Sheet open={adding} onClose={() => setAdding(false)} title={f.addFriend}><Search known={new Set(people.map((p) => p.userId))} /></Sheet>

      <Sheet open={menu !== null} onClose={() => setMenu(null)} title={menu ? (step === "report" ? f.reportTitle : step === "block" ? f.blockTitle(menu.name) : menu.name) : ""}>
        {menu && step === "menu" && (
          <div className="gl-surf gl-surf--flush">
            <button type="button" className="gl-row" onClick={() => done(removeFriend)}><Icon name="minus" />{f.remove}</button>
            <button type="button" className="gl-row" onClick={() => setStep("report")}><Icon name="alert" />{f.report}</button>
            <button type="button" className="gl-row" style={{ color: "#ff8a80" }} onClick={() => setStep("block")}><Icon name="shield" />{f.block}</button>
          </div>
        )}
        {menu && step === "report" && <div className="gl-surf gl-surf--flush">{REASONS.map((r) => <button key={r} type="button" className="gl-row" onClick={() => done((id) => reportUser(id, r), f.reported)}>{f.reasons[r]}</button>)}</div>}
        {menu && step === "block" && (
          <div style={{ display: "grid", gap: 10 }}>
            <p className="gl-note" style={{ margin: "0 0 6px", fontSize: 15 }}>{f.blockBody}</p>
            <button type="button" className="gl-btn gl-btn--bad" onClick={() => done(blockUser, f.blocked)}>{f.block}</button>
            <button type="button" className="gl-btn" onClick={() => setMenu(null)}>{t.common.cancel}</button>
          </div>
        )}
      </Sheet>
    </main>
  );
}

/** Finds people by handle. Waits for a pause in typing before asking the server. */
function Search({ known }: { known: ReadonlySet<string> }) {
  const { t } = useI18n();
  const f = t.friendsScreen;
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ q: string; list: Found[] } | null>(null);
  const [sent, setSent] = useState<ReadonlySet<string>>(new Set());
  const [busy, run] = useRun();
  const latest = useRef("");
  const q = query.trim().replace(/^@/, "").toLowerCase();
  useEffect(() => {
    latest.current = q;
    if (q.length < 2) return;
    const timer = setTimeout(async () => {
      const { data } = await createClient().rpc("search_profiles", { q });
      if (latest.current === q) setFound({ q, list: (data ?? []) as Found[] });
    }, 260);
    return () => clearTimeout(timer);
  }, [q]);
  const list = found && q.length >= 2 ? found.list : [];
  return (
    <div style={{ minHeight: 240 }}>
      <label><span className="sr-only">{f.searchPlaceholder}</span><input className="gl-field" dir="ltr" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={31} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={f.searchPlaceholder} /></label>
      <p className="gl-note" style={{ margin: "8px 4px" }}>{f.searchHint}</p>
      {list.map((r) => {
        const state = sent.has(r.user_id) ? f.sent : known.has(r.user_id) ? f.added : null;
        return (
          <div key={r.user_id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 0" }}>
            <Avatar name={r.display_name ?? r.handle} />
            <span style={{ flex: 1, minWidth: 0 }}><b>{r.display_name ?? r.handle}</b><bdi className="gl-note" style={{ display: "block" }}>@{r.handle}</bdi></span>
            <button type="button" className="gl-btn gl-btn--small gl-btn--soft" disabled={busy || state !== null} onClick={() => run(async () => { await sendFriendRequest(r.user_id); setSent((s) => new Set(s).add(r.user_id)); })}>{state ?? f.add}</button>
          </div>
        );
      })}
      {found?.q === q && q.length >= 2 && list.length === 0 && <p role="status" className="gl-note" style={{ textAlign: "center", padding: 16 }}>{f.noResults}</p>}
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return <section><h2 className="gl-label">{title}</h2><div className="gl-surf gl-surf--flush">{children}</div></section>;
}
function Person({ p, children }: { p: FriendCard; children: React.ReactNode }) {
  return <div className="gl-row gl-row--line" style={{ paddingInlineEnd: 10 }}><Avatar name={p.name} /><span style={{ flex: 1, minWidth: 0 }}><b style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis" }}>{p.name}</b><bdi className="gl-note">@{p.handle}</bdi></span>{children}</div>;
}
function Avatar({ name, glyph }: { name: string; glyph?: string }) {
  return <span aria-hidden className="gl-chipicon" style={{ borderRadius: 99, fontWeight: 800, fontSize: glyph ? 19 : 16 }}>{glyph ?? name.trim().slice(0, 1).toUpperCase()}</span>;
}
function Empty({ onAdd }: { onAdd: () => void }) {
  const { t } = useI18n();
  return (
    <section className="gl-surf" style={{ display: "grid", justifyItems: "center", gap: 10, padding: "36px 24px", textAlign: "center" }}>
      <span aria-hidden style={{ fontSize: 42 }}>🤝</span>
      <h2 style={{ margin: 0, fontSize: 20 }}>{t.friendsScreen.emptyTitle}</h2>
      <p style={{ margin: 0, color: "var(--ink-dim)", lineHeight: 1.5 }}>{t.friendsScreen.emptyBlurb}</p>
      <button type="button" className="gl-btn gl-btn--main" style={{ marginTop: 8 }} onClick={onAdd}><Icon name="plus" size={18} />{t.friendsScreen.addFriend}</button>
    </section>
  );
}
