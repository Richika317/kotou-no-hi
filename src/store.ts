// ブラウザへの保存。使えない環境でも止まらない
export const store = { get(k: string) { try { return localStorage.getItem(k); } catch { return null; } }, set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* 保存できない環境 */ } }, del(k: string) { try { localStorage.removeItem(k); } catch { /* 同上 */ } } };
