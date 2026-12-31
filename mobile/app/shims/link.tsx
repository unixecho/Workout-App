import type { AnchorHTMLAttributes, Ref } from "react";
import { navigate } from "../router";

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; replace?: boolean; scroll?: boolean; prefetch?: boolean; ref?: Ref<HTMLAnchorElement> };

/** next/link for the app: our own paths change the screen, anything else is a normal link. */
export default function Link({ href, replace, scroll: _scroll, prefetch: _prefetch, onClick, ...rest }: Props) {
  void _scroll; void _prefetch;
  return (
    <a {...rest} href={href} onClick={(e) => {
      onClick?.(e);
      if (e.defaultPrevented || !href.startsWith("/") || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      navigate(href, { replace });
    }} />
  );
}
