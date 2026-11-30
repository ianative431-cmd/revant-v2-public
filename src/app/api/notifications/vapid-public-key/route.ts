import { NextResponse } from "next/server";
export const dynamic="force-dynamic";
export async function GET(){
 const base=process.env.NEXT_PUBLIC_SUPABASE_URL;
 if(!base)return NextResponse.json({error:"Notifications non configurées."},{status:503});
 try{
  const response=await fetch(base.replace(/\/$/,"")+"/functions/v1/dispatch-user-notification",{cache:"no-store",signal:AbortSignal.timeout(8000)});
  if(!response.ok)return NextResponse.json({error:"Service de notifications indisponible."},{status:503});
  const payload=await response.json();
  if(typeof payload.publicKey!=="string"||payload.publicKey.length<80)return NextResponse.json({error:"Clé publique indisponible."},{status:503});
  return NextResponse.json({publicKey:payload.publicKey},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Service de notifications indisponible."},{status:503});}
}
