import { cookies } from "next/headers";
import { REGION_COOKIE, REGIONS, parseRegion, regionalPrices } from "../../public/offline/region.js";
import { translator } from "../../public/offline/translations.js";

export async function getTranslator() {
  const region = parseRegion((await cookies()).get(REGION_COOKIE)?.value);
  return {
    t: translator(region.language),
    prefix: "+" + REGIONS.get(region.country)![1] + " ...",
    locale: regionalPrices(region).locale,
  };
}
