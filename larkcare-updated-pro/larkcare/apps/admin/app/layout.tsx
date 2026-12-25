import type { Metadata } from "next";
import "./admin.css";

export const metadata: Metadata = {
  title: "Lark Care Admin",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>
    <header className="admin-topbar">
      <div className="page-shell admin-brand"><strong>Lark Care</strong><span>Store admin</span></div>
    </header>
    {children}
  </body></html>;
}
