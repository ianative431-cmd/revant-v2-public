import BottomNav from "@/components/layout/BottomNav";

// LocalTabs owns the interactive panel across navigation. Only the authenticated
// navigation options need a server render on this route.
export default function Page() {
  return <BottomNav />;
}
