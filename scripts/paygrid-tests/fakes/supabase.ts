import { S } from "./state";
class Q {
  f: any[] = []; patch: any = null; constructor(public t: string) {}
  select() { return this; }
  update(p: any) { this.patch = p; return this; }
  eq(k: string, v: any) { this.f.push((r: any) => r[k] === v); return this; }
  in(k: string, vs: any[]) { this.f.push((r: any) => vs.includes(r[k])); return this; }
  is(k: string, v: any) { this.f.push((r: any) => (r[k] ?? null) === v); return this; }
  async maybeSingle() {
    const rows = [...S.orders.values()].filter((r: any) => this.f.every((fn) => fn(r)));
    const r = rows[0]; if (!r) return { data: null };
    if (this.patch) Object.assign(r, this.patch);
    return { data: { ...r } };
  }
}
export const supabaseAdmin = () => ({ from: (t: string) => new Q(t) });
