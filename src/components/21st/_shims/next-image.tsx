// Stand-in for next/image so 21st.dev components written for Next.js run in this Vite app.
import * as React from "react";
type Props = Omit<React.ImgHTMLAttributes<HTMLImageElement>, "src"> & { src: string | { src: string }; fill?: boolean; priority?: boolean; quality?: number; placeholder?: string; blurDataURL?: string; unoptimized?: boolean };
const Image = React.forwardRef<HTMLImageElement, Props>(({ src, fill, priority, quality, placeholder, blurDataURL, unoptimized, style, loading, ...rest }, ref) => (
  <img ref={ref} src={typeof src === "string" ? src : src.src} loading={loading ?? (priority ? "eager" : "lazy")} style={fill ? { position: "absolute", inset: 0, width: "100%", height: "100%", ...style } : style} {...rest} />
));
Image.displayName = "Image";
export default Image;
