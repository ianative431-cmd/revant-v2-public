"use client";

import Link, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";

function PendingIndicator() {
  const { pending } = useLinkStatus();
  return pending ? <span aria-hidden="true" className="revant-core-pending" /> : null;
}

export default function CoreNavLink({children, ...props}: ComponentProps<typeof Link>) {
  // Sensitive dynamic pages stay fresh; no eager fetch of the entire admin menu.
  return <Link {...props} prefetch={false}>{children}<PendingIndicator /></Link>;
}
