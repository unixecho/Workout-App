import type { Locale } from "@/lib/i18n";
import type { FuelKind, Tone } from "@/lib/validation";

/**
 * Everything the coach says in a nudge. Kept apart from the screen dictionary
 * because the server sends these too. Rules: talk about the plan, the streak
 * and the person's own words — never about their body, weight or looks.
 */
export interface Line { title: string; body: string }
interface Session { title: string; minutes: number; streak: number; why: string | null; name: string }

export interface CoachCopy {
  morning: Record<Tone, (s: Session) => Line>;
  time: Record<Tone, (s: Session) => Line>;
  resume: (s: Session) => Line;
  followUp: Record<"coach" | "relentless", (s: Session) => Line>;
  streakRisk: Record<Tone, (s: Session) => Line>;
  missed: Record<Tone, (s: Session & { days: number }) => Line>;
  rest: (s: { next: string | null }) => Line;
  done: (s: Session) => Line;
  fuel: (kind: FuelKind, name: string, left: string, tone: Tone) => Line;
  units: Record<string, string>;
  kinds: Record<FuelKind, string>;
}

const because = (why: string | null, en: boolean) => (why ? (en ? ` You said: “${why}”.` : ` אמרת: ״${why}״.`) : "");

export const COACH_COPY: Record<Locale, CoachCopy> = {
  en: {
    morning: {
      gentle: (s) => ({ title: `${s.title} today`, body: `About ${s.minutes} min, whenever it suits you.` }),
      coach: (s) => ({ title: `Today: ${s.title}`, body: `${s.minutes} minutes. Pick your time now and it's half done.${because(s.why, true)}` }),
      relentless: (s) => ({ title: `${s.title}. Today. No swaps.`, body: `${s.minutes} minutes stand between you and done.${because(s.why, true)}` }),
    },
    time: {
      gentle: (s) => ({ title: "Ready when you are", body: `${s.title} — about ${s.minutes} min.` }),
      coach: (s) => ({ title: "Time to train", body: `${s.title}, ${s.minutes} min. Start with the warm-up; the rest follows.` }),
      relentless: (s) => ({ title: `${s.name}, it's time`, body: `${s.title}. Shoes on, first set in five minutes.${because(s.why, true)}` }),
    },
    resume: (s) => ({ title: "You left a workout open", body: `${s.title} is waiting right where you stopped.` }),
    followUp: {
      coach: (s) => ({ title: "Still time for today", body: `${s.title}. Even a short version keeps the habit.` }),
      relentless: (s) => ({ title: "I'm still here", body: `${s.title} hasn't started. Ten minutes in, you'll be glad you did.` }),
    },
    streakRisk: {
      gentle: (s) => ({ title: `Your ${s.streak}-day streak`, body: `There's still time tonight for ${s.title}.` }),
      coach: (s) => ({ title: `🔥 ${s.streak} days on the line`, body: `${s.title} keeps the streak alive. ${s.minutes} min.` }),
      relentless: (s) => ({ title: `Don't drop ${s.streak} days now`, body: `You built this. ${s.title}, ${s.minutes} min, then you can rest.` }),
    },
    missed: {
      gentle: (s) => ({ title: "Pick up where you left off", body: `${s.title} is ready whenever you are.` }),
      coach: (s) => ({ title: `${s.days} days off — let's go again`, body: `One session resets the rhythm: ${s.title}.${because(s.why, true)}` }),
      relentless: (s) => ({ title: `${s.days} days. That ends today.`, body: `${s.title}. No catching up, just this one.${because(s.why, true)}` }),
    },
    rest: (s) => ({ title: "Rest day", body: s.next ? `Muscles grow today. Next up: ${s.next}.` : "Muscles grow today." }),
    done: (s) => ({ title: "Done for today 💪", body: s.streak > 1 ? `${s.streak}-day streak. Now eat, drink, sleep.` : "Now eat, drink, sleep." }),
    fuel: (kind, name, left, tone) => {
      if (kind === "water") return { title: tone === "relentless" ? "Drink. Now." : "Water break", body: `${left} to go today.` };
      if (kind === "protein") return { title: "Protein check", body: `${left} left to hit today's target.` };
      return { title: tone === "relentless" ? `${name} — don't skip it` : `Time for ${name}`, body: `${left} left for today.` };
    },
    units: { ml: "ml", g: "g", scoop: "scoop", kcal: "kcal", pill: "pill", x: "×" },
    kinds: { water: "Water", protein: "Protein", whey: "Whey", creatine: "Creatine", aminos: "Amino acids", calories: "Calories", vitamins: "Vitamins", custom: "Custom" },
  },
  he: {
    morning: {
      gentle: (s) => ({ title: `היום: ${s.title}`, body: `בערך ${s.minutes} דק׳, מתי שנוח לך.` }),
      coach: (s) => ({ title: `היום: ${s.title}`, body: `${s.minutes} דקות. לקבוע שעה עכשיו — וזה כבר חצי מהדרך.${because(s.why, false)}` }),
      relentless: (s) => ({ title: `${s.title}. היום. בלי תירוצים.`, body: `${s.minutes} דקות וזה מאחוריך.${because(s.why, false)}` }),
    },
    time: {
      gentle: (s) => ({ title: "מוכנים כשנוח לך", body: `${s.title} — בערך ${s.minutes} דק׳.` }),
      coach: (s) => ({ title: "הגיע הזמן להתאמן", body: `${s.title}, ${s.minutes} דק׳. מתחילים בחימום, והשאר כבר בא.` }),
      relentless: (s) => ({ title: `${s.name}, זה הזמן`, body: `${s.title}. נעליים, וסט ראשון בעוד חמש דקות.${because(s.why, false)}` }),
    },
    resume: (s) => ({ title: "נשאר אימון פתוח", body: `${s.title} מחכה בדיוק במקום שבו עצרת.` }),
    followUp: {
      coach: (s) => ({ title: "עוד יש זמן להיום", body: `${s.title}. גם גרסה קצרה שומרת על ההרגל.` }),
      relentless: (s) => ({ title: "עדיין כאן", body: `${s.title} עוד לא התחיל. עשר דקות בפנים וכבר תהיה סיבה לחייך.` }),
    },
    streakRisk: {
      gentle: (s) => ({ title: `רצף של ${s.streak} ימים`, body: `עוד יש זמן הערב ל${s.title}.` }),
      coach: (s) => ({ title: `🔥 ${s.streak} ימים על הכף`, body: `${s.title} שומר על הרצף. ${s.minutes} דק׳.` }),
      relentless: (s) => ({ title: `לא מוותרים עכשיו על ${s.streak} ימים`, body: `זה הרצף שלך. ${s.title}, ${s.minutes} דק׳, ואז אפשר לנוח.` }),
    },
    missed: {
      gentle: (s) => ({ title: "ממשיכים מאיפה שעצרנו", body: `${s.title} מחכה, מתי שנוח לך.` }),
      coach: (s) => ({ title: `${s.days} ימים בלי אימון — חוזרים`, body: `אימון אחד מחזיר את הקצב: ${s.title}.${because(s.why, false)}` }),
      relentless: (s) => ({ title: `${s.days} ימים. זה נגמר היום.`, body: `${s.title}. לא משלימים פערים, רק האימון הזה.${because(s.why, false)}` }),
    },
    rest: (s) => ({ title: "יום מנוחה", body: s.next ? `השרירים נבנים היום. הבא בתור: ${s.next}.` : "השרירים נבנים היום." }),
    done: (s) => ({ title: "סיימנו להיום 💪", body: s.streak > 1 ? `רצף של ${s.streak} ימים. עכשיו לאכול, לשתות ולישון.` : "עכשיו לאכול, לשתות ולישון." }),
    fuel: (kind, name, left, tone) => {
      if (kind === "water") return { title: tone === "relentless" ? "לשתות. עכשיו." : "הפסקת מים", body: `נשארו ${left} להיום.` };
      if (kind === "protein") return { title: "בדיקת חלבון", body: `נשארו ${left} עד היעד היומי.` };
      return { title: tone === "relentless" ? `${name} — לא מדלגים` : `הגיע הזמן ל${name}`, body: `נשארו ${left} להיום.` };
    },
    units: { ml: "מ״ל", g: "ג׳", scoop: "סקופ", kcal: "קק״ל", pill: "כדור", x: "×" },
    kinds: { water: "מים", protein: "חלבון", whey: "אבקת חלבון", creatine: "קריאטין", aminos: "חומצות אמינו", calories: "קלוריות", vitamins: "ויטמינים", custom: "מותאם אישית" },
  },
};
