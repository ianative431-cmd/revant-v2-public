export function resolveDeploymentMode(configuredMode: string | undefined, nodeEnv: string | undefined): string;
export function isAdminSurfacePath(pathname: string): boolean;
export function isPrivateAdminAllowedPath(pathname: string): boolean;
export function isAccessScopeAllowed(mode: string, accessScope: string): boolean;
export function shouldBlockDeploymentPath(mode: string, pathname: string): boolean;
