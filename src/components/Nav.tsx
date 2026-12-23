"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "Сценарии" },
  { href: "/breakeven", label: "Окупаемость скидки" },
  { href: "/overview", label: "Обзор проекта" },
  { href: "/cashflow", label: "Денежный поток" },
  { href: "/assumptions", label: "Допущения" },
];

export function Nav({ userName }: { userName: string }) {
  const pathname = usePathname();

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    window.location.assign("/login");
  }

  return (
    <aside className="sidebar">
      <div className="logo">
        Пульс<span>проекта</span>
      </div>
      <nav>
        {ITEMS.map((item) => (
          <Link key={item.href} href={item.href} className={pathname === item.href ? "active" : ""}>
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="sidebar-user">
        <span>{userName}</span>
        <button className="link" onClick={logout}>
          Выйти
        </button>
      </div>
    </aside>
  );
}
