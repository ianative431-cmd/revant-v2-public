import { createSupabaseServerClient } from "@/lib/supabase/server";
import FloatingNavigation from "./FloatingNavigation";
export default async function SiteHeader({hideSearch=false}:{hideSearch?:boolean}){
 let allowAdd=false,userId:string|null=null,unreadCount=0;
 try{
  const supabase=await createSupabaseServerClient();
  const {data:{user}}=await supabase.auth.getUser();
  if(user){allowAdd=true;userId=user.id;const {count}=await supabase.from("notifications").select("id",{count:"exact",head:true}).eq("user_id",user.id).is("read_at",null);unreadCount=count??0;}
 }catch{allowAdd=false;userId=null;unreadCount=0;}
 return <FloatingNavigation hideSearch={hideSearch} allowAdd={allowAdd} userId={userId} initialUnreadCount={unreadCount}/>;
}
