/** Google Analytics 4 measurement ID for buyntryy.com (public, not a secret). */
export const GA_MEASUREMENT_ID = "G-6W76TGJTTG";

/** Live site only: never on local dev or Vercel previews, so test visits do not pollute reports. */
export function gaEnabled(env: { NODE_ENV?: string; NEXT_PUBLIC_VERCEL_ENV?: string; NEXT_PUBLIC_GA_ENABLED?: string }): boolean {
  return (
    env.NODE_ENV === "production" &&
    env.NEXT_PUBLIC_VERCEL_ENV !== "preview" &&
    env.NEXT_PUBLIC_GA_ENABLED !== "false"
  );
}

/** Inline gtag setup. Skips visitors who send Global Privacy Control or Do Not Track. */
export function gaHeadScript(id: string = GA_MEASUREMENT_ID): string {
  return `if(!(navigator.globalPrivacyControl||navigator.doNotTrack==="1")){window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag("js",new Date());gtag("config","${id}");var s=document.createElement("script");s.async=true;s.src="https://www.googletagmanager.com/gtag/js?id=${id}";document.head.appendChild(s);}`;
}
