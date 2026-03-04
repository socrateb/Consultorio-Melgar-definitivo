import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import Sidebar from "./Sidebar";
import Header from "./Header";

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    if (window.matchMedia("(min-width: 981px)").matches) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileMenuOpen]);

  function toggleMobileMenu() {
    setMobileMenuOpen((prev) => !prev);
  }

  function closeMobileMenu() {
    setMobileMenuOpen(false);
  }

  return (
    <div className={`layout ${mobileMenuOpen ? "mobile-menu-open" : ""}`}>
      <Sidebar onNavigate={closeMobileMenu} />
      <button
        type="button"
        className="sidebar-backdrop"
        aria-label="Cerrar menu"
        onClick={closeMobileMenu}
      />

      <div className="main-content">
        <Header mobileExpanded={mobileMenuOpen} onToggleMobileMenu={toggleMobileMenu} />

        <div className="content">
          {children}
        </div>
      </div>
    </div>
  );
}
