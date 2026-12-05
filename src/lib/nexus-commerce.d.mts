export const EVENT_TYPES: readonly string[];
export function canCollectAnalytics(consent: unknown): boolean;
export function canPersonalize(consent: unknown): boolean;
export function normalizeCommerceEvent(input: unknown, consent: unknown): {type:string;productId:string}|null;
export function smoothedConversion(purchases:number,exposures:number,alpha?:number,beta?:number):number;
export type ProductSignals={active:boolean;stock:number;interest?:number;purchases?:number;exposures?:number;quality?:number;trend?:number;availability?:number;novelty?:number};
export function scoreProduct(product:ProductSignals,consent:unknown):number|null;
export function rankProducts<T extends ProductSignals>(products:T[],consent:unknown):{product:T;score:number}[];
export function conversionRate(conversions:number,visitors:number):number|null;
