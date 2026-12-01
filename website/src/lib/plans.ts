export const plans = {
  trial: { name: '3-Day Pass', cents: 99, hours: 72 },
  month: { name: '30-Day Pass', cents: 499, hours: 720 },
  lifetime: { name: 'Lifetime', cents: 1200, hours: null },
} as const;
export type Plan = keyof typeof plans;
export function isPlan(value: unknown): value is Plan {
  return typeof value === 'string' && Object.hasOwn(plans, value);
}
export function price(plan: Plan) { return (plans[plan].cents / 100).toFixed(2); }
export function planAccess(plan: Plan) {
  const hours = plans[plan].hours;
  if (hours === null) return 'Unlimited access to Pro features.';
  return plan === 'trial' ? `Access for ${hours} hours after activation. One 3-Day Pass per purchase email.` : `Access for ${hours / 24} days after activation.`;
}
