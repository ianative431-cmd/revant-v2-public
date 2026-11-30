"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
export default function NotificationRealtimeSync({userId}:{userId:string}){
 const router=useRouter();
 useEffect(()=>{let active=true;let client:ReturnType<typeof createSupabaseBrowserClient>|null=null;try{
  client=createSupabaseBrowserClient();
  const channel=client.channel("revant-notifications-"+userId).on("postgres_changes",{event:"*",schema:"public",table:"notifications",filter:"user_id=eq."+userId},()=>{if(active)router.refresh();}).subscribe();
  return()=>{active=false;if(client)void client.removeChannel(channel);};
 }catch{return()=>{active=false;};}},[router,userId]);
 return null;
}
