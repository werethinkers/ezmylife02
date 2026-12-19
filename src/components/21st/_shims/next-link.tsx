// Stand-in for next/link so 21st.dev components written for Next.js run in this Vite app.
import * as React from "react";
type Props = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { href: string | { pathname?: string }; prefetch?: boolean; replace?: boolean; scroll?: boolean };
const Link = React.forwardRef<HTMLAnchorElement, Props>(({ href, prefetch, replace, scroll, ...rest }, ref) => (
  <a ref={ref} href={typeof href === "string" ? href : href.pathname ?? "#"} {...rest} />
));
Link.displayName = "Link";
export default Link;
