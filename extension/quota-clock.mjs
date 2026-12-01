// Wall-clock changes must never grant a new daily allowance.
export function createQuotaClock(monotonic = () => performance.now()) {
  let anchor;
  return {
    accept(result) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(result.day) || !Number.isSafeInteger(result.serverNow) ||
          !Number.isSafeInteger(result.resetAt) || result.day !== new Date(result.serverNow).toISOString().slice(0,10) ||
          result.resetAt !== Date.parse(result.day+'T00:00:00Z')+86_400_000 || result.resetAt <= result.serverNow) throw new Error('INVALID_QUOTA_CLOCK');
      anchor = { ...result, at: monotonic() };
    },
    remainingMs() { return anchor ? Math.max(0, anchor.resetAt-anchor.serverNow-(monotonic()-anchor.at)) : null; },
    current(day) { return !!anchor && anchor.day===day && this.remainingMs()>0; },
  };
}

export function bindQuotaCountdown(element, refresh, zh = false) {
  let deadline, refreshing=false;
  function tick() {
    if (deadline===undefined) return;
    const seconds=Math.max(0,Math.ceil((deadline-performance.now())/1000));
    const time=[Math.floor(seconds/3600),Math.floor(seconds%3600/60),seconds%60].map(v=>String(v).padStart(2,'0')).join(':');
    element.textContent=seconds ? (zh?`距重置 ${time}（UTC 00:00）`:`Resets in ${time} (00:00 UTC)`) : (zh?'正在确认新一天的额度…':'Checking the new daily allowance…');
    if(!seconds&&!refreshing){refreshing=true;Promise.resolve().then(refresh).catch(()=>{}).finally(()=>{setTimeout(()=>{refreshing=false;},30_000);});}
  }
  const timer=setInterval(tick,1000);
  globalThis.addEventListener('pagehide',()=>clearInterval(timer),{once:true});
  return state=>{
    element.hidden=state.access.unlimited;
    deadline=typeof state.quotaResetInMs==='number'?performance.now()+state.quotaResetInMs:undefined;
    if(deadline===undefined)element.textContent=zh?'每天 UTC 00:00 重置；联网后确认额度':'Resets at 00:00 UTC; connect to confirm allowance';
    else tick();
  };
}
