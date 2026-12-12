// Seasonal theme switch. Set NEXT_PUBLIC_CHRISTMAS=1 in Vercel (Production) and redeploy to turn the
// Christmas look on for the website. The app reads the same value from /api/config, so it follows the site.
// Off by default: nothing changes for customers until the variable is set.
export const christmasOn = (): boolean => process.env.NEXT_PUBLIC_CHRISTMAS === "1";
