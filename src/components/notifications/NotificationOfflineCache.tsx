"use client";
import { useEffect } from "react";
export type OfflineNotificationItem={id:string;type:string;category?:string|null;title:string;body:string|null;createdAt:string;readAt:string|null;imageUrl?:string|null;accentColor?:string|null;actionLabel?:string|null;actionUrl?:string|null};
const CACHE="revant-private-notifications-v1",KEY="/__revant_offline_notifications__";
function safeImage(value:string|null|undefined){if(!value)return null;try{const u=new URL(value),base=process.env.NEXT_PUBLIC_SUPABASE_URL?new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin:"";return u.protocol==="https:"&&u.origin===base&&u.pathname.startsWith("/storage/v1/object/public/notification-media/")?u.toString():null;}catch{return null;}}
export default function NotificationOfflineCache({userId,notifications}:{userId:string;notifications:OfflineNotificationItem[]}){
 useEffect(()=>{let cancelled=false;async function save(){if(!("caches" in window)||!navigator.onLine)return;try{
  const items=notifications.slice(0,50).map(n=>({id:n.id,type:n.type.slice(0,24),category:n.category?.slice(0,24)??null,title:n.title.slice(0,100),body:(n.body??"").slice(0,360),createdAt:n.createdAt,readAt:n.readAt,imageUrl:safeImage(n.imageUrl),accentColor:/^#[0-9a-f]{6}$/i.test(n.accentColor??"")?n.accentColor:"#F46A18",actionLabel:(n.actionLabel??"").slice(0,32),actionUrl:n.actionUrl?.startsWith("/")&&!n.actionUrl.startsWith("//")?n.actionUrl:null}));
  const cache=await caches.open(CACHE),key=new URL(KEY,location.origin).toString();
  await cache.put(key,new Response(JSON.stringify({userId,savedAt:Date.now(),notifications:items}),{headers:{"Content-Type":"application/json; charset=utf-8"}}));
  if(cancelled)return;localStorage.setItem("revant-offline-notifications-user",userId);
  const imageItems=items.filter(item=>item.imageUrl).slice(0,10);
  const keep=new Set(imageItems.map(x=>x.imageUrl).filter((x):x is string=>Boolean(x)));
  await Promise.all(imageItems.map(async item=>{if(!item.imageUrl||await cache.match(item.imageUrl))return;try{const response=await fetch(item.imageUrl,{mode:"cors",credentials:"omit",cache:"no-store"});const type=response.headers.get("content-type")??"";if(!response.ok||response.type==="opaque"||!type.startsWith("image/"))return;const blob=await response.clone().blob();if(blob.size>2*1024*1024)return;await cache.put(item.imageUrl,response);}catch{/* text remains available */}}));
  keep.add(new URL("/__revant_local_push_test__",location.origin).href);
  const requests=await cache.keys();await Promise.all(requests.filter(r=>r.url!==key&&!keep.has(r.url)).map(r=>cache.delete(r)));
 }catch{/* best-effort cache */}}
 void save();return()=>{cancelled=true;};
 },[userId,notifications]);
 return null;
}
