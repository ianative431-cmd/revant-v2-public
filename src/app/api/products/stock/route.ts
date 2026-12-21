import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const ids = new URL(request.url).searchParams.getAll("id");
  if (
    !ids.length ||
    ids.length > 20 ||
    ids.some((id) => !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))
  )
    return Response.json([], { status: 400 });
  const client = await createSupabaseServerClient();
  const { data, error } = await client
    .from("products")
    .select("id,stock_quantity,size_stock,product_type,base_price,currency")
    .eq("status", "active")
    .in("id", ids);
  if (error) return Response.json([], { status: 503 });
  return Response.json(data, { headers: { "Cache-Control": "private, no-store" } });
}
