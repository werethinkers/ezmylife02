/** Text direction of the page ("ltr" or "rtl"), for 21st.dev components that mirror themselves. */
export function useDirection(dir?: "ltr" | "rtl"): "ltr" | "rtl" {
  if (dir) return dir;
  if (typeof document === "undefined") return "ltr";
  return document.documentElement.dir === "rtl" ? "rtl" : "ltr";
}
export default useDirection;
