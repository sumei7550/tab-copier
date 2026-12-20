/**
 * @param {'sandbox' | 'live'} paymentEnvironment
 * @param {string | undefined} configuredSchema
 */
export function resolveDatabaseSchema(paymentEnvironment, configuredSchema) {
  const schema = configuredSchema ?? (paymentEnvironment === 'live' ? 'public' : 'tab_copier');
  if (schema === 'public' || schema === 'tab_copier') return schema;
}
