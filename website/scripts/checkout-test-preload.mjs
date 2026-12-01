// Only loaded explicitly by test-checkout-resume.mjs in its isolated child server.
const fixture=process.env.CHECKOUT_TEST_FIXTURE;
if(!fixture||new URL(fixture).hostname!=='127.0.0.1')throw Error('Local checkout fixture required');
const realFetch=globalThis.fetch;
globalThis.fetch=(input,options)=>{
  const url=String(input instanceof Request?input.url:input);
  return realFetch(url.startsWith('https://api-m.sandbox.paypal.com/')?fixture+'/paypal'+new URL(url).pathname:input,options);
};
