import { S } from "./state"; export async function alertFounder(s: string, t: string) { S.alerts.push(s); }
