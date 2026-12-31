/**
 * The facts only the owner can supply. While any is null the legal pages carry
 * a "draft" banner and stay out of search engines (docs/LAUNCH.md, step 1).
 */
export const BUSINESS: { name: string | null; email: string | null; country: string | null; address: string | null; reviewed: boolean } = {
  name: null, // legal name of the person or company behind RepUp
  email: null, // public contact address
  country: null, // whose law and courts apply, in English
  address: null, // the stores ask for one
  reviewed: false, // true after a lawyer has read these pages
};
export const UPDATED = "2026-12-31";
export const MIN_AGE = 13;
export const isFinal = () => Boolean(BUSINESS.name && BUSINESS.email && BUSINESS.country && BUSINESS.reviewed);
