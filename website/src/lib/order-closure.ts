type ProviderOrder = {
  status?: string;
  purchase_units?: { payments?: { captures?: { status?: string }[]; authorizations?: unknown[] } }[];
};

export function providerPaymentDeclined(order: ProviderOrder): boolean {
  const units = order.purchase_units ?? [];
  const captures = units.flatMap(unit => unit.payments?.captures ?? []);
  return order.status === 'COMPLETED' && captures.length > 0
    && !units.some(unit => unit.payments?.authorizations?.length)
    && captures.every(capture => capture.status === 'DECLINED');
}

export function providerClosure(order: ProviderOrder): 'unapproved' | 'terminal_unpaid' | 'confirming' {
  const units = order.purchase_units ?? [];
  if (units.some(unit => unit.payments?.authorizations?.length)) return 'confirming';
  const captures = units.flatMap(unit => unit.payments?.captures ?? []);
  if (captures.length) {
    return providerPaymentDeclined(order) ? 'terminal_unpaid' : 'confirming';
  }
  if (order.status === 'VOIDED') return 'terminal_unpaid';
  if (order.status === 'CREATED' || order.status === 'PAYER_ACTION_REQUIRED') return 'unapproved';
  return 'confirming';
}
