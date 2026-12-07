'use client';

import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { BizWorkspace } from "@/components/biz/BizWorkspace";

export default function BizLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/biz/register") return children;
  return <Suspense fallback={<p className="p-6">Уншиж байна…</p>}><BizWorkspace key={pathname}>{children}</BizWorkspace></Suspense>;
}
