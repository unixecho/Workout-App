/** One line-icon set, drawn on a 24 px grid. */
const PATHS = {
  bolt: "M13 2.5 5 13.2h5.6L9.7 21.5 19 10.4h-6l1-7.9Z",
  plan: "M8 3v4M16 3v4M4.5 9.5h15M6.5 5h11a2 2 0 0 1 2 2v11.5a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z",
  drop: "M12 3.2c3.6 4 6 7.2 6 10.4a6 6 0 0 1-12 0c0-3.2 2.4-6.4 6-10.4Z",
  stats: "M5 20v-8M12 20V4M19 20v-5",
  friends: "M9 11.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4ZM3.4 19.5c.3-3.2 2.6-5 5.6-5s5.3 1.8 5.6 5M16.6 11.2a2.6 2.6 0 1 0-.8-5.1M17.2 14.6c2.1.4 3.4 2 3.5 4.4",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20.5c.7-3.9 3.7-5.7 7.5-5.7s6.8 1.8 7.5 5.7",
  back: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  close: "M6 6l12 12M18 6 6 18",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  check: "M5 12.5 9.5 17 19 7.5",
  dumbbell: "M7 8v8M17 8v8M4 10v4M20 10v4M7 12h10",
  moon: "M20.5 13.3A8.5 8.5 0 1 1 10.7 3.5a6.7 6.7 0 0 0 9.8 9.8Z",
  bell: "M6 9a6 6 0 0 1 12 0c0 3.2 1 5 2 6H4c1-1 2-2.8 2-6ZM10 19a2 2 0 0 0 4 0",
  share: "M12 15V4M8 7.5 12 3.5l4 4M6 11.5H5v8.5h14v-8.5h-1",
  swap: "M16 3l4 4-4 4M20 7H8M8 21l-4-4 4-4M4 17h12",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5M12 8h.01",
  alert: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7.5v5.5M12 16.3h.01",
  cube: "M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3ZM12 12l8-4.5M12 12v9M12 12 4 7.5",
  pin: "M12 21s7-6 7-11.2A7 7 0 0 0 5 9.8C5 15 12 21 12 21ZM12 12.3a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z",
  flame: "M12 3c.6 3.2 5.5 5.3 5.5 10.5a5.5 5.5 0 0 1-11 0c0-2 .9-3.5 2-4.7.2 1.5.8 2.4 1.7 2.7C10 8.5 10.3 5.4 12 3Z",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4",
  play: "M8 5.5v13l10.5-6.5L8 5.5Z",
  pause: "M9 6v12M15 6v12",
  undo: "M8.5 5 4.5 9l4 4M4.5 9H14a5.5 5.5 0 0 1 0 11h-3",
  trophy: "M8 4h8v5.5a4 4 0 0 1-8 0V4ZM8 6H4.5c0 3 1.2 4.7 3.7 5M16 6h3.5c0 3-1.2 4.7-3.7 5M12 13.5V17M8.5 20h7M10 17h4v3h-4z",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3.5 12h17M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3Z",
  out: "M14 4.5H6v15h8M10.5 12H20M16.5 8.5 20 12l-3.5 3.5",
  edit: "M4.5 19.5l1-4L16 5l3 3L8.5 18.5l-4 1Z",
  camera: "M4 8h3.5L9 5.5h6L16.5 8H20v11H4V8ZM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z",
  shield: "M12 3l7 2.8v5.4c0 4.3-3 7.6-7 9.3-4-1.7-7-5-7-9.3V5.8L12 3Z",
  trash: "M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7",
  target: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9ZM12 12h.01",
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20, flip = false, weight = 1.9 }: { name: IconName; size?: number; flip?: boolean; weight?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={flip ? "dir-flip" : undefined} style={{ display: "block", flex: "none" }}>
      <path d={PATHS[name]} />
    </svg>
  );
}
