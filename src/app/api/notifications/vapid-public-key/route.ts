import { NextResponse } from "next/server";
export const dynamic="force-dynamic";
export async function GET(){const publicKey=process.env.WEB_PUSH_VAPID_PUBLIC_KEY;if(!publicKey)return NextResponse.json({error:"Web Push non configuré."},{status:503});return NextResponse.json({publicKey},{headers:{"Cache-Control":"public,max-age=3600,stale-while-revalidate=86400"}});}
