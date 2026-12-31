import { Component, useEffect, type ComponentType, type ReactNode } from "react";
import ErrorPage from "@/app/error";
import { AuthNotice } from "@/components/auth/AuthNotice";
import { BadgesScreen } from "@/components/badges/BadgesScreen";
import { FriendsTab } from "@/components/friends/FriendsScreen";
import { FuelScreen } from "@/components/fuel/FuelScreen";
import { Toaster } from "@/components/glass/controls";
import { Icon } from "@/components/glass/Icon";
import { AppEffects } from "@/components/glass/motion";
import { WelcomeScreen } from "@/components/guest/WelcomeScreen";
import { LegalDoc } from "@/components/LegalDoc";
import { LibraryBrowse } from "@/components/library/LibraryBrowse";
import { LibraryDetail } from "@/components/library/LibraryDetail";
import { NativeBridge } from "@/components/NativeBridge";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { PlanScreen } from "@/components/plan/PlanScreen";
import { ProfileScreen } from "@/components/profile/ProfileScreen";
import { SessionEditorScreen } from "@/components/sessions/SessionEditorScreen";
import { ScreenSkeleton } from "@/components/Skeleton";
import { StatsScreen } from "@/components/stats/StatsScreen";
import { TabBar } from "@/components/TabBar";
import { TodayScreen } from "@/components/today/TodayScreen";
import { WorkoutPlayer } from "@/components/workout/WorkoutPlayer";
import { I18nProvider, useI18n } from "@/lib/i18n/client";
import { LEGAL_PAGES } from "@/lib/legal/text";
import { useLocale } from "./locale";
import { pending, waitingWorkout } from "./queue";
import { navigate, usePath } from "./router";
import { tryAgain } from "./server";
import { load, read, savedRecently, saveForLater, stateOf, useStore, type Props } from "./store";

/** Each screen gets exactly the props the website's page would give it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- every screen has its own props, checked where the server builds them
type AnyScreen = ComponentType<any>;
const TABS: Record<string, AnyScreen> = { "/today": TodayScreen, "/plan": PlanScreen, "/fuel": FuelScreen, "/stats": StatsScreen, "/friends": FriendsTab, "/profile": ProfileScreen };
const SINGLE: Record<string, AnyScreen> = { "/badges": BadgesScreen, "/library": LibraryBrowse, "/onboarding": OnboardingFlow, "/welcome": WelcomeScreen };
const WITH_ID: Record<string, AnyScreen> = { workout: WorkoutPlayer, sessions: SessionEditorScreen, library: LibraryDetail };

function Message({ icon, title, body, button, onClick }: { icon?: string; title: string; body: string; button: string; onClick: () => void }) {
  return (
    <main className="ob" style={{ justifyContent: "center", textAlign: "center" }}>
      {icon && <span aria-hidden style={{ fontSize: 54 }}>{icon}</span>}
      <h1 className="ob__title">{title}</h1>
      <p className="ob__sub">{body}</p>
      <button type="button" className="gl-btn gl-btn--main" onClick={onClick}>{button}</button>
    </main>
  );
}

function Screen() {
  const { t } = useI18n();
  const locale = useLocale();
  const path = usePath();
  useStore();
  const [pathname] = path.split("?");
  const [, name, id] = pathname.split("/");
  const legal = name === "legal" ? LEGAL_PAGES.find((p) => p === id) : null;
  useEffect(() => { if (!legal) void load(path); }, [path, locale, legal]);
  useEffect(() => { if (pathname === "/today" && !savedRecently()) saveForLater(1_500); }, [pathname]);

  if (legal) return <LegalDoc key={legal} page={legal} />;
  const entry = read(path);
  const state = stateOf(path);
  const isTab = pathname in TABS;
  const View = TABS[pathname] ?? SINGLE[pathname] ?? (id ? WITH_ID[name] : undefined);
  const retry = () => { tryAgain(); void load(path); };

  let content: ReactNode;
  if (!View || state === "missing") content = <Message title={t.errors.missingTitle} body={t.errors.missingBody} button={t.errors.home} onClick={() => navigate("/today", { replace: true })} />;
  else if (entry) {
    const props: Props = pathname === "/today" ? { ...entry.props, hour: new Date().getHours() } : entry.props;
    content = <View key={path} {...props} />;
  } else if (state === "offline") content = <Message icon="📡" title={t.offline.title} body={t.offline.body} button={t.offline.retry} onClick={retry} />;
  else if (state === "failed") content = <Message title={t.errors.title} body={t.errors.body} button={t.errors.retry} onClick={retry} />;
  else content = <ScreenSkeleton blocks={4} bare={!isTab} />;
  return (
    <>
      {content}
      {isTab && entry && (state === "offline" || pending() > 0) && <p role="status" className="app-offline"><Icon name="info" size={16} />{waitingWorkout() ? t.offline.waiting : t.offline.showing}</p>}
      {isTab && <TabBar {...(entry?.tabs ?? {})} />}
      {isTab && <AuthNotice />}
    </>
  );
}

class Catch extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() { return this.state.error ? <ErrorPage error={this.state.error} reset={() => this.setState({ error: null })} /> : this.props.children; }
}

export default function App() {
  const locale = useLocale();
  return (
    <I18nProvider locale={locale}>
      <Catch><Screen /></Catch>
      <Toaster />
      <AppEffects />
      <NativeBridge />
    </I18nProvider>
  );
}
