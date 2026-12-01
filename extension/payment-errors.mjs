export function purchaseErrorMessage(code){
  return {
    PAYMENT_UNDER_REVIEW:'A previous payment needs review. Please do not pay again. Contact Support with your purchase email or PayPal transaction ID.',
    PURCHASE_REFUNDED:'This previous purchase was refunded. Contact Support if the refund or your access looks incorrect.',
    PURCHASE_REVERSED:'This previous payment was reversed. Contact Support to verify the payment before trying again.'
  }[code]||null;
}
