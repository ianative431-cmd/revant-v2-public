import {mkdirSync, copyFileSync, writeFileSync} from "node:fs";
import {regions, locations} from "../../src/lib/niger.mjs";
const root = "build/embedded";
mkdirSync(root+"/res/drawable-nodpi",{recursive:true});
mkdirSync(root+"/assets",{recursive:true});
copyFileSync("../../public/images/logo-revant-officiel-512.png",root+"/res/drawable-nodpi/revant.png");
writeFileSync(root+"/assets/locations.json", JSON.stringify(regions.flatMap(region => locations(region).map(city => ({region,city})))));
