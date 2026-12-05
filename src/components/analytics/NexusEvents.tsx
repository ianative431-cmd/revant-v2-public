"use client";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { readConsentCookieClient } from "@/lib/cookie-consent";

const PRODUCT_PATH = /^\/(?:produit|offre)\/([0-9a-f-]{36})\/?$/i;
function record(type:"product_click"|"product_view",productId:string) {
  if (readConsentCookieClient()?.categories.analytics !== true) return;
  void fetch("/api/nexus/event",{method:"POST",credentials:"same-origin",keepalive:true,headers:{"Content-Type":"application/json"},body:JSON.stringify({type,productId})}).catch(()=>undefined);
}
export default function NexusEvents(){
  const pathname=usePathname();
  const lastPath=useRef<string|null>(null);
  useEffect(()=>{
    if(lastPath.current===pathname) return;
    lastPath.current=pathname;
    const id=pathname.match(PRODUCT_PATH)?.[1];
    if(id) record("product_view",id);
  },[pathname]);
  useEffect(()=>{
    const click=(event:MouseEvent)=>{
      if(!(event.target instanceof Element))return;
      const anchor=event.target.closest("a[href]");
      if(!(anchor instanceof HTMLAnchorElement)||anchor.origin!==location.origin)return;
      const id=anchor.pathname.match(PRODUCT_PATH)?.[1];
      if(id)record("product_click",id);
    };
    document.addEventListener("click",click,true);
    return()=>document.removeEventListener("click",click,true);
  },[]);
  return null;
}
