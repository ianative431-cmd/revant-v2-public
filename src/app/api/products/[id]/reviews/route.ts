import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getPublishedProductReviews } from "@/server/products/reviews";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json({ error: "Référence produit invalide." }, { status: 400 });
  }

  const { searchParams } = new URL(request.url);
  const rawOffset = Number(searchParams.get("offset") ?? 0);
  const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.floor(rawOffset)) : 0;
  const rawLimit = Number(searchParams.get("limit") ?? 10);
  const limit = Number.isFinite(rawLimit) ? Math.min(20, Math.max(1, Math.floor(rawLimit))) : 10;

  try {
    const supabase = await createSupabaseServerClient();
    const result = await getPublishedProductReviews(supabase, id, offset, limit);
    return NextResponse.json(
      {
        reviews: result.reviews,
        total: result.total,
        hasMore: offset + result.reviews.length < result.total,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("GET /api/products/[id]/reviews failed", error);
    return NextResponse.json(
      { error: "Impossible de charger les avis pour le moment." },
      { status: 503 },
    );
  }
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  const { id: productId } = await params;
  if (!UUID_PATTERN.test(productId)) {
    return NextResponse.json({ error: "Référence produit invalide." }, { status: 400 });
  }

  const payload = await request.json().catch(() => null) as { orderId?: unknown; rating?: unknown } | null;
  if (
    !payload ||
    typeof payload.orderId !== "string" ||
    !UUID_PATTERN.test(payload.orderId) ||
    typeof payload.rating !== "number" ||
    !Number.isInteger(payload.rating) ||
    payload.rating < 1 ||
    payload.rating > 5
  ) {
    return NextResponse.json({ error: "Choisis une note entre 1 et 5 étoiles." }, { status: 400 });
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: "Connecte-toi pour noter cet article." }, { status: 401 });
    }

    // RLS verifies buyer ownership, delivered status and product membership in this order.
    const { data, error } = await supabase
      .from("reviews")
      .insert({
        user_id: user.id,
        product_id: productId,
        shop_id: null,
        order_id: payload.orderId,
        rating: payload.rating,
        title: null,
        body: null,
        is_published: false,
      })
      .select("id,rating,is_published")
      .single();

    if (error?.code === "23505") {
      return NextResponse.json({ error: "Tu as déjà noté cet article pour cette commande." }, { status: 409 });
    }
    if (error?.code === "42501") {
      return NextResponse.json({ error: "Seul l’acheteur d’une commande livrée peut noter cet article." }, { status: 403 });
    }
    if (error) throw error;

    return NextResponse.json(
      { review: data, message: "Merci. Ta note a été envoyée pour vérification." },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("POST /api/products/[id]/reviews failed", error);
    return NextResponse.json({ error: "Impossible d’enregistrer ta note pour le moment." }, { status: 503 });
  }
}
