import { validRates } from "../../../../public/offline/region.js";

// Only fetch a public EUR snapshot. Never forward request headers, cookies or order data.
const sources = [
  "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/eur.json",
  "https://latest.currency-api.pages.dev/v1/currencies/eur.json",
];

export async function GET() {
  for (const source of sources) {
    try {
      const res = await fetch(source, { next: { revalidate: 21600 }, signal: AbortSignal.timeout(3000) });
      if (!res.ok) continue;
      const data = await res.json();
      const rates = validRates({ date: data.date, USD: data.eur?.usd, NGN: data.eur?.ngn });
      if (rates)
        return Response.json(rates, { headers: { "Cache-Control": "public, max-age=900, s-maxage=3600" } });
    } catch {
      // Try the mirror if the primary source is unavailable.
    }
  }
  return Response.json(null, { status: 503, headers: { "Cache-Control": "no-store" } });
}
