import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Bell,
  Clock,
  FileDown,
  Home,
  LayoutDashboard,
  List,
  Menu,
  Moon,
  PanelLeft,
  Plus,
  PlusCircle,
  RotateCcw,
  Search,
  Settings,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import type {
  NavTab,
  PaymentRecord,
  PdfDocType,
  SessionSettings,
  Transaction,
} from './types/debt';
import {
  calculateDashboardSummary,
  calculateTransactionMetrics,
  formatCurrency,
  formatDateId,
  generateId,
  generatePaymentNumber,
  todayIso,
} from './utils/finance';
import {
  clearSessionAll,
  DEFAULT_SETTINGS,
  hydrateTransactionBlobs,
  loadSessionSettings,
  loadSessionTransactions,
  loadUnexportedFlag,
  saveSessionSettings,
  saveSessionTransactions,
  saveUnexportedFlag,
} from './utils/storage';
import { cn } from './lib/utils';
import PendulumWipeHero from './components/ui/pendulum-wipe-hero';
import { DebtNoteFinanceDashboard } from './components/ui/finance-dashboard-workspace';
import { NeonScriptPartners } from './components/ui/neon-script-partners';
import { ConfirmDialog } from './components/ui/ConfirmDialog';
import { ToastContainer, type ToastMessage } from './components/ui/Toast';
import { TransactionFormView } from './components/views/TransactionFormView';
import { TransactionListView } from './components/views/TransactionListView';
import { TransactionDetailView } from './components/views/TransactionDetailView';
import { PaymentsView } from './components/views/PaymentsView';
import { DocumentsView } from './components/views/DocumentsView';
import { SettingsView } from './components/views/SettingsView';

type AppPage = 'landing' | 'dashboard';

const NAV_ITEMS: Array<{
  id: Exclude<NavTab, 'detail'>;
  label: string;
  shortLabel: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'ringkasan',
    label: 'Ringkasan',
    shortLabel: 'Ringkas',
    subtitle: 'Pantau utang, piutang, dan arus pembayaran sesi ini',
    icon: LayoutDashboard,
  },
  {
    id: 'catat',
    label: 'Catat Transaksi',
    shortLabel: 'Catat',
    subtitle: 'Tambahkan utang atau piutang baru lengkap dengan lampiran',
    icon: PlusCircle,
  },
  {
    id: 'daftar',
    label: 'Daftar Transaksi',
    shortLabel: 'Daftar',
    subtitle: 'Cari, saring, dan kelola seluruh transaksi sesi aktif',
    icon: List,
  },
  {
    id: 'pembayaran',
    label: 'Pembayaran',
    shortLabel: 'Bayar',
    subtitle: 'Catat cicilan, pelunasan, dan terbitkan kuitansi pembayaran',
    icon: Wallet,
  },
  {
    id: 'dokumen',
    label: 'Dokumen & Ekspor',
    shortLabel: 'Dokumen',
    subtitle: 'Pratinjau dan ekspor 7 jenis dokumen PDF profesional ukuran A4',
    icon: FileDown,
  },
  {
    id: 'pengaturan',
    label: 'Pengaturan',
    shortLabel: 'Atur',
    subtitle: 'Tampilan, rekening atau e-wallet default, dan preferensi dokumen',
    icon: Settings,
  },
];

const HEADER_ICON_BTN =
  'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-foreground transition-colors hover:bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background';

function readInitialPageFromUrl(): AppPage {
  if (typeof window === 'undefined') return 'landing';
  const params = new URLSearchParams(window.location.search);
  if (params.get('view') === 'dashboard' || params.get('autostart') === '1') {
    return 'dashboard';
  }
  if (window.location.hash === '#dashboard') {
    return 'dashboard';
  }
  return 'landing';
}

export default function App() {
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const notifBoxRef = useRef<HTMLDivElement | null>(null);
  const dashboardScrollRef = useRef<HTMLDivElement | null>(null);

  const [currentPage, setCurrentPage] = useState<AppPage>(() => readInitialPageFromUrl());

  const [transactions, setTransactions] = useState<Transaction[]>(() =>
    loadSessionTransactions()
  );
  const [settings, setSettings] = useState<SessionSettings>(() =>
    loadSessionSettings()
  );
  const [hasUnexported, setHasUnexported] = useState<boolean>(() =>
    loadUnexportedFlag()
  );

  const [activeTab, setActiveTab] = useState<NavTab>('ringkasan');
  const [selectedTrxId, setSelectedTrxId] = useState<string | null>(null);
  const [editingTrx, setEditingTrx] = useState<Transaction | null>(null);
  const [payPreselectId, setPayPreselectId] = useState<string | null>(null);
  const [docRequest, setDocRequest] = useState<{
    docType: PdfDocType;
    trxId?: string | null;
    paymentId?: string | null;
  }>({ docType: 'laporan' });

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);

  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = generateId('toast');
    setToasts((prev) => [...prev.slice(-2), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  // Hydrate attachment blobs from ephemeral IndexedDB after same-tab refresh
  useEffect(() => {
    let active = true;
    const initial = loadSessionTransactions();
    if (initial.length === 0) return;
    void hydrateTransactionBlobs(initial).then(({ transactions: hydrated, restoredCount }) => {
      if (active && restoredCount > 0) {
        setTransactions(hydrated);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Sync browser back/forward button between Landing Page and Dashboard Page
  useEffect(() => {
    const onPopState = () => {
      setCurrentPage(readInitialPageFromUrl());
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveSessionSettings(settings);
  }, [settings]);

  // Persist transactions metadata to sessionStorage + blobs to IndexedDB
  useEffect(() => {
    const res = saveSessionTransactions(transactions);
    if (!res.ok && res.error) {
      notify('error', res.error);
    }
  }, [transactions, notify]);

  // Persist dirty export state
  useEffect(() => {
    saveUnexportedFlag(hasUnexported);
  }, [hasUnexported]);

  // Warn user before leaving if unexported transactions exist
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (transactions.length > 0 && hasUnexported) {
        e.preventDefault();
        e.returnValue =
          'Anda memiliki perubahan transaksi yang belum diekspor ke PDF.';
        return e.returnValue;
      }
      return undefined;
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [transactions.length, hasUnexported]);

  // Close header popovers on outside click or Escape
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchOpen && searchBoxRef.current && !searchBoxRef.current.contains(target)) {
        setSearchOpen(false);
      }
      if (notifOpen && notifBoxRef.current && !notifBoxRef.current.contains(target)) {
        setNotifOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [searchOpen, notifOpen]);

  const openDashboardPage = useCallback((tab?: NavTab) => {
    if (tab) {
      setActiveTab(tab);
      if (tab !== 'catat') setEditingTrx(null);
    }
    setMobileMenuOpen(false);
    setSearchOpen(false);
    setNotifOpen(false);
    setCurrentPage('dashboard');

    const url = new URL(window.location.href);
    url.searchParams.set('view', 'dashboard');
    url.hash = '';
    if (window.location.href !== url.href) {
      window.history.pushState({ page: 'dashboard' }, '', url.toString());
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
    dashboardScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const openLandingPage = useCallback(() => {
    setMobileMenuOpen(false);
    setSearchOpen(false);
    setNotifOpen(false);
    setCurrentPage('landing');

    const url = new URL(window.location.href);
    url.searchParams.delete('view');
    url.searchParams.delete('autostart');
    url.hash = '';
    if (window.location.href !== url.href) {
      window.history.pushState({ page: 'landing' }, '', url.toString());
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const navigateTab = useCallback((tab: Exclude<NavTab, 'detail'>) => {
    setActiveTab(tab);
    if (tab !== 'catat') setEditingTrx(null);
    setMobileMenuOpen(false);
    setSearchOpen(false);
    setNotifOpen(false);
    dashboardScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const summary = useMemo(
    () => calculateDashboardSummary(transactions),
    [transactions]
  );

  const selectedTransaction = useMemo(
    () => transactions.find((t) => t.id === selectedTrxId) || null,
    [transactions, selectedTrxId]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = transactions.map((trx) => ({
      trx,
      metrics: calculateTransactionMetrics(trx),
    }));
    if (!q) return list.slice(0, 5);
    return list
      .filter(({ trx }) => {
        return (
          trx.transactionNumber.toLowerCase().includes(q) ||
          trx.title.toLowerCase().includes(q) ||
          trx.lender.name.toLowerCase().includes(q) ||
          trx.borrower.name.toLowerCase().includes(q)
        );
      })
      .slice(0, 6);
  }, [transactions, searchQuery]);

  const alerts = useMemo(() => {
    const items: Array<{
      id: string;
      kind: 'overdue' | 'upcoming' | 'export';
      title: string;
      subtitle: string;
      action: () => void;
    }> = [];

    for (const { transaction, metrics } of summary.upcomingDue) {
      items.push({
        id: `due-${transaction.id}`,
        kind: metrics.isOverdue ? 'overdue' : 'upcoming',
        title: metrics.isOverdue
          ? `Terlambat: ${transaction.title}`
          : metrics.dueStatus === 'Jatuh Tempo Hari Ini'
            ? `Jatuh tempo hari ini: ${transaction.title}`
            : `Segera jatuh tempo: ${transaction.title}`,
        subtitle: `${transaction.transactionNumber} · ${formatCurrency(
          metrics.remaining,
          transaction.currency
        )} · ${formatDateId(transaction.dueDate, true)}`,
        action: () => {
          setSelectedTrxId(transaction.id);
          setActiveTab('detail');
          setNotifOpen(false);
        },
      });
    }

    if (transactions.length > 0 && hasUnexported) {
      items.push({
        id: 'unexported-session',
        kind: 'export',
        title: 'Ada data yang belum diekspor',
        subtitle: 'Unduh laporan PDF sebelum menutup tab browser ini.',
        action: () => {
          setDocRequest({ docType: 'laporan' });
          setActiveTab('dokumen');
          setNotifOpen(false);
        },
      });
    }

    return items;
  }, [summary.upcomingDue, transactions.length, hasUnexported]);

  const currentNavMeta = useMemo(() => {
    if (activeTab === 'detail' && selectedTransaction) {
      return {
        label: selectedTransaction.transactionNumber,
        subtitle: `${selectedTransaction.title} · ${selectedTransaction.type}`,
      };
    }
    const found = NAV_ITEMS.find((item) => item.id === activeTab) || NAV_ITEMS[0];
    return { label: found.label, subtitle: found.subtitle };
  }, [activeTab, selectedTransaction]);

  const handleToggleTheme = () => {
    setSettings((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  };

  const handleSaveTransaction = (trx: Transaction, isEdit: boolean) => {
    setTransactions((prev) =>
      isEdit ? prev.map((item) => (item.id === trx.id ? trx : item)) : [trx, ...prev]
    );
    setHasUnexported(true);
    setEditingTrx(null);
    setSelectedTrxId(trx.id);
    setActiveTab('detail');
    dashboardScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    notify(
      'success',
      isEdit
        ? `Perubahan pada ${trx.transactionNumber} berhasil disimpan.`
        : `Transaksi ${trx.transactionNumber} berhasil dicatat.`
    );
  };

  const handleDeleteTransaction = (trxId: string) => {
    const target = transactions.find((t) => t.id === trxId);
    setTransactions((prev) => prev.filter((t) => t.id !== trxId));
    setHasUnexported(true);
    setSelectedTrxId(null);
    setActiveTab('daftar');
    notify(
      'info',
      target ? `Transaksi ${target.transactionNumber} dihapus.` : 'Transaksi dihapus.'
    );
  };

  const handleAddPayment = (trxId: string, payment: PaymentRecord) => {
    setTransactions((prev) =>
      prev.map((t) => {
        if (t.id !== trxId) return t;
        return {
          ...t,
          payments: [...t.payments, payment],
          updatedAt: new Date().toISOString(),
        };
      })
    );
    setHasUnexported(true);
    notify('success', `Pembayaran ${payment.paymentNumber} berhasil dicatat.`);
  };

  const handleSettleFull = (trxId: string) => {
    const trx = transactions.find((t) => t.id === trxId);
    if (!trx) return;
    const m = calculateTransactionMetrics(trx);
    if (m.remaining <= 0) return;

    const fullPayment: PaymentRecord = {
      id: generateId('pay'),
      paymentNumber: generatePaymentNumber(trx.payments),
      transactionId: trx.id,
      date: todayIso(),
      amount: m.remaining,
      method: trx.paymentMethod,
      payerName: trx.type === 'PIUTANG' ? trx.borrower.name : trx.lender.name,
      notes: 'Pelunasan penuh otomatis',
      createdAt: new Date().toISOString(),
    };
    handleAddPayment(trxId, fullPayment);
  };

  const handleUpdatePaymentNotes = (
    trxId: string,
    paymentId: string,
    updates: Partial<
      Pick<
        PaymentRecord,
        'notes' | 'referenceNumber' | 'method' | 'paymentChannel' | 'payerName' | 'date'
      >
    >
  ) => {
    setTransactions((prev) =>
      prev.map((t) => {
        if (t.id !== trxId) return t;
        return {
          ...t,
          payments: t.payments.map((p) =>
            p.id === paymentId ? { ...p, ...updates } : p
          ),
          updatedAt: new Date().toISOString(),
        };
      })
    );
    setHasUnexported(true);
    notify('success', 'Catatan pembayaran diperbarui.');
  };

  const handleDeletePayment = (trxId: string, paymentId: string) => {
    setTransactions((prev) =>
      prev.map((t) => {
        if (t.id !== trxId) return t;
        return {
          ...t,
          payments: t.payments.filter((p) => p.id !== paymentId),
          updatedAt: new Date().toISOString(),
        };
      })
    );
    setHasUnexported(true);
    notify('info', 'Catatan pembayaran dihapus.');
  };

  const handleOpenDocument = (
    docType: PdfDocType,
    trxId?: string | null,
    paymentId?: string | null
  ) => {
    setDocRequest({ docType, trxId, paymentId });
    setActiveTab('dokumen');
    dashboardScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetSession = () => {
    clearSessionAll();
    setTransactions([]);
    setSettings({ ...DEFAULT_SETTINGS, theme: settings.theme });
    setHasUnexported(false);
    setSelectedTrxId(null);
    setEditingTrx(null);
    setPayPreselectId(null);
    setDocRequest({ docType: 'laporan' });
    setActiveTab('ringkasan');
    notify('info', 'Seluruh data sesi telah dihapus.');
  };

  const heroLinks = useMemo(
    () => [
      { label: 'Ringkasan', href: '?view=dashboard', onClick: () => openDashboardPage('ringkasan') },
      { label: 'Daftar', href: '?view=dashboard', onClick: () => openDashboardPage('daftar') },
      { label: 'Pembayaran', href: '?view=dashboard', onClick: () => openDashboardPage('pembayaran') },
      { label: 'Dokumen', href: '?view=dashboard', onClick: () => openDashboardPage('dokumen') },
    ],
    [openDashboardPage]
  );

  // =========================================================================
  // PAGE 1: LANDING PAGE ONLY (Hero + Animated Monochrome Footer)
  // =========================================================================
  if (currentPage === 'landing') {
    return (
      <div className="min-h-screen bg-background text-foreground transition-colors">
        <PendulumWipeHero
          height="100svh"
          brand="DEBTNOTE"
          links={heroLinks}
          questions={[
            'UTANG BELUM\nTERCATAT?',
            'PIUTANG LUPA\nDITAGIH?',
            'BUKTI BAYAR\nTERCECER?',
          ]}
          answers={[
            'TERCATAT\nRAPI.',
            'TAGIHAN\nJELAS.',
            'SIAP EKSPOR\nPDF.',
          ]}
          tagline="Catat utang-piutang, kelola cicilan lintas bank dan e-wallet, buat surat tagihan, dan ekspor dokumen PDF A4 profesional."
          ctaLabel="Mulai Catat Sekarang"
          onCtaClick={() => openDashboardPage(transactions.length === 0 ? 'catat' : 'ringkasan')}
          recordCount={transactions.length}
          onOpenRecords={() => openDashboardPage('daftar')}
          theme={settings.theme}
          onToggleTheme={handleToggleTheme}
        />

        <div className="no-print">
          <NeonScriptPartners
            onNavigate={(tab) => openDashboardPage(tab)}
            onBackToTop={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          />
        </div>

        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        />
      </div>
    );
  }

  // =========================================================================
  // PAGE 2: FULL-SCREEN DASHBOARD ONLY (No Hero, No Landing Footer)
  // =========================================================================
  return (
    <div className="flex min-h-screen w-full bg-background text-foreground ambient-glass-bg lg:h-screen lg:overflow-hidden">
      {/* Collapsible Full-Height Desktop Sidebar */}
      <aside
        aria-label="Navigasi Utama DebtNote"
        className={cn(
          'hidden lg:flex lg:h-full lg:shrink-0 lg:flex-col border-r border-border glass-surface transition-[width] duration-200 ease-out no-print',
          sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-64'
        )}
      >
        {/* Sidebar Brand (returns to Landing Page) + Collapse Toggle */}
        <div
          className={cn(
            'flex h-16 shrink-0 items-center border-b border-border px-4',
            sidebarCollapsed ? 'justify-center' : 'justify-between gap-2'
          )}
        >
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={openLandingPage}
              title="Kembali ke halaman beranda"
              className="flex min-w-0 items-center gap-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl"
            >
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-xs font-bold tracking-tight text-primary-foreground">
                DN
              </span>
              <span className="truncate text-base font-bold tracking-tight text-foreground">
                DebtNote
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            title={sidebarCollapsed ? 'Perluas sidebar' : 'Ciutkan sidebar'}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <PanelLeft className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* 6 Main Navigation Routes */}
        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              activeTab === item.id ||
              (activeTab === 'detail' && item.id === 'daftar');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTab(item.id)}
                title={sidebarCollapsed ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  sidebarCollapsed && 'justify-center px-0',
                  active
                    ? 'text-primary-foreground'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-xl bg-primary shadow-sm"
                  />
                )}
                <Icon className="relative z-10 h-4 w-4 shrink-0" aria-hidden="true" />
                {!sidebarCollapsed && (
                  <span className="relative z-10 truncate">{item.label}</span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer Controls */}
        <div className="shrink-0 space-y-1.5 border-t border-border p-3">

          <button
            type="button"
            onClick={openLandingPage}
            title="Halaman Beranda"
            className={cn(
              'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring',
              sidebarCollapsed && 'justify-center px-0'
            )}
          >
            <Home className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!sidebarCollapsed && <span>Kembali ke Beranda</span>}
          </button>

          <button
            type="button"
            onClick={handleToggleTheme}
            title={settings.theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
            className={cn(
              'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring',
              sidebarCollapsed && 'justify-center px-0'
            )}
          >
            {settings.theme === 'dark' ? (
              <Sun className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            {!sidebarCollapsed && (
              <span>{settings.theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            title="Reset Data"
            className={cn(
              'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 outline-none focus-visible:ring-2 focus-visible:ring-ring',
              sidebarCollapsed && 'justify-center px-0'
            )}
          >
            <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!sidebarCollapsed && <span>Reset Data</span>}
          </button>
        </div>
      </aside>

      {/* Main Full-Screen Scrollable Column */}
      <div className="flex min-w-0 flex-1 flex-col lg:h-full lg:overflow-hidden">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border glass-surface px-4 sm:px-6 lg:px-8 no-print">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className={cn(HEADER_ICON_BTN, 'lg:hidden')}
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="min-w-0">
              <h1 className="truncate text-base font-bold tracking-tight text-foreground sm:text-lg">
                <span className="sm:hidden">
                  {activeTab === 'dokumen'
                    ? 'Dokumen'
                    : activeTab === 'daftar'
                      ? 'Daftar'
                      : activeTab === 'catat'
                        ? 'Catat'
                        : currentNavMeta.label}
                </span>
                <span className="hidden sm:inline">{currentNavMeta.label}</span>
              </h1>
              <p className="hidden truncate text-xs text-muted-foreground sm:block">
                {currentNavMeta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Live Search Popover */}
            <div ref={searchBoxRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setSearchOpen((v) => !v);
                  setNotifOpen(false);
                }}
                aria-label="Cari transaksi"
                aria-expanded={searchOpen}
                className={HEADER_ICON_BTN}
              >
                <Search className="h-4 w-4" aria-hidden="true" />
              </button>

              <AnimatePresence>
                {searchOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.14 }}
                    className="fixed left-4 right-4 top-20 z-50 rounded-2xl border border-border bg-card p-3 shadow-xl sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-80"
                  >
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        autoFocus
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari nomor, judul, atau nama pihak..."
                        className="w-full rounded-xl border border-border bg-background py-2 pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:ring-2 focus:ring-ring"
                      />
                    </div>

                    <div className="mt-2.5 max-h-64 space-y-1 overflow-y-auto">
                      {transactions.length === 0 ? (
                        <p className="px-2 py-4 text-center text-xs text-muted-foreground">
                          Belum ada transaksi pada sesi ini.
                        </p>
                      ) : searchResults.length === 0 ? (
                        <p className="px-2 py-4 text-center text-xs text-muted-foreground">
                          Tidak ditemukan transaksi yang cocok.
                        </p>
                      ) : (
                        searchResults.map(({ trx, metrics }) => (
                          <button
                            key={trx.id}
                            type="button"
                            onClick={() => {
                              setSelectedTrxId(trx.id);
                              setActiveTab('detail');
                              setSearchOpen(false);
                              setSearchQuery('');
                            }}
                            className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-muted"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-foreground">
                                {trx.title}
                              </p>
                              <p className="truncate text-[11px] text-muted-foreground">
                                {trx.transactionNumber} · {trx.type}
                              </p>
                            </div>
                            <span className="shrink-0 text-xs font-bold tabular-nums text-foreground">
                              {formatCurrency(metrics.totalObligation, trx.currency)}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Notifications Popover */}
            <div ref={notifBoxRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setSearchOpen(false);
                }}
                aria-label="Pengingat tagihan"
                aria-expanded={notifOpen}
                className={cn(HEADER_ICON_BTN, 'relative')}
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {alerts.length > 0 && (
                  <span className="absolute -right-1 -top-1 inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold tabular-nums text-destructive-foreground">
                    {alerts.length}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.14 }}
                    className="fixed left-4 right-4 top-20 z-50 rounded-2xl border border-border bg-card p-3 shadow-xl sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-80"
                  >
                    <div className="flex items-center justify-between px-1 pb-2 border-b border-border">
                      <span className="text-xs font-semibold text-foreground">
                        Pengingat Sesi
                      </span>
                      <span className="text-[11px] tabular-nums text-muted-foreground">
                        {alerts.length} item
                      </span>
                    </div>

                    <div className="mt-2 max-h-64 space-y-1.5 overflow-y-auto">
                      {alerts.length === 0 ? (
                        <p className="px-2 py-4 text-center text-xs text-muted-foreground">
                          Tidak ada tagihan jatuh tempo atau peringatan saat ini.
                        </p>
                      ) : (
                        alerts.map((alert) => (
                          <button
                            key={alert.id}
                            type="button"
                            onClick={alert.action}
                            className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-muted"
                          >
                            {alert.kind === 'overdue' ? (
                              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                            ) : alert.kind === 'upcoming' ? (
                              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
                            ) : (
                              <FileDown className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                            )}
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-foreground">
                                {alert.title}
                              </p>
                              <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                                {alert.subtitle}
                              </p>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={settings.theme === 'dark' ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className={cn(HEADER_ICON_BTN, 'hidden sm:inline-flex')}
            >
              {settings.theme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingTrx(null);
                setActiveTab('catat');
                dashboardScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:px-4 sm:text-sm"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Tambah Transaksi</span>
              <span className="sm:hidden">Catat</span>
            </button>
          </div>
        </header>

        {/* Full-Width Independently Scrollable Workspace Content */}
        <div
          ref={dashboardScrollRef}
          className="flex-1 overflow-y-auto"
        >
          <main className="mx-auto w-full max-w-[1680px] px-4 pt-5 pb-24 sm:px-6 lg:px-8 lg:pb-10">
            <motion.div
              key={activeTab === 'detail' ? `detail-${selectedTrxId}` : activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeTab === 'ringkasan' && (
                <DebtNoteFinanceDashboard
                  summary={summary}
                  transactions={transactions}
                  hasUnexported={hasUnexported}
                  onAddTransaction={() => {
                    setEditingTrx(null);
                    setActiveTab('catat');
                  }}
                  onRecordPaymentPage={() => {
                    setPayPreselectId(null);
                    setActiveTab('pembayaran');
                  }}
                  onQuickAddPayment={handleAddPayment}
                  onExportReport={() => handleOpenDocument('laporan')}
                  onOpenTransaction={(id) => {
                    setSelectedTrxId(id);
                    setActiveTab('detail');
                  }}
                  onViewAllTransactions={() => setActiveTab('daftar')}
                />
              )}

              {activeTab === 'catat' && (
                <TransactionFormView
                  existingTransactions={transactions}
                  editingTransaction={editingTrx}
                  defaultCurrency={settings.defaultCurrency}
                  onSave={handleSaveTransaction}
                  onCancel={() => {
                    setEditingTrx(null);
                    setActiveTab(selectedTrxId ? 'detail' : 'ringkasan');
                  }}
                  onNotify={notify}
                />
              )}

              {activeTab === 'daftar' && (
                <TransactionListView
                  transactions={transactions}
                  onAddTransaction={() => {
                    setEditingTrx(null);
                    setActiveTab('catat');
                  }}
                  onOpenTransaction={(id) => {
                    setSelectedTrxId(id);
                    setActiveTab('detail');
                  }}
                  onQuickPay={(id) => {
                    setPayPreselectId(id);
                    setActiveTab('pembayaran');
                  }}
                />
              )}

              {activeTab === 'detail' && selectedTransaction && (
                <TransactionDetailView
                  transaction={selectedTransaction}
                  onBack={() => setActiveTab('daftar')}
                  onEdit={(trx) => {
                    setEditingTrx(trx);
                    setActiveTab('catat');
                  }}
                  onRecordPayment={(id) => {
                    setPayPreselectId(id);
                    setActiveTab('pembayaran');
                  }}
                  onSettleFull={handleSettleFull}
                  onOpenDocument={handleOpenDocument}
                  onDeleteTransaction={handleDeleteTransaction}
                  onDeletePayment={handleDeletePayment}
                  onNotify={notify}
                />
              )}

              {activeTab === 'detail' && !selectedTransaction && (
                <div className="rounded-2xl border border-border bg-card p-12 text-center">
                  <p className="text-sm font-medium text-muted-foreground">
                    Transaksi tidak ditemukan atau telah dihapus.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('daftar')}
                    className="mt-4 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
                  >
                    Kembali ke Daftar
                  </button>
                </div>
              )}

              {activeTab === 'pembayaran' && (
                <PaymentsView
                  transactions={transactions}
                  preselectedTransactionId={payPreselectId}
                  onAddPayment={handleAddPayment}
                  onUpdatePaymentNotes={handleUpdatePaymentNotes}
                  onDeletePayment={handleDeletePayment}
                  onOpenReceipt={(trxId, payId) =>
                    handleOpenDocument('kuitansi', trxId, payId)
                  }
                  onNotify={notify}
                />
              )}

              {activeTab === 'dokumen' && (
                <DocumentsView
                  transactions={transactions}
                  settings={settings}
                  initialDocType={docRequest.docType}
                  initialTransactionId={docRequest.trxId}
                  initialPaymentId={docRequest.paymentId}
                  onUpdateSettings={setSettings}
                  onExported={() => {
                    setHasUnexported(false);
                  }}
                  onNotify={notify}
                />
              )}

              {activeTab === 'pengaturan' && (
                <SettingsView
                  settings={settings}
                  transactionCount={transactions.length}
                  hasUnexported={hasUnexported}
                  onUpdateSettings={setSettings}
                  onExportReport={() => handleOpenDocument('laporan')}
                  onResetSession={handleResetSession}
                />
              )}
            </motion.div>
          </main>
        </div>
      </div>

      {/* Mobile Slide-Over Navigation Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileMenuOpen(false)}
              className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="relative flex h-full w-72 max-w-[82vw] flex-col border-r border-border bg-card shadow-2xl"
            >
              <div className="flex h-16 items-center justify-between border-b border-border px-4">
                <button
                  type="button"
                  onClick={openLandingPage}
                  className="flex items-center gap-2.5 text-left"
                >
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-xs font-bold text-primary-foreground">
                    DN
                  </span>
                  <span className="text-base font-bold tracking-tight text-foreground">
                    DebtNote
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Tutup menu"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <nav className="flex-1 space-y-1 p-3">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active =
                    activeTab === item.id ||
                    (activeTab === 'detail' && item.id === 'daftar');
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateTab(item.id)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors',
                        active
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="space-y-1.5 border-t border-border p-3">
                <button
                  type="button"
                  onClick={openLandingPage}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <Home className="h-4 w-4 shrink-0" />
                  <span>Kembali ke Beranda</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleTheme}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  {settings.theme === 'dark' ? (
                    <Sun className="h-4 w-4 shrink-0" />
                  ) : (
                    <Moon className="h-4 w-4 shrink-0" />
                  )}
                  <span>{settings.theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setConfirmResetOpen(true);
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-destructive hover:bg-destructive/10"
                >
                  <RotateCcw className="h-4 w-4 shrink-0" />
                  <span>Reset Data</span>
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navigasi Mobile"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-border glass-surface lg:hidden no-print"
      >
        <div className="grid h-16 grid-cols-6 px-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              activeTab === item.id ||
              (activeTab === 'detail' && item.id === 'daftar');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTab(item.id)}
                className={cn(
                  'flex min-h-[44px] flex-col items-center justify-center gap-1 transition-colors',
                  active ? 'text-primary' : 'text-muted-foreground'
                )}
              >
                <Icon className="h-[19px] w-[19px]" />
                <span className="max-w-full truncate text-[10px] font-medium leading-none">
                  {item.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset seluruh data?"
        description="Semua catatan utang-piutang, pembayaran, lampiran bukti, dan tanda tangan akan dihapus."
        confirmLabel="Reset Data"
        destructive
        onConfirm={() => {
          setConfirmResetOpen(false);
          handleResetSession();
        }}
        onCancel={() => setConfirmResetOpen(false)}
      />

      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
