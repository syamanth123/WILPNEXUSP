import { useEffect } from "react";
import { setToken } from "@/lib/api";

/**
 * Reads ?token=... from URL (after SSO redirect),
 * saves it to localStorage, then removes it from the URL.
 */
export function useTokenFromUrl() {
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      const token = url.searchParams.get("token");

      if (token && token.length > 10) {
        setToken(token);

        // Remove token from URL (security + clean UX)
        url.searchParams.delete("token");
        window.history.replaceState({}, "", url.toString());
      }
    } catch (e) {
      console.error("useTokenFromUrl error:", e);
    }
  }, []);
}
