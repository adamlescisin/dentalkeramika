"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { ReactNode, useEffect, useState } from "react";

// fullOnly: hidden from restricted admins (ADMIN_LIMITED_EMAILS).
const NAV: ({ href: string; label: string; exact?: boolean; fullOnly?: boolean } | null)[] = [
  { href: "/admin",              label: "Přehled",              exact: true },
  { href: "/admin/technici",     label: "Technici", fullOnly: true },
  { href: "/admin/kalendar",     label: "Google Kalendář", fullOnly: true },
  { href: "/admin/pracovni-doba",label: "Pracovní doba" },
  { href: "/admin/sluzby",       label: "Služby" },
  { href: "/admin/ordinace",     label: "Ordinace" },
  { href: "/admin/vsechny-rezervace", label: "Všechny rezervace" },
  { href: "/admin/rezervace",    label: "Čekající rezervace" },
  { href: "/admin/migrace",      label: "Migrace rezervací", fullOnly: true },
  null,
  { href: "/admin/nastaveni",    label: "Nastavení" },
];

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  // Restricted items stay hidden until we know this is a full admin.
  const [isFull, setIsFull] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch("/api/dk/v1/admin/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive) setIsFull(d?.role === "full"); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);
  const nav = NAV.filter((n) => n === null || !n.fullOnly || isFull);
  // The menu is open only for the route it was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const menuOpen = openOn === pathname;
  const setMenuOpen = (open: boolean) => setOpenOn(open ? pathname : null);

  // Lock page scroll while the mobile menu is open.
  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [menuOpen]);

  const current = nav.find((n) => n && isActive(n.href, n.exact));

  function isActive(href: string, exact?: boolean) {
    if (exact) return pathname === href;
    return pathname === href || pathname.startsWith(href + "/");
  }

  return (
    <>
      <style>{`
        .admin-shell {
          display: flex;
          min-height: 100vh;
          background: var(--porcelain);
        }
        .admin-sidebar {
          width: 220px;
          flex-shrink: 0;
          background: #fff;
          border-right: 1px solid var(--line);
          display: flex;
          flex-direction: column;
          position: sticky;
          top: 0;
          height: 100vh;
          overflow-y: auto;
        }
        .admin-sidebar-logo {
          padding: 20px 20px 12px;
          border-bottom: 1px solid var(--line);
        }
        .admin-sidebar-logo a {
          font-weight: 700;
          font-size: 15px;
          color: var(--ink);
          text-decoration: none;
          font-variation-settings: 'wdth' 112;
          letter-spacing: -0.01em;
        }
        .admin-sidebar-logo span {
          display: block;
          font-size: 10px;
          font-weight: 600;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #9aacb8;
          margin-top: 2px;
        }
        .admin-nav {
          flex: 1;
          padding: 8px 0;
          display: flex;
          flex-direction: column;
        }
        .admin-nav-item {
          display: block;
          padding: 8px 20px;
          font-size: 13px;
          font-weight: 500;
          color: #6b7f8a;
          text-decoration: none;
          border-left: 3px solid transparent;
          transition: color 0.12s, background 0.12s;
        }
        .admin-nav-item:hover {
          color: var(--ink);
          background: var(--porcelain);
        }
        .admin-nav-item.active {
          color: var(--cyan-deep);
          border-left-color: var(--cyan);
          background: color-mix(in srgb, var(--cyan) 8%, transparent);
          font-weight: 600;
        }
        .admin-nav-sep {
          border: none;
          border-top: 1px solid var(--line);
          margin: 6px 0;
        }
        .admin-sidebar-footer {
          padding: 12px 20px 20px;
          border-top: 1px solid var(--line);
        }
        .admin-logout {
          font-size: 12px;
          color: var(--status-cancelled);
          background: none;
          border: none;
          padding: 0;
          cursor: pointer;
        }
        .admin-logout:hover { opacity: 0.75; }
        .admin-content {
          flex: 1;
          min-width: 0;
          overflow-y: auto;
        }

        .admin-topbar { display: none; }

        @media (max-width: 768px) {
          .admin-shell { flex-direction: column; }
          .admin-topbar {
            display: flex;
            align-items: center;
            gap: 12px;
            position: sticky;
            top: 0;
            z-index: 40;
            height: 56px;
            padding: 0 8px 0 16px;
            padding-top: env(safe-area-inset-top);
            box-sizing: content-box;
            background: #fff;
            border-bottom: 1px solid var(--line);
          }
          .admin-topbar-brand {
            display: flex;
            flex-direction: column;
            min-width: 0;
            flex: 1;
            text-decoration: none;
          }
          .admin-topbar-brand b {
            font-size: 15px;
            font-weight: 700;
            color: var(--ink);
            font-variation-settings: 'wdth' 112;
            letter-spacing: -0.01em;
          }
          .admin-topbar-brand small {
            font-size: 12px;
            color: var(--cyan-deep);
            font-weight: 600;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          }
          .admin-burger {
            width: 44px;
            height: 44px;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            border: 1px solid var(--line);
            border-radius: 10px;
            background: #fff;
            color: var(--ink);
            cursor: pointer;
          }
          .admin-burger[aria-expanded="true"] {
            background: var(--porcelain);
            border-color: var(--cyan);
            color: var(--cyan-deep);
          }
          .admin-sidebar {
            display: none;
            position: fixed;
            top: calc(57px + env(safe-area-inset-top));
            left: 0;
            right: 0;
            bottom: 0;
            width: auto;
            height: auto;
            z-index: 39;
            border-right: none;
            padding-bottom: env(safe-area-inset-bottom);
            box-shadow: 0 12px 24px rgba(35, 50, 61, 0.12);
          }
          .admin-sidebar.open { display: flex; }
          .admin-sidebar-logo { display: none; }
          .admin-nav { padding: 8px 0; }
          .admin-nav-item {
            padding: 14px 20px;
            font-size: 16px;
          }
          .admin-sidebar-footer { padding: 16px 20px 24px; }
          .admin-logout { font-size: 15px; padding: 6px 0; }
          .admin-content { overflow-x: hidden; }
        }
      `}</style>
      <div className="admin-shell">
        <header className="admin-topbar">
          <Link href="/admin" className="admin-topbar-brand">
            <b>DK Admin</b>
            <small>{current?.label ?? "Administrace"}</small>
          </Link>
          <button
            type="button"
            className="admin-burger"
            aria-label={menuOpen ? "Zavřít menu" : "Otevřít menu"}
            aria-expanded={menuOpen}
            aria-controls="admin-sidebar"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
            ) : (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
            )}
          </button>
        </header>
        <aside id="admin-sidebar" className={`admin-sidebar${menuOpen ? " open" : ""}`}>
          <div className="admin-sidebar-logo">
            <Link href="/admin">DK Admin</Link>
            <span>Administrace</span>
          </div>
          <nav className="admin-nav">
            {nav.map((item, i) =>
              item === null ? (
                <hr key={i} className="admin-nav-sep" />
              ) : (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className={`admin-nav-item${isActive(item.href, item.exact) ? " active" : ""}`}
                >
                  {item.label}
                </Link>
              )
            )}
          </nav>
          <div className="admin-sidebar-footer">
            <form action="/api/dk/v1/auth/logout" method="POST">
              <button type="submit" className="admin-logout">Odhlásit se</button>
            </form>
          </div>
        </aside>
        <main className="admin-content">
          {children}
        </main>
      </div>
    </>
  );
}
