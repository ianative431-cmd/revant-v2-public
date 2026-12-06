type FlowStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type NativeOAuthFlow = { begin(): void; clear(): void; claim(): boolean };
export function createNativeOAuthFlow(getStorage: () => FlowStorage, now?: () => number): NativeOAuthFlow;
export const nativeOAuthFlow: NativeOAuthFlow;
