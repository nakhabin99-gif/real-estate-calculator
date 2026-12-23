import type { ReactNode } from "react";
import { Nav } from "../../components/Nav";
import { requireUser } from "../../server/auth";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  return (
    <div className="shell">
      <Nav userName={user.name} />
      <main className="content">{children}</main>
    </div>
  );
}
