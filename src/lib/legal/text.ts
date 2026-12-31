import type { Locale } from "@/lib/i18n";
import { BUSINESS, MIN_AGE } from "./details";

export const LEGAL_PAGES = ["privacy", "terms", "accessibility", "delete-account"] as const;
export type LegalPage = (typeof LEGAL_PAGES)[number];
export interface Section { h: string; p?: string[]; li?: string[] }

/**
 * Written from what the app really does. Change the app's data handling and
 * this text changes in the same commit. Not legal advice; see docs/LAUNCH.md.
 */
export function legalText(page: LegalPage, locale: Locale): Section[] {
  const he = locale === "he";
  const name = BUSINESS.name ?? (he ? "[שם העסק]" : "[business name]");
  const email = BUSINESS.email ?? (he ? "[כתובת דוא״ל]" : "[contact email]");
  const country = BUSINESS.country ?? (he ? "[מדינה]" : "[country]");
  return (he ? HE : EN)[page]({ name, email, country });
}

interface Facts { name: string; email: string; country: string }
type Text = Record<LegalPage, (f: Facts) => Section[]>;

const EN: Text = {
  privacy: ({ name, email }) => [
    { h: "In short", p: [`RepUp is run by ${name}. We keep what the app needs to plan and track your training, we show friends only what you allow, we never sell your data, and there are no ads or advertising trackers.`] },
    { h: "What we keep", li: [
      "Account: if you sign in, your e-mail address, name and picture address from Google or Apple. If you use RepUp without an account, none of these: only a random number that connects you to your data.",
      "Profile: display name, handle, age, height, weight, goal, training days, where you train, your equipment, areas to protect, and the reason you wrote down for yourself.",
      "Training: your plan, every set you log (repetitions, weight, time), how hard a workout felt, records, streaks and badges.",
      "Nutrition and supplements: what you choose to track, such as water, protein or creatine, and the amounts you log.",
      "Weigh-ins you add.",
      "Friends: requests, friendships, fist-bumps, people you blocked and reports you send.",
      "Reminders: if you turn on notifications in a browser, the address your browser gives us for them. In the installed app, reminders are made on your phone.",
      "Technical logs of our hosting providers, such as IP address and time of a request, to run and protect the service.",
    ] },
    { h: "What we do not do", li: ["We do not sell or rent data.", "We do not use body, health or nutrition data for advertising.", "We do not record location, sound or video.", "We do not send your data to artificial-intelligence services. Your plan comes from fixed rules inside the app."] },
    { h: "Why we may use it", p: ["To provide the service you asked for: account, plan, tracking and reminders. With your consent: details about your body, weak areas and nutrition, which you may leave out or delete, and notifications, which you can turn off. And our legitimate interest in keeping the service safe, such as limits against abuse."] },
    { h: "Who processes it for us", li: ["Supabase: database and sign-in, stored in Frankfurt, Germany (EU).", "Vercel: runs the website and server.", "Google and Apple: sign-in, only if you choose them.", "The notification service of your browser or phone (Google, Apple, Mozilla or Microsoft), only if you turn on notifications."], p: ["Some of these companies may process data outside your country under the safeguards the law requires. We disclose data to authorities only when the law obliges us to."] },
    { h: "What friends see", p: ["Your name, handle and streak, and finished workouts and badges if your activity is set to \"Friends\". They never see your weight, age, nutrition, weak areas or your reason. Set activity to \"Only me\" in Profile and nothing new is shared."] },
    { h: "How long we keep it", p: ["Until you delete it. Deleting your account in Profile removes your data from our database immediately; copies in our provider's backups expire on their schedule. Guest data that has not been used for about 60 days may be removed."] },
    { h: "Your rights", p: [`You can see and correct your data in the app, download all of it (Profile → Download my data) and delete it (Profile → Delete account). You may also object, restrict processing, withdraw consent, or complain to your data-protection authority. For anything else write to ${email}.`] },
    { h: "Children", p: [`RepUp is not meant for anyone under ${MIN_AGE}. If you believe a younger child uses it, write to us and we will delete the data.`] },
    { h: "Cookies and storage", p: ["We use only what the app needs: your sign-in, your language and your time zone. The browser also keeps an unfinished workout and small display choices on your device. No advertising or cross-site cookies."] },
    { h: "Security", p: ["Traffic is encrypted, the database allows each person only their own rows, and we never see a password because sign-in is done by Google or Apple. No service can promise perfect security."] },
    { h: "Changes and contact", p: [`When this policy changes in a way that matters we will tell you in the app. Questions: ${email}.`] },
  ],
  terms: ({ name, email, country }) => [
    { h: "The agreement", p: [`These terms are between you and ${name}, who runs RepUp. By using the app, with or without an account, you agree to them. You must be at least ${MIN_AGE}; if you are under 18, a parent or guardian must agree too.`] },
    { h: "Not medical advice", p: [
      "RepUp builds training plans and reminders from fixed rules. It is not a doctor, a physiotherapist or a medical device, and it does not know your medical history.",
      "Talk to a doctor before you start, especially if you have an illness, an injury or pain, are pregnant, or take medicine. The areas you ask us to protect help choose exercises, but cannot make every exercise safe for you.",
      "Stop at once and get medical help if you feel chest pain, dizziness, unusual shortness of breath or sharp pain.",
    ] },
    { h: "Nutrition and supplements", p: ["Suggested amounts of water, protein, creatine and other supplements are general starting points for healthy adults, not a prescription. Ask a doctor or dietitian before you take a supplement, and follow the product's label. If food or weight is a difficult subject for you, please do not use the weight goals and talk to a professional."] },
    { h: "Your account", p: ["You can start without an account. Then your history lives on this device's session only: clearing the browser or losing the phone can lose it. With an account you can sign in again anywhere. Keep access to your Google or Apple account safe, and give correct details."] },
    { h: "Behave well", li: ["No harassment, threats, impersonation or offensive names. You can report and block people, and we may remove content or close accounts.", "No attempts to reach other people's data, overload the service or get around its limits.", "No automated copying of the app or its content."] },
    { h: "Price", p: ["RepUp is free today. If we add paid features we will say so first, and nothing will be charged without your explicit agreement."] },
    { h: "Rights", p: ["The app and its content belong to us. Your data stays yours; you allow us to store and process it to run the app for you."] },
    { h: "Responsibility", p: ["The app is provided as it is, and may have mistakes or interruptions. You train at your own risk. To the extent the law allows, we are not liable for indirect damage or for injury from training. Nothing here limits liability that by law cannot be limited."] },
    { h: "Ending", p: ["You can stop and delete your account at any time in Profile. We may suspend someone who breaks these terms, or close the service with reasonable notice."] },
    { h: "Law and contact", p: [`The law of ${country} applies, without taking away consumer rights you have where you live. Questions: ${email}.`] },
  ],
  accessibility: ({ email }) => [
    { h: "Our aim", p: ["RepUp should work for everyone. We aim for the Web Content Accessibility Guidelines (WCAG) 2.2, level AA. We do not claim full conformance: the app has been checked with automated tools and by keyboard, but not yet by an independent auditor or with every screen reader."] },
    { h: "What works today", li: ["Every control has a name for screen readers and can be reached by keyboard.", "Text contrast of at least 4.5:1, checked automatically.", "You can enlarge the page.", "If your device asks for less motion, the 3D trainer and animations stand still. If it asks for less transparency, the glass becomes solid.", "Every 3D exercise is also explained in writing.", "Full Hebrew and English, right to left and left to right."] },
    { h: "Known gaps", li: ["The 3D figure itself cannot be explored with a screen reader; the written technique carries the same information.", "Reordering exercises by dragging has a button alternative inside each exercise."] },
    { h: "Tell us", p: [`If something blocks you, write to ${email} with the screen, what you tried and the technology you use. Problems that stop someone from training come first.`] },
  ],
  "delete-account": ({ email }) => [
    { h: "In the app", p: ["Open Profile, choose \"Delete account\" at the bottom, type your handle and confirm. If you use RepUp without an account, choose \"Delete my data\". It happens immediately and cannot be undone."] },
    { h: "Without the app", p: [`Write to ${email} from the address you signed in with. We answer within 30 days.`] },
    { h: "What is deleted", p: ["Everything connected to you: profile, plans, workouts, records, weigh-ins, nutrition, badges, friendships, blocks and notification addresses. Backups at our database provider expire on their schedule."] },
    { h: "Want a copy first?", p: ["Profile → Download my data gives you one file with everything."] },
  ],
};

const HE: Text = {
  privacy: ({ name, email }) => [
    { h: "בקצרה", p: [`RepUp מופעלת על ידי ${name}. אנחנו שומרים מה שהאפליקציה צריכה כדי לתכנן את האימונים ולעקוב אחריהם, מציגים לחברים רק מה שאישרת, לא מוכרים מידע, ואין פרסומות או עוקבי פרסום.`] },
    { h: "מה אנחנו שומרים", li: [
      "חשבון: בכניסה עם Google או Apple – כתובת הדוא״ל, השם וכתובת התמונה. בשימוש ללא חשבון – שום דבר מאלה, רק מספר אקראי שמקשר אותך למידע שלך.",
      "פרופיל: שם תצוגה, שם משתמש, גיל, גובה, משקל, מטרה, ימי אימון, מקום האימון, הציוד, אזורים שיש להגן עליהם, והסיבה שכתבת לעצמך.",
      "אימונים: התוכנית, כל סט שנרשם (חזרות, משקל, זמן), כמה האימון היה קשה, שיאים, רצפים ותגים.",
      "תזונה ותוספים: מה שבחרת לעקוב אחריו, למשל מים, חלבון או קריאטין, והכמויות שנרשמו.",
      "שקילות שהוספת.",
      "חברים: בקשות, חברויות, אגרופים, אנשים שחסמת ודיווחים ששלחת.",
      "תזכורות: בהפעלת התראות בדפדפן – הכתובת שהדפדפן נותן לנו לשליחתן. באפליקציה המותקנת התזכורות נוצרות בטלפון עצמו.",
      "יומנים טכניים של ספקי האחסון, כמו כתובת IP ושעת הבקשה, לצורך הפעלה והגנה על השירות.",
    ] },
    { h: "מה אנחנו לא עושים", li: ["לא מוכרים ולא משכירים מידע.", "לא משתמשים במידע על הגוף, הבריאות או התזונה לפרסום.", "לא מקליטים מיקום, קול או וידאו.", "לא שולחים את המידע שלך לשירותי בינה מלאכותית. התוכנית נבנית לפי כללים קבועים בתוך האפליקציה."] },
    { h: "על סמך מה", p: ["כדי לספק את השירות שביקשת: חשבון, תוכנית, מעקב ותזכורות. בהסכמתך: פרטים על הגוף, אזורים רגישים ותזונה, שאפשר לא למסור או למחוק, והתראות, שאפשר לכבות. ומתוך אינטרס לגיטימי לשמור על השירות בטוח, למשל הגבלות נגד שימוש לרעה."] },
    { h: "מי מעבד את המידע עבורנו", li: ["Supabase: מסד הנתונים והכניסה לחשבון, מאוחסן בפרנקפורט, גרמניה (האיחוד האירופי).", "Vercel: מפעילה את האתר והשרת.", "Google ו-Apple: כניסה לחשבון, רק אם בחרת בהן.", "שירות ההתראות של הדפדפן או הטלפון (Google, Apple, Mozilla או Microsoft), רק אם הפעלת התראות."], p: ["חלק מהחברות עשויות לעבד מידע מחוץ למדינה שלך, תחת ההגנות שהחוק דורש. לרשויות נמסור מידע רק כשהחוק מחייב אותנו."] },
    { h: "מה חברים רואים", p: ["את השם, שם המשתמש והרצף, וכן אימונים שהסתיימו ותגים אם הפעילות מוגדרת \"חברים\". הם אף פעם לא רואים משקל, גיל, תזונה, אזורים רגישים או את הסיבה שלך. בחירה ב\"רק אני\" בפרופיל עוצרת כל שיתוף חדש."] },
    { h: "כמה זמן", p: ["עד המחיקה שלך. מחיקת החשבון בפרופיל מסירה את המידע ממסד הנתונים מיד; עותקים בגיבויים של הספק פגים לפי לוח הזמנים שלו. מידע של אורחים שלא היה בשימוש כ-60 יום עשוי להימחק."] },
    { h: "הזכויות שלך", p: [`אפשר לראות ולתקן את המידע באפליקציה, להוריד את כולו (פרופיל ← הורדת המידע שלי) ולמחוק אותו (פרופיל ← מחיקת החשבון). אפשר גם להתנגד, להגביל עיבוד, לבטל הסכמה או להתלונן לרשות להגנת הפרטיות. לכל דבר אחר: ${email}.`] },
    { h: "ילדים", p: [`RepUp אינה מיועדת למי שגילו מתחת ל-${MIN_AGE}. אם נודע לך על ילד צעיר יותר שמשתמש בה, כתבו לנו ונמחק את המידע.`] },
    { h: "עוגיות ואחסון", p: ["רק מה שהאפליקציה צריכה: הכניסה לחשבון, השפה ואזור הזמן. הדפדפן שומר במכשיר גם אימון שלא הסתיים והעדפות תצוגה קטנות. אין עוגיות פרסום או מעקב בין אתרים."] },
    { h: "אבטחה", p: ["התעבורה מוצפנת, מסד הנתונים מאפשר לכל אדם רק את השורות שלו, ואנחנו לא רואים סיסמאות כי הכניסה נעשית דרך Google או Apple. אף שירות לא יכול להבטיח אבטחה מושלמת."] },
    { h: "שינויים ויצירת קשר", p: [`על שינוי מהותי במדיניות נודיע באפליקציה. שאלות: ${email}.`] },
  ],
  terms: ({ name, email, country }) => [
    { h: "ההסכם", p: [`התנאים הם בינך לבין ${name}, המפעיל את RepUp. שימוש באפליקציה, עם חשבון או בלעדיו, הוא הסכמה להם. הגיל המינימלי הוא ${MIN_AGE}; מתחת לגיל 18 נדרשת גם הסכמת הורה או אפוטרופוס.`] },
    { h: "לא ייעוץ רפואי", p: [
      "RepUp בונה תוכניות אימון ותזכורות לפי כללים קבועים. היא אינה רופא, פיזיותרפיסט או מכשיר רפואי, ואינה מכירה את ההיסטוריה הרפואית שלך.",
      "חשוב להתייעץ עם רופא לפני שמתחילים, במיוחד במקרה של מחלה, פציעה, כאב, היריון או נטילת תרופות. האזורים שביקשת להגן עליהם עוזרים בבחירת התרגילים, אבל לא הופכים כל תרגיל לבטוח עבורך.",
      "יש להפסיק מיד ולפנות לעזרה רפואית במקרה של כאב בחזה, סחרחורת, קוצר נשימה חריג או כאב חד.",
    ] },
    { h: "תזונה ותוספים", p: ["הכמויות המוצעות של מים, חלבון, קריאטין ותוספים אחרים הן נקודת פתיחה כללית למבוגרים בריאים, לא מרשם. לפני נטילת תוסף יש להתייעץ עם רופא או דיאטנית ולפעול לפי התווית. אם אוכל או משקל הם נושא קשה עבורך, עדיף לא להשתמש ביעדי המשקל ולפנות לאיש מקצוע."] },
    { h: "החשבון שלך", p: ["אפשר להתחיל בלי חשבון. במצב הזה ההיסטוריה קשורה רק למכשיר הזה: ניקוי הדפדפן או אובדן הטלפון עלולים למחוק אותה. עם חשבון אפשר להיכנס שוב מכל מקום. יש לשמור על הגישה לחשבון Google או Apple ולמסור פרטים נכונים."] },
    { h: "התנהגות", li: ["בלי הטרדה, איומים, התחזות או שמות פוגעניים. אפשר לדווח ולחסום, ואנחנו רשאים להסיר תוכן או לסגור חשבונות.", "בלי ניסיונות להגיע למידע של אחרים, להעמיס על השירות או לעקוף את המגבלות שלו.", "בלי העתקה אוטומטית של האפליקציה או התוכן."] },
    { h: "מחיר", p: ["RepUp חינמית היום. אם נוסיף תכונות בתשלום נודיע מראש, ולא יבוצע שום חיוב בלי הסכמה מפורשת."] },
    { h: "זכויות", p: ["האפליקציה והתוכן שייכים לנו. המידע שלך נשאר שלך; ניתנת לנו רשות לשמור ולעבד אותו כדי להפעיל את האפליקציה עבורך."] },
    { h: "אחריות", p: ["האפליקציה ניתנת כפי שהיא, וייתכנו טעויות או הפסקות. האימון הוא באחריותך. ככל שהחוק מתיר, איננו אחראים לנזק עקיף או לפציעה כתוצאה מאימון. אין כאן הגבלה של אחריות שלפי החוק אי אפשר להגביל."] },
    { h: "סיום", p: ["אפשר להפסיק ולמחוק את החשבון בכל רגע בפרופיל. אנחנו רשאים להשעות את מי שמפר את התנאים, או לסגור את השירות בהודעה סבירה מראש."] },
    { h: "דין ויצירת קשר", p: [`חל הדין של ${country}, בלי לגרוע מזכויות צרכן במקום המגורים שלך. שאלות: ${email}.`] },
  ],
  accessibility: ({ email }) => [
    { h: "המטרה", p: ["RepUp צריכה לעבוד לכולם. היעד שלנו הוא הנחיות WCAG 2.2 ברמה AA. איננו מצהירים על עמידה מלאה: האפליקציה נבדקה בכלים אוטומטיים ובמקלדת, אבל עוד לא על ידי בודק נגישות עצמאי או עם כל קוראי המסך."] },
    { h: "מה עובד היום", li: ["לכל כפתור יש שם לקוראי מסך ואפשר להגיע אליו במקלדת.", "ניגודיות טקסט של 4.5:1 לפחות, בבדיקה אוטומטית.", "אפשר להגדיל את התצוגה.", "כשהמכשיר מבקש פחות תנועה, המאמן בתלת-ממד והאנימציות עומדים במקום. כשהוא מבקש פחות שקיפות, הזכוכית הופכת לאטומה.", "לכל תרגיל בתלת-ממד יש גם הסבר כתוב.", "עברית ואנגלית מלאות, מימין לשמאל ומשמאל לימין."] },
    { h: "פערים ידועים", li: ["אי אפשר לחקור את הדמות בתלת-ממד בקורא מסך; הטכניקה הכתובה מוסרת את אותו מידע.", "לסידור תרגילים בגרירה יש חלופה בכפתורים בתוך כל תרגיל."] },
    { h: "ספרו לנו", p: [`אם משהו חוסם אותך, אפשר לכתוב אל ${email}: באיזה מסך, מה ניסית ובאיזו טכנולוגיה. תקלות שמונעות אימון מטופלות קודם.`] },
  ],
  "delete-account": ({ email }) => [
    { h: "באפליקציה", p: ["בפרופיל, בתחתית המסך, בוחרים \"מחיקת החשבון\", מקלידים את שם המשתמש ומאשרים. בשימוש ללא חשבון בוחרים \"מחיקת המידע שלי\". זה קורה מיד ואי אפשר לבטל."] },
    { h: "בלי האפליקציה", p: [`כותבים אל ${email} מהכתובת שאיתה נכנסת. נענה בתוך 30 יום.`] },
    { h: "מה נמחק", p: ["כל מה שקשור אליך: פרופיל, תוכניות, אימונים, שיאים, שקילות, תזונה, תגים, חברויות, חסימות וכתובות להתראות. גיבויים אצל ספק מסד הנתונים פגים לפי לוח הזמנים שלו."] },
    { h: "רוצים עותק קודם?", p: ["פרופיל ← הורדת המידע שלי נותן קובץ אחד עם הכול."] },
  ],
};
