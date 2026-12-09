const ngn = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 });
const ngnWhole = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 });

export const naira = (n: number | null | undefined) => ngn.format(Number(n ?? 0));
export const nairaShort = (n: number | null | undefined) => ngnWhole.format(Number(n ?? 0));

export const personName = (p?: { name: string | null; email?: string } | null) => p?.name || p?.email?.split('@')[0] || 'Unknown';

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong');
