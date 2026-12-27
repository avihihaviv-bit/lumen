/** A method counts as completed after at least MASTER_N answers with 70% success or more. */
export const MASTER_N = 10;
export type MethodStatus = { n: number; acc: number | null; due: number };
export const statusOf = (s: { n: number; acc: number | null }) => (s.n >= MASTER_N && (s.acc ?? 0) >= 70 ? "done" : s.n > 0 ? "doing" : "new");
