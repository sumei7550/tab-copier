'use client';
import {usePathname} from 'next/navigation';
import {useEffect,useRef} from 'react';
import {trackWeb} from '@/lib/web-analytics';

export default function WebAnalytics(){
  const pathname=usePathname();
  const last=useRef('');
  useEffect(()=>{
    if(!pathname||pathname.startsWith('/admin')||last.current===pathname)return;
    last.current=pathname;
    const page_type=pathname==='/'?'home':pathname==='/features'?'features':pathname==='/how-to-use'?'how_to_use':pathname==='/pricing'?'pricing':pathname==='/privacy'?'privacy':pathname==='/recovery'?'recovery':pathname.startsWith('/checkout')||pathname==='/payment/return'?'checkout':'other';
    trackWeb('web_page_viewed',{page_path:pathname,page_type});
  },[pathname]);
  return null;
}
