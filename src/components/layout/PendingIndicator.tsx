"use client";

import { useLinkStatus } from "next/link";

export default function PendingIndicator() {
  const { pending } = useLinkStatus();
  return pending ? (
    <span className="revant-nav-pending sr-only" role="status">
      Ouverture en cours
    </span>
  ) : null;
}
