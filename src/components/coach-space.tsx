"use client";
import NextImage from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Home, Footprints, Users, Wallet, LayoutGrid, Search, Plus, RefreshCw,
  CreditCard, MessageCircle, ChevronRight, ChevronLeft, ChevronDown,
  CheckCircle2, AlertTriangle, WifiOff, Clock, Download, ReceiptText, Ban,
  Dumbbell, Send, Settings2, Smartphone, Info, Eye, LogOut, Pencil, Check,
  Trash2, LoaderCircle, ShieldCheck, X, ArrowUpRight, ScanLine, FileText, Store,
} from "lucide-react";
import {
  money, dateLabel, fullDateLabel, timeLabel, dayKey, dayStart,
  currentSubscription, latestSubscription, memberStatus, daysLeft, revenue,
  csvCell, renewalAlerts, expiredMembers, hasRecentVisit, parseMemberQr,
  type Snapshot, type Member,
} from "@/lib/domain";
import type { PendingVisit } from "@/lib/offline";
import { useNow } from "@/lib/use-now";
import { downloadPdf } from "@/lib/pdf";
import { Avatar, Badge, StatusBadge, type OpenModal } from "./ui";
import { RevenueChart } from "./dashboard";
import { QrScanner } from "./qr-scanner";
import type { ActionResult } from "./dialogs";

type CoachTab = "home" | "attendance" | "clients" | "finances" | "more";
type MoreSection = "menu" | "reminders" | "equipment" | "messages" | "settings";
type ClientFilter = "all" | "active" | "soon" | "expired" | "session" | "inactive";

type Props = {
  data: Snapshot;
  online: boolean;
  syncing: boolean;
  pending: PendingVisit[];
  open: OpenModal;
  onSync: () => Promise<void>;
  onAction: (name: string, body: unknown) => Promise<ActionResult>;
  onDiscard: (id: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSwitchRole?: () => void;
  notify: (message: string, kind?: "success" | "error") => void;
};

function matchesMember(member: Member, query: string) {
  const clean = query.trim().replace(/^YTF:/i, "").toLowerCase();
  if (!clean) return true;
  return `${member.name} ${member.phone} ${member.code} ${member.id}`.toLowerCase().includes(clean);
}

function downloadCsv(filename: string, rows: unknown[][]) {
  const blob = new Blob(["\uFEFF" + rows.map(r => r.map(csvCell).join(";")).join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function CoachSpace({
  data, online, syncing, pending, open, onSync, onAction, onDiscard, onSignOut, onSwitchRole, notify,
}: Props) {
  const now = useNow();
  const [tab, setTab] = useState<CoachTab>("home");
  const [moreSection, setMoreSection] = useState<MoreSection>("menu");
  const [clientFilter, setClientFilter] = useState<ClientFilter>("all");
  const [busyVisitId, setBusyVisitId] = useState<string | null>(null);
  const [focusAttendance, setFocusAttendance] = useState(0);
  const [focusHomeSearch, setFocusHomeSearch] = useState(0);

  const nowDate = useMemo(() => new Date(now), [now]);
  const todayKey = dayKey(nowDate);
  const stale = now - new Date(data.syncedAt).getTime() > 86400000;

  const soonList = useMemo(() => renewalAlerts(data, nowDate), [data, nowDate]);
  const expiredList = useMemo(() => {
    const todayIds = new Set(soonList.map(a => a.member.id));
    return expiredMembers(data, nowDate).filter(item => !todayIds.has(item.member.id));
  }, [data, nowDate, soonList]);
  const totalReminders = soonList.length + expiredList.length;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [tab, moreSection]);

  const goTab = (next: CoachTab) => {
    setTab(next);
    if (next === "more") setMoreSection("menu");
  };

  const quickCheckIn = async (member: Member) => {
    if (busyVisitId) return;
    setBusyVisitId(member.id);
    try {
      await onAction("visits", { operationId: crypto.randomUUID(), memberId: member.id });
    } catch (e) {
      notify(e instanceof Error ? e.message : "Impossible d’enregistrer la présence.", "error");
    } finally {
      setBusyVisitId(null);
    }
  };

  const navItems: { id: CoachTab; label: string; icon: typeof Home; badge?: number; tone?: "orange" | "amber" }[] = [
    { id: "home", label: "Accueil", icon: Home },
    { id: "attendance", label: "Présences", icon: Footprints, badge: pending.length || undefined, tone: "amber" },
    { id: "clients", label: "Clients", icon: Users },
    { id: "finances", label: "Finances", icon: Wallet },
    { id: "more", label: "Plus", icon: LayoutGrid, badge: soonList.length || undefined, tone: "orange" },
  ];

  const syncLabel = syncing
    ? "Synchronisation…"
    : !online
      ? "Hors ligne"
      : pending.length > 0
        ? `${pending.length} en attente`
        : "À jour";

  return (
    <div className="cc-shell">
      <header className="cc-topbar">
        <div className="cc-topbar-inner">
          <button className="cc-brand" onClick={() => goTab("home")} aria-label="Accueil Yirou Très Fort">
            <NextImage unoptimized width={80} height={80} src="/logo.svg" alt="" />
            <span>
              YIROU<b>.</b>
              <small>TRÈS FORT</small>
            </span>
            {data.workspace.demo && <em className="cc-demo-pill">DÉMO</em>}
          </button>

          <nav className="cc-desktop-nav" aria-label="Navigation principale">
            {navItems.map(item => (
              <button
                key={item.id}
                className={tab === item.id ? "on" : ""}
                aria-label={item.badge ? `${item.label} (${item.badge})` : item.label}
                aria-current={tab === item.id ? "page" : undefined}
                onClick={() => goTab(item.id)}
              >
                <item.icon size={17} strokeWidth={tab === item.id ? 2.2 : 1.8} />
                <span>{item.label}</span>
                {item.badge ? <i aria-hidden="true" className={`cc-nav-badge ${item.tone ?? "orange"}`}>{item.badge}</i> : null}
              </button>
            ))}
          </nav>

          <div className="cc-top-actions">
            <button
              className={`cc-sync-pill ${!online || pending.length > 0 || stale ? "warn" : "ok"}`}
              onClick={() => open({ type: "sync" })}
              aria-label="État de la synchronisation"
            >
              {syncing ? (
                <RefreshCw size={14} className="spin" />
              ) : online && !pending.length && !stale ? (
                <CheckCircle2 size={14} />
              ) : (
                <WifiOff size={14} />
              )}
              <span>{syncLabel}</span>
            </button>
            <button
              className="cc-top-icon cc-desktop-only"
              onClick={() => void onSignOut()}
              aria-label="Se déconnecter"
              title="Se déconnecter"
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </header>

      {(!online || stale || pending.length > 0) && (
        <div className={`cc-banner ${stale ? "stale" : ""}`} role="status">
          <div className="cc-banner-inner">
            {!online ? <WifiOff size={16} /> : <Clock size={16} />}
            <span>
              {!online
                ? stale
                  ? "Hors ligne · données de plus de 24 h. "
                  : "Hors ligne · "
                : stale
                  ? "Données anciennes (+24 h) · "
                  : `${pending.length} présence${pending.length > 1 ? "s" : ""} en attente de validation · `}
              Dernière synchro : {dateLabel(data.syncedAt)} à {timeLabel(data.syncedAt)}.
            </span>
            <button
              onClick={() => (pending.length > 0 ? open({ type: "sync" }) : void onSync())}
              className="cc-banner-btn"
            >
              <RefreshCw size={13} className={syncing ? "spin" : ""} />
              {pending.length > 0 ? "Vérifier" : "Synchroniser"}
            </button>
          </div>
        </div>
      )}

      <main className="cc-main" id="main-content">
        {tab === "home" && (
          <CoachHome
            data={data}
            now={now}
            todayKey={todayKey}
            online={online}
            stale={stale}
            pending={pending}
            soonList={soonList}
            expiredCount={expiredList.length}
            busyVisitId={busyVisitId}
            focusSearchSignal={focusHomeSearch}
            open={open}
            onCheckIn={quickCheckIn}
            onOpenAttendance={() => {
              setTab("attendance");
              setFocusAttendance(v => v + 1);
            }}
            onOpenClients={filter => {
              setClientFilter(filter);
              setTab("clients");
            }}
            onOpenFinances={() => setTab("finances")}
            onOpenReminders={() => {
              setTab("more");
              setMoreSection("reminders");
            }}
            onTriggerSearch={() => setFocusHomeSearch(v => v + 1)}
          />
        )}

        {tab === "attendance" && (
          <CoachAttendance
            data={data}
            now={now}
            todayKey={todayKey}
            online={online}
            syncing={syncing}
            stale={stale}
            pending={pending}
            busyVisitId={busyVisitId}
            focusSignal={focusAttendance}
            open={open}
            onCheckIn={quickCheckIn}
            onSync={onSync}
            onDiscard={onDiscard}
          />
        )}

        {tab === "clients" && (
          <CoachClients
            data={data}
            now={now}
            online={online}
            stale={stale}
            pending={pending}
            filter={clientFilter}
            setFilter={setClientFilter}
            soonIds={new Set(soonList.map(a => a.member.id))}
            soonCount={soonList.length}
            expiredCount={expiredList.length}
            busyVisitId={busyVisitId}
            open={open}
            onCheckIn={quickCheckIn}
          />
        )}

        {tab === "finances" && (
          <CoachFinances data={data} now={now} online={online} open={open} />
        )}

        {tab === "more" && (
          <CoachMore
            data={data}
            online={online}
            pending={pending}
            section={moreSection}
            setSection={setMoreSection}
            soonList={soonList}
            expiredList={expiredList}
            totalReminders={totalReminders}
            open={open}
            onAction={onAction}
            onSignOut={onSignOut}
            onSwitchRole={onSwitchRole}
            notify={notify}
          />
        )}

        {data.workspace.demo && (
          <div className="cc-footer-demo">
            <span>Mode démonstration · données fictives</span>
            {onSwitchRole && (
              <button onClick={onSwitchRole}>
                Tester l’espace client <ArrowUpRight size={13} />
              </button>
            )}
          </div>
        )}
      </main>

      <nav className="cc-tabbar" aria-label="Navigation mobile">
        {navItems.map(item => (
          <button
            key={item.id}
            className={tab === item.id ? "on" : ""}
            aria-label={item.badge ? `${item.label} (${item.badge})` : item.label}
            aria-current={tab === item.id ? "page" : undefined}
            onClick={() => goTab(item.id)}
          >
            <span className="cc-tab-icon">
              <item.icon size={21} strokeWidth={tab === item.id ? 2.3 : 1.85} />
              {item.badge ? <i aria-hidden="true" className={`cc-tab-dot ${item.tone ?? "orange"}`}>{item.badge > 9 ? "9+" : item.badge}</i> : null}
            </span>
            <span className="cc-tab-label">{item.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

/* ============================================================
   ONGLET 1 : ACCUEIL (4 chiffres essentiels + actions rapides)
   ============================================================ */
function CoachHome({
  data, now, todayKey, online, stale, pending, soonList, expiredCount,
  busyVisitId, focusSearchSignal, open, onCheckIn,
  onOpenAttendance, onOpenClients, onOpenFinances, onOpenReminders, onTriggerSearch,
}: {
  data: Snapshot;
  now: number;
  todayKey: string;
  online: boolean;
  stale: boolean;
  pending: PendingVisit[];
  soonList: ReturnType<typeof renewalAlerts>;
  expiredCount: number;
  busyVisitId: string | null;
  focusSearchSignal: number;
  open: OpenModal;
  onCheckIn: (member: Member) => Promise<void>;
  onOpenAttendance: () => void;
  onOpenClients: (filter: ClientFilter) => void;
  onOpenFinances: () => void;
  onOpenReminders: () => void;
  onTriggerSearch: () => void;
}) {
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusSearchSignal > 0) {
      searchRef.current?.focus();
      searchRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [focusSearchSignal]);

  const monthStart = new Date(todayKey.slice(0, 7) + "-01T00:00:00+01:00");
  const totalClients = data.members.length;
  const activeSubs = data.members.filter(m => memberStatus(data, m) === "active").length;
  const confirmedToday = data.visits.filter(v => v.status === "confirmed" && dayKey(v.occurredAt) === todayKey);
  const pendingToday = pending.filter(v => dayKey(v.occurredAt) === todayKey);
  const todayVisitsCount = confirmedToday.length + pendingToday.length;
  const monthRevenue = revenue(data.payments, monthStart);

  const quickResults = query.trim()
    ? data.members.filter(m => matchesMember(m, query)).slice(0, 6)
    : [];

  const latestToday = [
    ...pendingToday.map(v => ({ id: v.id, memberId: v.memberId, occurredAt: v.occurredAt, isPending: true, treadmill: true })),
    ...confirmedToday.map(v => ({ id: v.id, memberId: v.memberId, occurredAt: v.occurredAt, isPending: false, treadmill: v.treadmill })),
  ]
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .slice(0, 4);

  return (
    <div className="cc-page">
      <section className="cc-greeting">
        <div>
          <span className="cc-eyebrow">ESPACE COACH</span>
          <h1>Bonjour, Coach 👋</h1>
          <p className="cc-date-text">{dateLabel(new Date(now), { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
        </div>
      </section>

      {/* Recherche rapide d'un client */}
      <section className="cc-search-block">
        <div className="cc-search-box">
          <Search size={19} />
          <input
            ref={searchRef}
            aria-label="Rechercher un client"
            placeholder="Rechercher un client (nom, téléphone, code YTF…)"
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
          {query && (
            <button type="button" className="cc-clear-btn" aria-label="Effacer la recherche" onClick={() => setQuery("")}>
              <X size={16} />
            </button>
          )}
        </div>
        {query.trim() !== "" && (
          <div className="cc-quick-results">
            {quickResults.length ? (
              quickResults.map(member => {
                const sub = currentSubscription(data, member.id);
                const recent = hasRecentVisit(data.visits, pending, member.id, now);
                const status = memberStatus(data, member);
                const isSoon = Boolean(sub && daysLeft(sub.endsAt) <= 3);
                return (
                  <div className="cc-quick-row" key={member.id}>
                    <button className="cc-person-btn" onClick={() => open({ type: "profile", memberId: member.id })}>
                      <Avatar member={member} />
                      <div>
                        <strong>{member.name}</strong>
                        <small>{member.code} · {sub ? `${sub.planName}` : status === "expired" ? "Expiré" : status === "inactive" ? "Désactivé" : "À la séance"}</small>
                      </div>
                    </button>
                    <div className="cc-quick-row-actions">
                      {(isSoon || status === "expired") && (
                        <button
                          className="cc-wa-icon"
                          aria-label={`Relancer ${member.name} sur WhatsApp`}
                          title="Relancer sur WhatsApp"
                          onClick={() => open({ type: "reminder", memberId: member.id })}
                        >
                          <MessageCircle size={17} />
                        </button>
                      )}
                      {member.status === "active" && sub ? (
                        <button
                          className={`cc-mini-btn ${recent ? "done" : "orange"}`}
                          disabled={Boolean(recent) || busyVisitId === member.id || (!online && stale)}
                          onClick={() => void onCheckIn(member)}
                        >
                          {busyVisitId === member.id ? <LoaderCircle size={14} className="spin" /> : recent ? <Check size={14} /> : <Footprints size={14} />}
                          {recent ? timeLabel(recent.occurredAt) : "Présence"}
                        </button>
                      ) : member.status === "active" ? (
                        <button
                          className="cc-mini-btn dark"
                          disabled={!online}
                          onClick={() => open({ type: "payment", memberId: member.id })}
                        >
                          <Wallet size={14} />Payer
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="cc-empty-inline">Aucun client trouvé pour « {query} ».</p>
            )}
          </div>
        )}
      </section>

      {/* PRIORITÉ 1 : Uniquement les 4 chiffres essentiels */}
      <section className="cc-kpi-grid" aria-label="Indicateurs essentiels">
        <button className="cc-kpi" onClick={() => onOpenClients("all")}>
          <span className="cc-kpi-icon blue"><Users size={20} /></span>
          <strong>{totalClients}</strong>
          <span>Clients inscrits</span>
        </button>
        <button className="cc-kpi" onClick={onOpenAttendance}>
          <span className="cc-kpi-icon purple"><Footprints size={20} /></span>
          <strong>
            {todayVisitsCount}
            {pendingToday.length > 0 && <em className="cc-kpi-sub">+{pendingToday.length}</em>}
          </strong>
          <span>Présences aujourd’hui</span>
        </button>
        <button className="cc-kpi" onClick={() => onOpenClients("active")}>
          <span className="cc-kpi-icon green"><CheckCircle2 size={20} /></span>
          <strong>{activeSubs}</strong>
          <span>Abonnements actifs</span>
        </button>
        <button className="cc-kpi cc-kpi-dark" onClick={onOpenFinances}>
          <span className="cc-kpi-icon orange-dark"><Wallet size={20} /></span>
          <strong>{money(monthRevenue)} <small>F</small></strong>
          <span>Recettes du mois</span>
        </button>
      </section>

      {/* PRIORITÉ 3 : Actions rapides */}
      <section className="cc-card">
        <div className="cc-card-head">
          <h2>Actions rapides</h2>
        </div>
        <button className="cc-hero-action" onClick={onOpenAttendance}>
          <span className="cc-hero-action-icon"><Footprints size={22} /></span>
          <div>
            <strong>Enregistrer une présence</strong>
            <small>{online ? "Chercher un client et valider en 1 clic" : "Mode hors ligne · mise en attente auto"}</small>
          </div>
          <ChevronRight size={20} />
        </button>
        <div className="cc-actions-grid">
          <button className="cc-action-tile" onClick={() => open({ type: "member" })}>
            <span className="cc-tile-icon blue"><Plus size={20} /></span>
            <strong>Ajouter un client</strong>
          </button>
          <button className="cc-action-tile" onClick={() => open({ type: "payment", mode: "subscription" })}>
            <span className="cc-tile-icon green"><RefreshCw size={19} /></span>
            <strong>Ajouter / renouveler un abonnement</strong>
          </button>
          <button className="cc-action-tile" onClick={() => open({ type: "payment", mode: "all" })}>
            <span className="cc-tile-icon orange"><CreditCard size={19} /></span>
            <strong>Enregistrer un paiement</strong>
          </button>
          <button className="cc-action-tile" onClick={onTriggerSearch}>
            <span className="cc-tile-icon purple"><Search size={19} /></span>
            <strong>Rechercher un client</strong>
          </button>
        </div>
      </section>

      <div className="cc-two-col">
        {/* PRIORITÉ 6 : Relances WhatsApp à préparer */}
        <section className="cc-card">
          <div className="cc-card-head">
            <div>
              <h2>À relancer sur WhatsApp</h2>
              <p>
                {soonList.length} expire{soonList.length > 1 ? "nt" : ""} bientôt
                {expiredCount > 0 ? ` · ${expiredCount} déjà expiré${expiredCount > 1 ? "s" : ""}` : ""}
              </p>
            </div>
            {(soonList.length > 0 || expiredCount > 0) && (
              <span className="cc-pill-count orange">{soonList.length + expiredCount}</span>
            )}
          </div>
          {soonList.length > 0 ? (
            <div className="cc-simple-list">
              {soonList.slice(0, 4).map(({ member, subscription, expiredToday, days }) => (
                <div className="cc-list-row" key={member.id}>
                  <button className="cc-person-btn" onClick={() => open({ type: "profile", memberId: member.id })}>
                    <Avatar member={member} />
                    <div>
                      <strong>{member.name}</strong>
                      <small>{subscription.planName} · {dateLabel(subscription.endsAt)}</small>
                    </div>
                  </button>
                  <div className="cc-row-right">
                    <Badge tone={expiredToday ? "red" : "orange"}>
                      {expiredToday ? "Aujourd’hui" : days === 1 ? "Demain" : `Dans ${days} j`}
                    </Badge>
                    <button
                      className="cc-wa-btn"
                      onClick={() => open({ type: "reminder", memberId: member.id })}
                    >
                      <MessageCircle size={15} />
                      <span>Relancer</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="cc-ok-box">
              <CheckCircle2 size={22} />
              <span>Aucun abonnement n’expire dans les 3 prochains jours.</span>
            </div>
          )}
          <button className="cc-card-footer-btn" onClick={onOpenReminders}>
            Voir toutes les relances WhatsApp ({soonList.length + expiredCount})
            <ChevronRight size={16} />
          </button>
        </section>

        {/* Dernières présences du jour */}
        <section className="cc-card">
          <div className="cc-card-head">
            <div>
              <h2>Dernières présences du jour</h2>
              <p>{todayVisitsCount} entrée{todayVisitsCount > 1 ? "s" : ""} enregistrée{todayVisitsCount > 1 ? "s" : ""}</p>
            </div>
          </div>
          {latestToday.length > 0 ? (
            <div className="cc-simple-list">
              {latestToday.map(item => {
                const member = data.members.find(m => m.id === item.memberId);
                if (!member) return null;
                return (
                  <button
                    key={item.id}
                    className="cc-list-row clickable"
                    onClick={() => open({ type: "profile", memberId: member.id, tab: "visits" })}
                  >
                    <div className="cc-person-btn">
                      <Avatar member={member} />
                      <div>
                        <strong>{member.name}</strong>
                        <small>{item.isPending ? "Hors ligne · en attente" : item.treadmill ? "Tapis roulant inclus" : "Séance classique"}</small>
                      </div>
                    </div>
                    <div className="cc-row-right">
                      {item.isPending && <Badge tone="orange">En attente</Badge>}
                      <span className="cc-time-chip">{timeLabel(item.occurredAt)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="cc-ok-box neutral">
              <Footprints size={22} />
              <span>Aucune présence enregistrée aujourd’hui.</span>
            </div>
          )}
          <button className="cc-card-footer-btn" onClick={onOpenAttendance}>
            Ouvrir les présences
            <ChevronRight size={16} />
          </button>
        </section>
      </div>
    </div>
  );
}

/* ============================================================
   ONGLET 2 : PRÉSENCES (Pointage rapide 1 clic + hors ligne)
   ============================================================ */
function CoachAttendance({
  data, now, todayKey, online, syncing, stale, pending, busyVisitId, focusSignal,
  open, onCheckIn, onSync, onDiscard,
}: {
  data: Snapshot;
  now: number;
  todayKey: string;
  online: boolean;
  syncing: boolean;
  stale: boolean;
  pending: PendingVisit[];
  busyVisitId: string | null;
  focusSignal: number;
  open: OpenModal;
  onCheckIn: (member: Member) => Promise<void>;
  onSync: () => Promise<void>;
  onDiscard: (id: string) => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [dateFilter, setDateFilter] = useState<"today" | "all" | "custom">("today");
  const [customDate, setCustomDate] = useState(todayKey);
  const [limit, setLimit] = useState(12);
  const inputRef = useRef<HTMLInputElement>(null);
  const [scanning, setScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState("");
  const lastScan = useRef({ text: "", at: 0 });

  function handleScan(text: string) {
    const at = Date.now();
    if (lastScan.current.text === text && at - lastScan.current.at < 3000) return;
    lastScan.current = { text, at };
    const id = parseMemberQr(text);
    const found = id ? data.members.find(m => m.id === id) : undefined;
    if (!found) {
      setScanMessage("QR non reconnu. Présentez la carte numérique d’un membre de cette salle.");
      return;
    }
    if (found.status !== "active") {
      setScanMessage(`Le dossier de ${found.name} est désactivé.`);
      return;
    }
    navigator.vibrate?.(60);
    setScanMessage("");
    setScanning(false);
    setQuery(found.code);
  }

  useEffect(() => {
    if (focusSignal > 0) inputRef.current?.focus();
  }, [focusSignal]);

  const activeClients = data.members.filter(m => m.status === "active");
  const searchResults = query.trim()
    ? activeClients.filter(m => matchesMember(m, query)).slice(0, 12)
    : activeClients
        .filter(m => Boolean(currentSubscription(data, m.id)))
        .slice(0, 6);

  const selectedDate = dateFilter === "today" ? todayKey : dateFilter === "custom" ? customDate : "";
  const confirmedCountToday = data.visits.filter(v => v.status === "confirmed" && dayKey(v.occurredAt) === todayKey).length;
  const pendingCountToday = pending.filter(v => dayKey(v.occurredAt) === todayKey).length;

  const historyRows = [
    ...pending
      .filter(v => !selectedDate || dayKey(v.occurredAt) === selectedDate)
      .map(v => ({
        id: v.id,
        memberId: v.memberId,
        occurredAt: v.occurredAt,
        treadmill: true,
        paymentId: null as string | null,
        status: "pending" as const,
        error: v.error,
      })),
    ...data.visits
      .filter(v => !selectedDate || dayKey(v.occurredAt) === selectedDate)
      .map(v => ({
        id: v.id,
        memberId: v.memberId,
        occurredAt: v.occurredAt,
        treadmill: v.treadmill,
        paymentId: v.paymentId,
        status: v.status as "confirmed" | "cancelled",
        error: undefined as string | undefined,
      })),
  ].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));

  return (
    <div className="cc-page">
      <section className="cc-page-head">
        <div>
          <h1>Présences</h1>
          <p>Scannez la carte du client ou cherchez-le, puis appuyez sur « Enregistrer sa présence ».</p>
        </div>
        <div className="cc-head-pills">
          <span className="cc-pill-stat"><strong>{confirmedCountToday + pendingCountToday}</strong> aujourd’hui</span>
          {pending.length > 0 && (
            <button className="cc-pill-stat warn" onClick={() => open({ type: "sync" })}>
              <strong>{pending.length}</strong> en attente
            </button>
          )}
        </div>
      </section>

      {/* Zone de pointage 1 clic */}
      <section className="cc-card cc-checkin-card">
        <div className="cc-search-box large">
          <Search size={20} />
          <input
            ref={inputRef}
            aria-label="Rechercher un client pour enregistrer sa présence"
            placeholder="Nom, téléphone, code YTF ou QR…"
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
          {query && (
            <button type="button" className="cc-clear-btn" aria-label="Effacer" onClick={() => setQuery("")}>
              <X size={16} />
            </button>
          )}
        </div>

        {scanning ? (
          <QrScanner onCode={handleScan} onClose={() => setScanning(false)} />
        ) : (
          <button className="button secondary full-width" type="button" style={{ marginBottom: 12 }} onClick={() => { setScanMessage(""); setScanning(true); }}>
            <ScanLine size={18} />Scanner le QR code
          </button>
        )}
        {scanMessage && (
          <div className="cc-inline-alert">
            <AlertTriangle size={16} />
            <span>{scanMessage}</span>
          </div>
        )}

        {!online && (
          <div className="cc-inline-alert">
            <WifiOff size={16} />
            <span>
              {stale
                ? "Hors ligne : données de plus de 24 h. Reconnectez-vous pour enregistrer de nouvelles présences."
                : "Hors ligne : les présences des abonnés seront mises en attente et synchronisées au retour d’Internet."}
            </span>
          </div>
        )}

        <p className="cc-section-hint">
          {query.trim()
            ? `${searchResults.length} client${searchResults.length > 1 ? "s" : ""} trouvé${searchResults.length > 1 ? "s" : ""}`
            : "Suggestions rapides (abonnés actifs)"}
        </p>

        <div className="cc-checkin-list">
          {searchResults.map(member => {
            const sub = currentSubscription(data, member.id);
            const lastSub = latestSubscription(data, member.id);
            const recent = hasRecentVisit(data.visits, pending, member.id, now);
            const visitCount =
              data.visits.filter(v => v.memberId === member.id && v.status === "confirmed").length +
              pending.filter(v => v.memberId === member.id).length;
            const isSoon = Boolean(sub && daysLeft(sub.endsAt) <= 3);
            const isBusy = busyVisitId === member.id;

            return (
              <article className={`cc-checkin-row ${sub ? "" : "needs-pay"}`} key={member.id}>
                <button className="cc-person-btn" onClick={() => open({ type: "profile", memberId: member.id })}>
                  <Avatar member={member} />
                  <div>
                    <div className="cc-name-line">
                      <strong>{member.name}</strong>
                      {isSoon ? (
                        <Badge tone="orange">J-{daysLeft(sub!.endsAt)}</Badge>
                      ) : sub ? (
                        <Badge tone="green">Tapis inclus</Badge>
                      ) : lastSub ? (
                        <Badge tone="red">Expiré</Badge>
                      ) : (
                        <Badge tone="neutral">À la séance</Badge>
                      )}
                    </div>
                    <small>
                      {member.code} · {visitCount} visite{visitCount > 1 ? "s" : ""}
                      {sub
                        ? ` · fin le ${dateLabel(sub.endsAt)}`
                        : lastSub
                          ? ` · expiré le ${dateLabel(lastSub.endsAt)}`
                          : ""}
                    </small>
                  </div>
                </button>

                <div className="cc-checkin-actions">
                  {sub ? (
                    <button
                      className={`cc-checkin-btn ${recent ? "done" : ""}`}
                      disabled={Boolean(recent) || isBusy || (!online && stale)}
                      onClick={() => void onCheckIn(member)}
                    >
                      {isBusy ? (
                        <><LoaderCircle size={16} className="spin" />Validation…</>
                      ) : recent ? (
                        <><CheckCircle2 size={16} />{recent.kind === "pending" ? `En attente (${timeLabel(recent.occurredAt)})` : `Déjà pointé (${timeLabel(recent.occurredAt)})`}</>
                      ) : (
                        <><Footprints size={16} />{online ? "Enregistrer sa présence" : "Mettre en attente"}</>
                      )}
                    </button>
                  ) : (
                    <>
                      <button
                        className="cc-mini-btn orange"
                        disabled={!online}
                        onClick={() => open({ type: "payment", memberId: member.id, mode: "session" })}
                      >
                        <Wallet size={14} />Séance
                      </button>
                      <button
                        className="cc-mini-btn dark"
                        disabled={!online}
                        onClick={() => open({ type: "payment", memberId: member.id, mode: "subscription" })}
                      >
                        <RefreshCw size={14} />Abonner
                      </button>
                      {lastSub && (
                        <button
                          className="cc-wa-icon"
                          aria-label={`Relancer ${member.name} sur WhatsApp`}
                          onClick={() => open({ type: "reminder", memberId: member.id })}
                        >
                          <MessageCircle size={16} />
                        </button>
                      )}
                    </>
                  )}
                </div>
              </article>
            );
          })}
          {!searchResults.length && (
            <p className="cc-empty-inline">Aucun client actif ne correspond à cette recherche.</p>
          )}
        </div>
      </section>

      {/* Présences en attente de synchronisation */}
      {pending.length > 0 && (
        <section className="cc-card cc-pending-card">
          <div className="cc-card-head">
            <div>
              <h2>Présences en attente de synchronisation</h2>
              <p>Elles seront envoyées au serveur dès le retour de la connexion.</p>
            </div>
            <button className="cc-mini-btn orange" disabled={syncing} onClick={() => void onSync()}>
              <RefreshCw size={14} className={syncing ? "spin" : ""} />Synchroniser
            </button>
          </div>
          <div className="cc-simple-list">
            {pending.map(item => {
              const member = data.members.find(m => m.id === item.memberId);
              return (
                <div className="cc-list-row" key={item.id}>
                  <div>
                    <strong>{member?.name ?? "Client"}</strong>
                    <small className="cc-block-sub">{dateLabel(item.occurredAt)} à {timeLabel(item.occurredAt)}</small>
                    {item.error && <p className="error-text">{item.error}</p>}
                  </div>
                  <button
                    className="icon-button"
                    aria-label="Retirer cette présence en attente"
                    onClick={() => {
                      if (window.confirm("Retirer cette présence locale non validée ?")) void onDiscard(item.id);
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Historique */}
      <section className="cc-card">
        <div className="cc-card-head wrap">
          <h2>Historique ({historyRows.length})</h2>
          <div className="cc-filter-row">
            <button className={`cc-chip ${dateFilter === "today" ? "on" : ""}`} onClick={() => { setDateFilter("today"); setLimit(12); }}>
              Aujourd’hui
            </button>
            <button className={`cc-chip ${dateFilter === "all" ? "on" : ""}`} onClick={() => { setDateFilter("all"); setLimit(12); }}>
              Toutes
            </button>
            <input
              type="date"
              aria-label="Choisir une date"
              className="cc-date-input"
              value={customDate}
              onChange={e => {
                setCustomDate(e.target.value);
                setDateFilter(e.target.value ? "custom" : "all");
                setLimit(12);
              }}
            />
          </div>
        </div>

        {historyRows.length ? (
          <>
            <div className="cc-simple-list">
              {historyRows.slice(0, limit).map(v => {
                const member = data.members.find(m => m.id === v.memberId);
                if (!member) return null;
                return (
                  <button
                    key={v.id}
                    className="cc-list-row clickable"
                    onClick={() => open({ type: "profile", memberId: member.id, tab: "visits" })}
                  >
                    <div className="cc-person-btn">
                      <Avatar member={member} />
                      <div>
                        <strong>{member.name}</strong>
                        <small>
                          {dayKey(v.occurredAt) === todayKey ? "Aujourd’hui" : dateLabel(v.occurredAt)} à {timeLabel(v.occurredAt)} · {v.paymentId ? "Séance payante" : "Abonnement"}
                        </small>
                      </div>
                    </div>
                    <div className="cc-row-right">
                      <Badge tone={v.treadmill ? "blue" : "neutral"}>{v.treadmill ? "Tapis" : "Classique"}</Badge>
                      <Badge tone={v.status === "confirmed" ? "green" : v.status === "pending" ? "orange" : "red"} dot>
                        {v.status === "confirmed" ? "Validée" : v.status === "pending" ? "En attente" : "Annulée"}
                      </Badge>
                    </div>
                  </button>
                );
              })}
            </div>
            {historyRows.length > limit && (
              <button className="cc-more-btn" onClick={() => setLimit(l => l + 15)}>
                <ChevronDown size={16} />Afficher plus ({historyRows.length - limit} restantes)
              </button>
            )}
          </>
        ) : (
          <div className="cc-ok-box neutral">
            <Footprints size={22} />
            <span>Aucune présence sur cette sélection.</span>
          </div>
        )}
      </section>
    </div>
  );
}

/* ============================================================
   ONGLET 3 : CLIENTS (Cartes simples + relance WhatsApp directe)
   ============================================================ */
function CoachClients({
  data, now, online, stale, pending, filter, setFilter, soonIds, soonCount, expiredCount, busyVisitId, open, onCheckIn,
}: {
  data: Snapshot;
  now: number;
  online: boolean;
  stale: boolean;
  pending: PendingVisit[];
  filter: ClientFilter;
  setFilter: (next: ClientFilter) => void;
  soonIds: Set<string>;
  soonCount: number;
  expiredCount: number;
  busyVisitId: string | null;
  open: OpenModal;
  onCheckIn: (member: Member) => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(14);

  const filtered = data.members.filter(member => {
    if (!matchesMember(member, query)) return false;
    if (filter === "all") return true;
    if (filter === "soon") return soonIds.has(member.id);
    if (filter === "expired") return memberStatus(data, member) === "expired" && !soonIds.has(member.id);
    return memberStatus(data, member) === filter;
  });

  const pills: { key: ClientFilter; label: string; count?: number; tone?: string }[] = [
    { key: "all", label: "Tous", count: data.members.length },
    { key: "active", label: "Actifs", count: data.members.filter(m => memberStatus(data, m) === "active").length },
    { key: "soon", label: "Bientôt expirés", count: soonCount, tone: "orange" },
    { key: "expired", label: "Expirés", count: expiredCount, tone: "red" },
    { key: "session", label: "À la séance" },
    { key: "inactive", label: "Désactivés" },
  ];

  return (
    <div className="cc-page">
      <section className="cc-page-head">
        <div>
          <h1>Clients</h1>
          <p>{data.members.length} inscrit{data.members.length > 1 ? "s" : ""} · touchez un client pour ouvrir sa fiche.</p>
        </div>
        <div className="cc-head-actions">
          <button
            className="button secondary"
            onClick={() =>
              downloadCsv("yirou-clients.csv", [
                ["Identifiant", "Nom", "Téléphone", "Statut", "Inscription"],
                ...filtered.map(m => [m.code, m.name, m.phone, memberStatus(data, m), dateLabel(m.joinedAt)]),
              ])
            }
          >
            <Download size={15} />CSV
          </button>
          <button className="button primary" onClick={() => open({ type: "member" })}>
            <Plus size={16} />Ajouter un client
          </button>
        </div>
      </section>

      <div className="cc-search-box">
        <Search size={19} />
        <input
          aria-label="Rechercher un client"
          placeholder="Nom, numéro WhatsApp ou identifiant YTF…"
          value={query}
          onChange={e => { setQuery(e.target.value); setLimit(14); }}
        />
        {query && (
          <button type="button" className="cc-clear-btn" aria-label="Effacer" onClick={() => setQuery("")}>
            <X size={16} />
          </button>
        )}
      </div>

      <div className="cc-pills-scroll" role="tablist" aria-label="Filtrer les clients">
        {pills.map(p => (
          <button
            key={p.key}
            role="tab"
            aria-selected={filter === p.key}
            className={`cc-chip ${filter === p.key ? "on" : ""} ${p.tone ?? ""}`}
            onClick={() => { setFilter(p.key); setLimit(14); }}
          >
            {p.label}
            {typeof p.count === "number" && <span>{p.count}</span>}
          </button>
        ))}
      </div>

      {filtered.length ? (
        <>
          <div className="cc-clients-grid">
            {filtered.slice(0, limit).map(member => {
              const sub = currentSubscription(data, member.id);
              const lastSub = latestSubscription(data, member.id);
              const status = memberStatus(data, member);
              const isSoon = soonIds.has(member.id);
              const left = sub ? daysLeft(sub.endsAt) : 0;
              const visitsCount =
                data.visits.filter(v => v.memberId === member.id && v.status === "confirmed").length +
                pending.filter(v => v.memberId === member.id).length;
              const recent = hasRecentVisit(data.visits, pending, member.id, now);

              return (
                <article className="cc-client-card" key={member.id}>
                  <button className="cc-client-top" onClick={() => open({ type: "profile", memberId: member.id })}>
                    <Avatar member={member} />
                    <div className="cc-client-meta">
                      <strong>{member.name}</strong>
                      <small>{member.code} · {member.phone}</small>
                    </div>
                    {isSoon ? (
                      <Badge tone={sub ? "orange" : "red"} dot>{!sub || left === 0 ? "Aujourd’hui" : `J-${left}`}</Badge>
                    ) : (
                      <StatusBadge data={data} member={member} />
                    )}
                  </button>

                  <div className="cc-client-info">
                    <span>
                      {sub
                        ? `${sub.planName} · expire le ${dateLabel(sub.endsAt)}`
                        : lastSub
                          ? `Expiré le ${dateLabel(lastSub.endsAt)}`
                          : "Paiement à la séance"}
                    </span>
                    <span>{visitsCount} visite{visitsCount > 1 ? "s" : ""}</span>
                  </div>

                  <div className="cc-client-foot">
                    <button className="cc-soft-btn" onClick={() => open({ type: "profile", memberId: member.id })}>
                      Ouvrir la fiche
                    </button>
                    {member.status === "active" && sub && (
                      <button
                        className={`cc-mini-btn ${recent ? "done" : "orange"}`}
                        disabled={Boolean(recent) || busyVisitId === member.id || (!online && stale)}
                        onClick={() => void onCheckIn(member)}
                      >
                        {busyVisitId === member.id ? <LoaderCircle size={13} className="spin" /> : recent ? <Check size={13} /> : <Footprints size={13} />}
                        {recent ? timeLabel(recent.occurredAt) : "Présence"}
                      </button>
                    )}
                    {member.status === "active" && !sub && (
                      <button
                        className="cc-mini-btn dark"
                        disabled={!online}
                        onClick={() => open({ type: "payment", memberId: member.id, mode: "subscription" })}
                      >
                        <RefreshCw size={13} />Renouveler
                      </button>
                    )}
                    {(isSoon || status === "expired") && (
                      <button
                        className="cc-wa-btn"
                        aria-label={`Relancer ${member.name} sur WhatsApp`}
                        onClick={() => open({ type: "reminder", memberId: member.id })}
                      >
                        <MessageCircle size={14} />WhatsApp
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
          {filtered.length > limit && (
            <button className="cc-more-btn" onClick={() => setLimit(l => l + 16)}>
              <ChevronDown size={16} />Afficher plus de clients ({filtered.length - limit} restants)
            </button>
          )}
        </>
      ) : (
        <section className="cc-card">
          <div className="cc-ok-box neutral">
            <Users size={24} />
            <span>Aucun client dans cette sélection.</span>
          </div>
        </section>
      )}
    </div>
  );
}

/* ============================================================
   ONGLET 4 : FINANCES (Recettes, graphique, paiements, dépenses)
   ============================================================ */
function CoachFinances({ data, now, online, open }: { data: Snapshot; now: number; online: boolean; open: OpenModal }) {
  const [view, setView] = useState<"payments" | "expenses">("payments");
  const [period, setPeriod] = useState<"today" | "week" | "month" | "all">("month");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(12);

  const nowDate = new Date(now);
  const today = dayStart(nowDate);
  const week = new Date(today.getTime() - 6 * 86400000);
  const month = new Date(dayKey(nowDate).slice(0, 7) + "-01T00:00:00+01:00");
  const from = period === "today" ? today : period === "week" ? week : period === "month" ? month : null;

  const rows = data.payments.filter(p => {
    if (from && new Date(p.createdAt) < from) return false;
    if (!query.trim()) return true;
    const memberName = data.members.find(m => m.id === p.memberId)?.name ?? "";
    return `${p.reference} ${memberName} ${p.planName}`.toLowerCase().includes(query.toLowerCase());
  });
  const totalExpenses = data.expenses.reduce((sum, e) => sum + e.amount, 0);

  function exportPdf() {
    const periodLabel = { today: "Aujourd’hui", week: "7 derniers jours", month: "Ce mois-ci", all: "Toute la période" }[period];
    const gym = data.workspace.name;
    const infoLines = [[data.workspace.phone ? `Tél. : ${data.workspace.phone}` : "", data.workspace.address ?? ""].filter(Boolean).join(" · ")];
    const slug = gym.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "salle";
    const footer = `${gym} · données synchronisées le ${dateLabel(data.syncedAt)} à ${timeLabel(data.syncedAt)}`;
    if (view === "expenses") {
      downloadPdf(`${slug}-depenses-${dayKey(new Date(now))}.pdf`, {
        gym, title: "Rapport des dépenses", subtitle: "Toutes les dépenses enregistrées", infoLines, footer,
        summary: [{ label: "Total des dépenses", value: `${money(totalExpenses)} FCFA` }, { label: "Nombre de dépenses", value: String(data.expenses.length) }],
        columns: [{ label: "Date", weight: 1.4 }, { label: "Libellé", weight: 4 }, { label: "Montant", weight: 1.4, align: "right" }],
        rows: data.expenses.map(e => [fullDateLabel(e.createdAt), e.label, `${money(e.amount)} F`]),
        emptyMessage: "Aucune dépense enregistrée.",
      });
      return;
    }
    const confirmed = rows.filter(p => p.status === "confirmed");
    const total = confirmed.reduce((sum, p) => sum + p.amount, 0);
    const cash = confirmed.filter(p => p.method === "cash").reduce((sum, p) => sum + p.amount, 0);
    downloadPdf(`${slug}-encaissements-${dayKey(new Date(now))}.pdf`, {
      gym, title: "Rapport des encaissements", infoLines, footer,
      subtitle: `Période : ${periodLabel}${query.trim() ? ` · Recherche : ${query.trim()}` : ""} · ${rows.length} opération${rows.length > 1 ? "s" : ""}`,
      summary: [
        { label: "Recettes confirmées", value: `${money(total)} FCFA` },
        { label: "Dont espèces", value: `${money(cash)} FCFA` },
        { label: "Dont Mobile Money", value: `${money(total - cash)} FCFA` },
        { label: "Paiements annulés", value: String(rows.length - confirmed.length) },
      ],
      columns: [
        { label: "Date", weight: 1.5 }, { label: "Référence", weight: 1.7 }, { label: "Client", weight: 2.3 },
        { label: "Formule", weight: 2 }, { label: "Moyen", weight: 1.2 }, { label: "Montant", weight: 1.1, align: "right" }, { label: "Statut", weight: 1 },
      ],
      rows: rows.map(p => [
        `${dateLabel(p.createdAt, { year: "numeric" })} ${timeLabel(p.createdAt)}`, p.reference,
        data.members.find(m => m.id === p.memberId)?.name ?? "Client", p.planName,
        p.method === "cash" ? "Espèces" : "Mobile Money", `${money(p.amount)} F`, p.status === "confirmed" ? "Confirmé" : "Annulé",
      ]),
      emptyMessage: "Aucun encaissement sur cette période.",
    });
  }

  return (
    <div className="cc-page">
      <section className="cc-page-head">
        <div>
          <h1>Finances</h1>
          <p>Recettes confirmées uniquement (distinctes du bénéfice).</p>
        </div>
        <div className="cc-head-actions">
          <button
            className="button secondary"
            onClick={() =>
              downloadCsv("yirou-encaissements.csv", [
                ["Référence", "Client", "Formule", "Montant XOF", "Moyen", "Statut", "Date", "Motif annulation"],
                ...rows.map(p => [
                  p.reference,
                  data.members.find(m => m.id === p.memberId)?.name ?? "",
                  p.planName,
                  p.amount,
                  p.method === "cash" ? "Espèces" : "Mobile Money",
                  p.status,
                  p.createdAt,
                  p.cancellationReason ?? "",
                ]),
              ])
            }
          >
            <Download size={15} />CSV
          </button>
          <button className="button secondary" onClick={exportPdf}>
            <FileText size={15} />PDF
          </button>
          <button
            className="button primary"
            disabled={!online}
            onClick={() => open({ type: view === "expenses" ? "expense" : "payment" })}
          >
            <Plus size={16} />{view === "expenses" ? "Dépense" : "Paiement"}
          </button>
        </div>
      </section>

      <section className="cc-kpi-three">
        <div className="cc-kpi static">
          <span className="cc-kpi-label">Aujourd’hui</span>
          <strong>{money(revenue(data.payments, today))} <small>FCFA</small></strong>
        </div>
        <div className="cc-kpi static">
          <span className="cc-kpi-label">7 derniers jours</span>
          <strong>{money(revenue(data.payments, week))} <small>FCFA</small></strong>
        </div>
        <div className="cc-kpi static cc-kpi-dark">
          <span className="cc-kpi-label">Ce mois-ci</span>
          <strong>{money(revenue(data.payments, month))} <small>FCFA</small></strong>
        </div>
      </section>

      <RevenueChart data={data} />

      <div className="cc-seg" role="tablist">
        <button role="tab" aria-selected={view === "payments"} className={view === "payments" ? "on" : ""} onClick={() => setView("payments")}>
          <Wallet size={16} />Encaissements ({data.payments.length})
        </button>
        <button role="tab" aria-selected={view === "expenses"} className={view === "expenses" ? "on" : ""} onClick={() => setView("expenses")}>
          <CreditCard size={16} />Dépenses ({data.expenses.length})
        </button>
      </div>

      {view === "payments" ? (
        <section className="cc-card">
          <div className="cc-toolbar-stack">
            <div className="cc-search-box">
              <Search size={18} />
              <input
                aria-label="Rechercher un paiement"
                placeholder="Client, formule ou référence…"
                value={query}
                onChange={e => { setQuery(e.target.value); setLimit(12); }}
              />
              {query && (
                <button type="button" className="cc-clear-btn" aria-label="Effacer" onClick={() => setQuery("")}>
                  <X size={15} />
                </button>
              )}
            </div>
            <div className="cc-filter-row">
              {([["today", "Aujourd’hui"], ["week", "7 jours"], ["month", "Ce mois"], ["all", "Tout"]] as const).map(([key, label]) => (
                <button
                  key={key}
                  className={`cc-chip ${period === key ? "on" : ""}`}
                  onClick={() => { setPeriod(key); setLimit(12); }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {rows.length ? (
            <>
              <div className="cc-simple-list">
                {rows.slice(0, limit).map(p => {
                  const member = data.members.find(m => m.id === p.memberId);
                  return (
                    <div className="cc-list-row" key={p.id}>
                      <button
                        className="cc-person-btn"
                        onClick={() => member && open({ type: "profile", memberId: member.id, tab: "payments" })}
                      >
                        {member && <Avatar member={member} />}
                        <div>
                          <strong>{member?.name ?? "Client"} · {p.planName}</strong>
                          <small>
                            {dateLabel(p.createdAt)} à {timeLabel(p.createdAt)} · {p.method === "cash" ? "Espèces" : "Mobile Money"} · {p.reference}
                          </small>
                        </div>
                      </button>
                      <div className="cc-row-right">
                        <div className="cc-amount-stack">
                          <b>{money(p.amount)} F</b>
                          <Badge tone={p.status === "confirmed" ? "green" : "red"}>
                            {p.status === "confirmed" ? "Confirmé" : "Annulé"}
                          </Badge>
                        </div>
                        <button className="icon-button" aria-label="Voir le reçu" onClick={() => open({ type: "receipt", id: p.id })}>
                          <ReceiptText size={17} />
                        </button>
                        {p.status === "confirmed" && online && (
                          <button className="icon-button danger-hover" aria-label="Annuler ce paiement" onClick={() => open({ type: "cancel", id: p.id })}>
                            <Ban size={15} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {rows.length > limit && (
                <button className="cc-more-btn" onClick={() => setLimit(l => l + 15)}>
                  <ChevronDown size={16} />Afficher plus ({rows.length - limit} restants)
                </button>
              )}
            </>
          ) : (
            <div className="cc-ok-box neutral">
              <Wallet size={22} />
              <span>Aucun encaissement sur cette période.</span>
            </div>
          )}
        </section>
      ) : (
        <section className="cc-card">
          <div className="cc-expense-head">
            <div>
              <span>Total des dépenses enregistrées</span>
              <strong>{money(totalExpenses)} FCFA</strong>
            </div>
            <button className="button primary" disabled={!online} onClick={() => open({ type: "expense" })}>
              <Plus size={15} />Ajouter
            </button>
          </div>
          {data.expenses.length ? (
            <div className="cc-simple-list">
              {data.expenses.map(e => (
                <div className="cc-list-row" key={e.id}>
                  <div>
                    <strong>{e.label}</strong>
                    <small className="cc-block-sub">{fullDateLabel(e.createdAt)}</small>
                  </div>
                  <b className="cc-expense-val">{money(e.amount)} FCFA</b>
                </div>
              ))}
            </div>
          ) : (
            <div className="cc-ok-box neutral">
              <Wallet size={22} />
              <span>Aucune dépense enregistrée (loyer, électricité, entretien…).</span>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

/* ============================================================
   ONGLET 5 : PLUS (Relances WhatsApp, Matériel, Messages, Tarifs)
   ============================================================ */
function CoachMore({
  data, online, pending, section, setSection, soonList, expiredList, totalReminders,
  open, onAction, onSignOut, onSwitchRole, notify,
}: {
  data: Snapshot;
  online: boolean;
  pending: PendingVisit[];
  section: MoreSection;
  setSection: (next: MoreSection) => void;
  soonList: ReturnType<typeof renewalAlerts>;
  expiredList: ReturnType<typeof expiredMembers>;
  totalReminders: number;
  open: OpenModal;
  onAction: (name: string, body: unknown) => Promise<ActionResult>;
  onSignOut: () => Promise<void>;
  onSwitchRole?: () => void;
  notify: (message: string, kind?: "success" | "error") => void;
}) {
  const [remTab, setRemTab] = useState<"soon" | "expired">("soon");
  const [remLimit, setRemLimit] = useState(15);
  const [busyEquipId, setBusyEquipId] = useState<string | null>(null);

  if (section === "reminders") {
    const activeItems = remTab === "soon" ? soonList : expiredList;
    return (
      <div className="cc-page">
        <button className="cc-back" onClick={() => setSection("menu")}>
          <ChevronLeft size={18} />Retour au menu
        </button>
        <section className="cc-page-head">
          <div>
            <h1>Relances WhatsApp</h1>
            <p>Message personnalisé prêt à relire, modifier puis envoyer sur WhatsApp.</p>
          </div>
        </section>

        <div className="cc-seg" role="tablist">
          <button role="tab" aria-selected={remTab === "soon"} className={remTab === "soon" ? "on" : ""} onClick={() => { setRemTab("soon"); setRemLimit(15); }}>
            <Clock size={16} />Bientôt expirés ({soonList.length})
          </button>
          <button role="tab" aria-selected={remTab === "expired"} className={remTab === "expired" ? "on" : ""} onClick={() => { setRemTab("expired"); setRemLimit(15); }}>
            <AlertTriangle size={16} />Déjà expirés ({expiredList.length})
          </button>
        </div>

        <section className="cc-card">
          {remTab === "soon" ? (
            soonList.length ? (
              <div className="cc-simple-list">
                {soonList.slice(0, remLimit).map(({ member, subscription, expiredToday, days }) => (
                  <div className="cc-list-row" key={member.id}>
                    <button className="cc-person-btn" onClick={() => open({ type: "profile", memberId: member.id })}>
                      <Avatar member={member} />
                      <div>
                        <strong>{member.name}</strong>
                        <small>{member.phone} · {subscription.planName} · fin le {fullDateLabel(subscription.endsAt)}</small>
                      </div>
                    </button>
                    <div className="cc-row-right">
                      <Badge tone={expiredToday ? "red" : "orange"}>
                        {expiredToday ? "Aujourd’hui" : days === 1 ? "Demain" : `Dans ${days} j`}
                      </Badge>
                      <button className="cc-wa-btn" onClick={() => open({ type: "reminder", memberId: member.id })}>
                        <MessageCircle size={15} />Relancer sur WhatsApp
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="cc-ok-box">
                <CheckCircle2 size={22} />
                <span>Aucun abonnement n’arrive à expiration dans les 3 prochains jours.</span>
              </div>
            )
          ) : expiredList.length ? (
            <div className="cc-simple-list">
              {expiredList.slice(0, remLimit).map(({ member, subscription, expiredDays }) => (
                <div className="cc-list-row" key={member.id}>
                  <button className="cc-person-btn" onClick={() => open({ type: "profile", memberId: member.id })}>
                    <Avatar member={member} />
                    <div>
                      <strong>{member.name}</strong>
                      <small>{member.phone} · {subscription.planName} · expiré le {fullDateLabel(subscription.endsAt)}</small>
                    </div>
                  </button>
                  <div className="cc-row-right">
                    <Badge tone="red">Depuis {expiredDays} j</Badge>
                    <button className="cc-wa-btn" onClick={() => open({ type: "reminder", memberId: member.id })}>
                      <MessageCircle size={15} />Relancer sur WhatsApp
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="cc-ok-box">
              <CheckCircle2 size={22} />
              <span>Aucun abonnement expiré à relancer.</span>
            </div>
          )}

          {activeItems.length > remLimit && (
            <button className="cc-more-btn" onClick={() => setRemLimit(l => l + 15)}>
              <ChevronDown size={16} />Afficher plus ({activeItems.length - remLimit} restants)
            </button>
          )}
        </section>

        <div className="info-note">
          <ShieldCheck size={18} />
          <p>Aucun message n’est envoyé sans votre validation. WhatsApp s’ouvre avec votre texte pré-rempli et le numéro international du client.</p>
        </div>
      </div>
    );
  }

  if (section === "equipment") {
    const labels: Record<string, string> = { available: "Disponible", maintenance: "En maintenance", unavailable: "Hors service" };
    const setStatus = async (eq: Snapshot["equipment"][number], status: "available" | "maintenance" | "unavailable") => {
      if (!online || eq.status === status) return;
      setBusyEquipId(eq.id);
      try {
        await onAction("equipment", { id: eq.id, name: eq.name, category: eq.category, status, note: eq.note });
      } catch (e) {
        notify(e instanceof Error ? e.message : "Mise à jour impossible.", "error");
      } finally {
        setBusyEquipId(null);
      }
    };

    return (
      <div className="cc-page">
        <button className="cc-back" onClick={() => setSection("menu")}>
          <ChevronLeft size={18} />Retour au menu
        </button>
        <section className="cc-page-head">
          <div>
            <h1>Matériel de la salle</h1>
            <p>{data.equipment.filter(e => e.status === "available").length} disponible(s) sur {data.equipment.length}</p>
          </div>
          <button className="button primary" disabled={!online} onClick={() => open({ type: "equipment" })}>
            <Plus size={16} />Ajouter
          </button>
        </section>

        <div className="cc-clients-grid">
          {data.equipment.map(item => (
            <article className="cc-card cc-equip-card" key={item.id}>
              <div className="cc-equip-top">
                <div>
                  <span className="cc-eyebrow">{item.category}</span>
                  <h3>{item.name}</h3>
                </div>
                <Badge tone={item.status === "available" ? "green" : item.status === "maintenance" ? "orange" : "red"} dot>
                  {labels[item.status]}
                </Badge>
              </div>
              {item.note && <p className="cc-equip-note">{item.note}</p>}
              <div className="cc-equip-btns">
                {(["available", "maintenance", "unavailable"] as const).map(st => (
                  <button
                    key={st}
                    className={`cc-chip ${item.status === st ? "on" : ""}`}
                    disabled={!online || busyEquipId === item.id}
                    onClick={() => void setStatus(item, st)}
                  >
                    {st === "available" ? "OK" : st === "maintenance" ? "Entretien" : "HS"}
                  </button>
                ))}
                <button className="icon-button" aria-label={`Modifier ${item.name}`} onClick={() => open({ type: "equipment", id: item.id })}>
                  <Pencil size={15} />
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    );
  }

  if (section === "messages") {
    return (
      <div className="cc-page">
        <button className="cc-back" onClick={() => setSection("menu")}>
          <ChevronLeft size={18} />Retour au menu
        </button>
        <section className="cc-page-head">
          <div>
            <h1>Messages aux clients</h1>
            <p>Affichés sur l’accueil de l’espace client après synchronisation.</p>
          </div>
          <button className="button primary" disabled={!online} onClick={() => open({ type: "message" })}>
            <Send size={15} />Nouveau message
          </button>
        </section>

        <section className="cc-card">
          {data.messages.length ? (
            <div className="cc-simple-list">
              {data.messages.map(m => (
                <article className="cc-msg-item" key={m.id}>
                  <div className="cc-msg-head">
                    <strong>{m.memberId ? data.members.find(x => x.id === m.memberId)?.name ?? "Client" : "Toute la salle"}</strong>
                    <time>{fullDateLabel(m.createdAt)}</time>
                  </div>
                  <p>{m.text}</p>
                </article>
              ))}
            </div>
          ) : (
            <div className="cc-ok-box neutral">
              <MessageCircle size={22} />
              <span>Aucun message publié pour le moment.</span>
            </div>
          )}
        </section>
      </div>
    );
  }

  if (section === "settings") {
    return (
      <div className="cc-page">
        <button className="cc-back" onClick={() => setSection("menu")}>
          <ChevronLeft size={18} />Retour au menu
        </button>
        <section className="cc-page-head">
          <div>
            <h1>Tarifs & réglages</h1>
            <p>Modifiez vos prix sans toucher au code. Les anciens paiements restent inchangés.</p>
          </div>
        </section>

        <section className="cc-card">
          <div className="cc-card-head">
            <h2>Grille tarifaire officielle</h2>
          </div>
          <div className="cc-simple-list">
            {data.plans.map(plan => (
              <div className="cc-list-row" key={plan.id}>
                <div>
                  <strong>{plan.name}</strong>
                  <small className="cc-block-sub">
                    {plan.unit === "session"
                      ? plan.treadmill
                        ? "Tapis roulant inclus"
                        : "Sans tapis roulant"
                      : `${plan.unit === "month" ? "1 mois calendaire" : `${plan.duration} jours`} · coaching + tous équipements + tapis`}
                  </small>
                </div>
                <div className="cc-row-right">
                  <b className="cc-plan-val">{money(plan.price)} FCFA</b>
                  <button
                    className="icon-button"
                    aria-label={`Modifier le tarif ${plan.name}`}
                    disabled={!online}
                    onClick={() => open({ type: "price", id: plan.id })}
                  >
                    <Pencil size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="cc-card">
          <div className="cc-card-head">
            <h2>Moyens de paiement & infos salle</h2>
          </div>
          <div className="cc-info-rows">
            <div><span>Salle</span><strong>{data.workspace.name}</strong></div>
            <div><span>Fuseau horaire</span><strong>Bénin (UTC+1)</strong></div>
            <div><span>Devise</span><strong>FCFA (XOF)</strong></div>
            <div><span>Paiements acceptés</span><strong>{data.workspace.paymentMethods.map(m => (m === "cash" ? "Espèces" : "Mobile Money")).join(" · ")}</strong></div>
          </div>
          <button className="button secondary full-width spaced-top" disabled={!online} onClick={() => open({ type: "payment-methods" })}>
            <Settings2 size={15} />Configurer les moyens de paiement
          </button>
        </section>
      </div>
    );
  }

  return (
    <div className="cc-page">
      <section className="cc-page-head">
        <div>
          <h1>Plus d’options</h1>
          <p>{data.user.name} · Coach administrateur</p>
        </div>
      </section>

      <section className="cc-card cc-menu-card">
        <button className="cc-menu-item" onClick={() => open({ type: "my-profile" })}>
          <Avatar member={{ name: data.user.name, photo: data.user.photo }} />
          <div>
            <strong>Mon profil</strong>
            <small>Nom, photo, identifiant et mot de passe</small>
          </div>
          <ChevronRight size={18} />
        </button>

        <button className="cc-menu-item" onClick={() => open({ type: "gym-settings" })}>
          <span className="cc-menu-icon neutral cc-menu-logo">
            {data.workspace.logo ? <NextImage unoptimized width={80} height={80} src={data.workspace.logo} alt="" /> : <Store size={20} />}
          </span>
          <div>
            <strong>Ma salle</strong>
            <small>{data.workspace.name}{data.workspace.phone ? ` · ${data.workspace.phone}` : ""}</small>
          </div>
          <ChevronRight size={18} />
        </button>
      </section>

      <section className="cc-card cc-menu-card">
        <button className="cc-menu-item" onClick={() => setSection("reminders")}>
          <span className="cc-menu-icon green"><MessageCircle size={20} /></span>
          <div>
            <strong>Relances WhatsApp</strong>
            <small>{soonList.length} bientôt expiré(s) · {expiredList.length} expiré(s)</small>
          </div>
          {totalReminders > 0 && <span className="cc-pill-count orange">{totalReminders}</span>}
          <ChevronRight size={18} />
        </button>

        <button className="cc-menu-item" onClick={() => setSection("equipment")}>
          <span className="cc-menu-icon blue"><Dumbbell size={20} /></span>
          <div>
            <strong>Matériel de la salle</strong>
            <small>{data.equipment.filter(e => e.status === "available").length} / {data.equipment.length} disponibles</small>
          </div>
          <ChevronRight size={18} />
        </button>

        <button className="cc-menu-item" onClick={() => setSection("messages")}>
          <span className="cc-menu-icon purple"><Send size={19} /></span>
          <div>
            <strong>Messages aux clients</strong>
            <small>Publier un mot dans l’espace client</small>
          </div>
          <ChevronRight size={18} />
        </button>

        <button className="cc-menu-item" onClick={() => setSection("settings")}>
          <span className="cc-menu-icon orange"><Settings2 size={20} /></span>
          <div>
            <strong>Tarifs & moyens de paiement</strong>
            <small>Séances 500 / 1 000 F · Abonnements</small>
          </div>
          <ChevronRight size={18} />
        </button>
      </section>

      <section className="cc-card cc-menu-card">
        <button className="cc-menu-item" onClick={() => open({ type: "sync" })}>
          <span className="cc-menu-icon neutral"><RefreshCw size={19} /></span>
          <div>
            <strong>Synchronisation hors ligne</strong>
            <small>Dernière synchro : {dateLabel(data.syncedAt)} à {timeLabel(data.syncedAt)}</small>
          </div>
          {pending.length > 0 && <span className="cc-pill-count orange">{pending.length}</span>}
          <ChevronRight size={18} />
        </button>

        <button className="cc-menu-item" onClick={() => open({ type: "install" })}>
          <span className="cc-menu-icon orange"><Smartphone size={19} /></span>
          <div>
            <strong>Installer l’application (PWA)</strong>
            <small>Android, iPhone, tablette ou PC</small>
          </div>
          <ChevronRight size={18} />
        </button>

        <button className="cc-menu-item" onClick={() => open({ type: "help" })}>
          <span className="cc-menu-icon neutral"><Info size={19} /></span>
          <div>
            <strong>Aide & confidentialité</strong>
            <small>Hors ligne, WhatsApp et activation</small>
          </div>
          <ChevronRight size={18} />
        </button>

        {data.workspace.demo && onSwitchRole && (
          <button className="cc-menu-item" onClick={onSwitchRole}>
            <span className="cc-menu-icon blue"><Eye size={19} /></span>
            <div>
              <strong>Tester l’espace client (démo)</strong>
              <small>Voir ce que voient vos membres</small>
            </div>
            <ChevronRight size={18} />
          </button>
        )}

        <button className="cc-menu-item danger" onClick={() => void onSignOut()}>
          <span className="cc-menu-icon red"><LogOut size={19} /></span>
          <div>
            <strong>Me déconnecter</strong>
            <small>Efface les données locales de cet appareil</small>
          </div>
          <ChevronRight size={18} />
        </button>
      </section>
    </div>
  );
}
