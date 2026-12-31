/** Where the installed app's own pages live: iPhone, Android. */
const APP_ORIGINS = new Set(["capacitor://localhost", "https://localhost"]);
export const isAppOrigin = (origin: string | null) => origin !== null && APP_ORIGINS.has(origin);
