const token='4b0846f8be7d1726f00ae544466ee916';
const endpoint='https://api.mixpanel.com/track?ip=1';
const storageKey='tabCopierWebAnalyticsId';
const eventFields={
  web_page_viewed:['page_path','page_type'],
  web_pricing_cta_clicked:[],
  web_install_clicked:['placement'],
  web_plan_selected:['plan','source'],
  web_pending_order_action_clicked:['action'],
  web_checkout_submit_clicked:['plan'],
  web_checkout_submit_result:['plan','result'],
  web_paypal_redirected:['plan'],
  web_payment_status_viewed:['status','source'],
  web_recovery_confirm_clicked:['purpose'],
  web_recovery_confirmation_result:['result','purpose'],
} as const;
type WebEvent=keyof typeof eventFields;
const publicPages=new Set(['/','/features','/how-to-use','/pricing','/privacy','/recovery','/checkout','/checkout/resume','/checkout/success','/checkout/cancel','/checkout/pending','/payment/return']);
let memoryId:string|undefined;

function distinctId(){
  if(memoryId)return memoryId;
  try{
    memoryId=localStorage.getItem(storageKey)||undefined;
    if(!memoryId){memoryId=crypto.randomUUID();localStorage.setItem(storageKey,memoryId);}
  }catch{memoryId=crypto.randomUUID();}
  return memoryId;
}

export function trackWeb(event:WebEvent,properties:Record<string,string|number|boolean>={}){
  if(typeof window==='undefined'||!(event in eventFields))return;
  if(event==='web_page_viewed'&&!publicPages.has(String(properties.page_path)))return;
  try{
    const safeProperties=Object.fromEntries(Object.entries(properties).filter(([key])=>(eventFields[event] as readonly string[]).includes(key)));
    const platform=(navigator as Navigator&{userAgentData?:{platform?:string}}).userAgentData?.platform||navigator.platform;
    const payload=[{event,properties:{...safeProperties,token,distinct_id:distinctId(),time:Math.floor(Date.now()/1000),$insert_id:crypto.randomUUID(),$os:platform,surface:'web',ui_language:navigator.language}}];
    const data=btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
    void fetch(`${endpoint}&data=${encodeURIComponent(data)}`,{method:'POST',keepalive:true}).catch(()=>{});
  }catch{/* Analytics must never interrupt checkout or recovery. */}
}
