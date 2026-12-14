import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  CalendarDays,
  IndianRupee,
  Wallet,
  Bell,
  FileBarChart2,
  History,
  Settings,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { en } from '../i18n/en';

const NAV_ITEMS = [
  { to: '/', label: en.nav.dashboard, icon: LayoutDashboard, end: true },
  { to: '/members', label: en.nav.members, icon: Users },
  { to: '/collections', label: en.nav.collections, icon: CalendarDays },
  { to: '/payments', label: en.nav.payments, icon: IndianRupee },
  { to: '/payouts', label: en.nav.payouts, icon: Wallet },
  { to: '/reminders', label: en.nav.reminders, icon: Bell },
  { to: '/reports', label: en.nav.reports, icon: FileBarChart2 },
  { to: '/activity', label: en.nav.activity, icon: History },
  { to: '/settings', label: en.nav.settings, icon: Settings },
];

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const navLinks = (
    <nav className="flex-1 space-y-1 px-3 py-4">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-300 hover:bg-navy-800 hover:text-white'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:bg-navy-900 lg:text-white">
        <div className="border-b border-navy-800 px-5 py-5">
          <div className="text-xl font-bold tracking-tight text-white">{en.appName}</div>
          <p className="mt-1 text-xs text-teal-300">Collection Platform</p>
        </div>
        {navLinks}
        <div className="border-t border-navy-800 p-4">
          <div className="mb-3 text-xs text-slate-300">
            <div className="font-medium text-white">{user?.name}</div>
            <div className="truncate">{user?.email}</div>
          </div>
          <button
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-navy-800 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-navy-700"
          >
            <LogOut className="h-4 w-4" />
            <span>{en.auth.logout}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between bg-navy-900 px-4 py-3 text-white lg:hidden">
        <span className="text-lg font-bold">{en.appName}</span>
        <button
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle menu"
          className="rounded-lg p-2 hover:bg-navy-800"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <div className="relative flex w-64 flex-col bg-navy-900 text-white">
            <div className="border-b border-navy-800 px-5 py-4">
              <div className="text-lg font-bold">{en.appName}</div>
            </div>
            {navLinks}
            <div className="border-t border-navy-800 p-4">
              <button
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-navy-800 px-3 py-2 text-sm font-medium text-slate-200"
              >
                <LogOut className="h-4 w-4" />
                <span>{en.auth.logout}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-8">
        <div className="mx-auto max-w-7xl">
          <Outlet />
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar (Smartphone-first 1-tap access) */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-[#e2e8f0] bg-white px-1 py-1.5 shadow-lg lg:hidden">
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            `flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-semibold ${
              isActive ? 'text-[#0d9488]' : 'text-[#475569]'
            }`
          }
        >
          <LayoutDashboard className="h-5 w-5" />
          <span>Home</span>
        </NavLink>
        <NavLink
          to="/collections"
          className={({ isActive }) =>
            `flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-semibold ${
              isActive ? 'text-[#0d9488]' : 'text-[#475569]'
            }`
          }
        >
          <CalendarDays className="h-5 w-5" />
          <span>Months</span>
        </NavLink>
        <NavLink
          to="/payments"
          className={({ isActive }) =>
            `flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-semibold ${
              isActive ? 'text-[#0d9488]' : 'text-[#0f2942]'
            }`
          }
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0d9488] text-white shadow-sm">
            <IndianRupee className="h-4 w-4" />
          </div>
          <span>Collect</span>
        </NavLink>
        <NavLink
          to="/members"
          className={({ isActive }) =>
            `flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-semibold ${
              isActive ? 'text-[#0d9488]' : 'text-[#475569]'
            }`
          }
        >
          <Users className="h-5 w-5" />
          <span>Members</span>
        </NavLink>
        <NavLink
          to="/payouts"
          className={({ isActive }) =>
            `flex min-h-[48px] flex-1 flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-semibold ${
              isActive ? 'text-[#0d9488]' : 'text-[#475569]'
            }`
          }
        >
          <Wallet className="h-5 w-5" />
          <span>Payouts</span>
        </NavLink>
      </nav>
    </div>
  );
}
