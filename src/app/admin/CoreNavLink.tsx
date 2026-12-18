"use client";

import Link, { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";

function PendingIndicator() {
  const { pending } = useLinkStatus();
  return pending ? <span aria-hidden="true" className="revant-core-pending" /> : null;
}

export default function CoreNavLink({ children, ...props }: ComponentProps<typeof Link>) {
  // Sensitive dynamic pages stay fresh; no eager fetch of the entire admin menu.
  const router = useRouter();
  const warm = () => {
    if (typeof props.href === "string" && props.href.startsWith("/admin/")) router.prefetch(props.href);
  };
  return (
    <Link
      onFocus={(e) => {
        if (e.currentTarget.matches(":focus-visible")) warm();
      }}
      onPointerDown={(e) => {
        if (e.pointerType === "touch" && e.isPrimary) warm();
      }}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") warm();
      }}
      {...props}
      prefetch={false}
    >
      {children}
      <PendingIndicator />
    </Link>
  );
}
