'use client';

import {trackWeb} from '@/lib/web-analytics';

export default function StoreLink({children,href,className,placement}:{children:React.ReactNode;href:string;className?:string;placement:string}){
  return <a className={className} href={href} target="_blank" rel="noopener noreferrer"
    onClick={()=>trackWeb('web_install_clicked',{placement})}>{children}</a>;
}
