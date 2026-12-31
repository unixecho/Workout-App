"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Glass } from "glisse";
import { useI18n } from "@/lib/i18n/client";
import { Icon } from "./Icon";

/**
 * The floating glass bar on every screen: eyebrow, title, actions. `back`
 * is a path, or true for "wherever you came from".
 */
export function GlassHeader({ title, eyebrow, back, close, actions, children }: {
  title: ReactNode;
  eyebrow?: ReactNode;
  back?: string | true;
  close?: string;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const router = useRouter();
  const { t } = useI18n();
  const leading = close ?? back;
  return (
    <header className="gl-top">
      <Glass className={`gl-top__bar${leading ? " gl-top__bar--back" : ""}`}>
        {leading === true ? (
          <button type="button" className="gl-iconbtn" aria-label={t.common.back} onClick={() => router.back()}><Icon name="back" flip /></button>
        ) : leading ? (
          <Link className="gl-iconbtn" aria-label={close ? t.common.close : t.common.back} href={leading}><Icon name={close ? "close" : "back"} flip={!close} /></Link>
        ) : null}
        <div className="gl-top__text">
          {eyebrow && <div className="gl-top__eyebrow">{eyebrow}</div>}
          <h1 className="gl-top__title">{title}</h1>
        </div>
        {actions && <div className="gl-top__actions">{actions}</div>}
      </Glass>
      {children}
    </header>
  );
}

/** The person's own corner: opens Profile. */
export function ProfileButton({ name }: { name: string }) {
  const { t } = useI18n();
  return (
    <Link href="/profile" className="gl-iconbtn gl-iconbtn--accent" aria-label={t.tabs.profile} style={{ fontWeight: 800, fontSize: 16 }}>
      {name.trim().slice(0, 1).toUpperCase() || <Icon name="user" />}
    </Link>
  );
}
