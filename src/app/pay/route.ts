// Short link for the bill bot: nolgic.com/pay goes straight to the guided bot at /bot.
// The Location is relative so it stays on whatever host the visitor used. (A static build would bake in localhost.)
export const dynamic = "force-dynamic";

export function GET() {
  return new Response(null, { status: 308, headers: { Location: "/bot" } });
}
