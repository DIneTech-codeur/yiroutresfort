"use client";
import NextImage from "next/image";
import { useEffect, useState } from "react";
import QRCode from "react-qr-code";
import {
  Home, CreditCard, ClipboardList, User, CalendarDays, CheckCircle2, AlertTriangle,
  Footprints, Wallet, Receipt, ChevronRight, Download, WifiOff, RefreshCw, MessageCircle,
  Target, Dumbbell, TrendingUp, LogOut, Clock, ChevronDown, CloudOff, Sparkles, Info, Phone,
} from "lucide-react";
import {
  money, dateLabel, timeLabel, dayKey, currentSubscription, isActive, daysLeft, type Snapshot, type Member,
} from "@/lib/domain";
import { Avatar, type OpenModal } from "./ui";
import { useNow } from "@/lib/use-now";

type Tab = "home" | "subscription" | "history" | "profile";
type Props = {
  data: Snapshot;
  open: OpenModal;
  online: boolean;
  syncing: boolean;
  onSync: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSwitchRole?: () => void;
};

/* ---------- Petits blocs réutilisables ---------- */
function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`mc-card ${className}`}>{children}</section>;
}
function CardTitle({ children, sub }: { children: React.ReactNode; sub?: string }) {
  return <div className="mc-card-title"><h2>{children}</h2>{sub && <p>{sub}</p>}</div>;
}
function Empty({ icon: Icon, title, text }: { icon: typeof Wallet; title: string; text: string }) {
  return <div className="mc-empty"><span className="mc-empty-icon"><Icon size={26}/></span><strong>{title}</strong><p>{text}</p></div>;
}
function More({ shown, total, onMore, label }: { shown: number; total: number; onMore: () => void; label: string }) {
  if (total <= shown) return null;
  return <button className="mc-more" onClick={onMore}><ChevronDown size={17}/>{label} ({total - shown} de plus)</button>;
}
function fullDate(d: Date | string) { return dateLabel(d, { day: "numeric", month: "long", year: "numeric" }); }
function isToday(d: Date | string) { return dayKey(d) === dayKey(new Date()); }

/* ---------- Bandeau hors ligne / données anciennes ---------- */
function ConnectionBar({ data, online, syncing, onSync }: { data: Snapshot; online: boolean; syncing: boolean; onSync: () => void }) {
  const now = useNow();
  const ageMs = now - new Date(data.syncedAt).getTime();
  const old = ageMs > 24 * 3600000;
  if (online && !old) {
    return <div className="mc-conn mc-conn-ok"><CheckCircle2 size={16}/><span>À jour · {timeLabel(data.syncedAt)}</span><button onClick={onSync} aria-label="Actualiser mes informations" className="mc-conn-btn"><RefreshCw size={15} className={syncing ? "spin" : ""}/></button></div>;
  }
  const message = `${online ? "Informations" : "Hors ligne · informations"} du ${fullDate(data.syncedAt)} à ${timeLabel(data.syncedAt)}${old ? " - elles ont peut-être changé depuis." : "."}`;
  return <div className={`mc-conn ${old ? "mc-conn-old" : "mc-conn-off"}`} role="status">
    {online ? <Clock size={16}/> : <WifiOff size={16}/>}
    <span>{message}</span>
    <button onClick={onSync} className="mc-conn-btn" aria-label="Réessayer la connexion"><RefreshCw size={15} className={syncing ? "spin" : ""}/>{online ? "Actualiser" : "Réessayer"}</button>
  </div>;
}

/* ---------- Accueil ---------- */
function HomeTab({ data, member, sub, visits, payments, go, open }: { data: Snapshot; member: Member; sub: ReturnType<typeof currentSubscription>; visits: Snapshot["visits"]; payments: Snapshot["payments"]; go: (t: Tab) => void; open: OpenModal }) {
  const firstName = member.name.split(" ")[0];
  const lastVisit = visits[0];
  const latestMessage = data.messages[0];
  const left = sub ? daysLeft(sub.endsAt) : 0;
  const state: "ok" | "soon" | "none" = !sub ? "none" : left <= 3 ? "soon" : "ok";
  const totalPaid = payments.filter(p => p.status === "confirmed").reduce((s, p) => s + p.amount, 0);
  return <>
    <section className="mc-hello">
      <div className="mc-hello-text">
        <span className="mc-eyebrow">YIROU TRÈS FORT</span>
        <h1>Bonjour, {firstName} 👋</h1>
        <p>Content de vous retrouver à la salle.</p>
      </div>
      <Avatar member={member} size="large"/>
    </section>

    {/* LA carte la plus importante : l'abonnement */}
    {state === "ok" && (
      <Card className="mc-status mc-status-ok">
        <div className="mc-status-top"><span className="mc-pill mc-pill-ok"><CheckCircle2 size={15}/>Abonnement actif</span><span className="mc-days">{left} jour{left > 1 ? "s" : ""} restant{left > 1 ? "s" : ""}</span></div>
        <h2>{sub!.planName}</h2>
        <div className="mc-expiry">
          <CalendarDays size={22}/>
          <div><small>Valable jusqu’au</small><strong>{fullDate(sub!.endsAt)}</strong></div>
        </div>
        <div className="mc-bar"><i style={{ width: `${Math.min(100, Math.max(6, Math.round((left / Math.max(1, Math.ceil((new Date(sub!.endsAt).getTime() - new Date(sub!.startsAt).getTime()) / 86400000))) * 100)))}%` }}/></div>
        <button className="mc-link" onClick={() => go("subscription")}>Voir mon abonnement<ChevronRight size={17}/></button>
      </Card>
    )}
    {state === "soon" && (
      <Card className="mc-status mc-status-soon">
        <div className="mc-status-top"><span className="mc-pill mc-pill-soon"><AlertTriangle size={15}/>Bientôt terminé</span><span className="mc-days">{left === 0 ? "Dernier jour" : `${left} jour${left > 1 ? "s" : ""} restant${left > 1 ? "s" : ""}`}</span></div>
        <h2>{sub!.planName}</h2>
        <div className="mc-expiry">
          <CalendarDays size={22}/>
          <div><small>Se termine le</small><strong>{fullDate(sub!.endsAt)}</strong></div>
        </div>
        <p className="mc-status-help">Parlez-en à votre coach pour continuer votre progression.</p>
        <button className="mc-link" onClick={() => go("subscription")}>Voir mon abonnement<ChevronRight size={17}/></button>
      </Card>
    )}
    {state === "none" && (
      <Card className="mc-status mc-status-none">
        <span className="mc-pill mc-pill-none"><AlertTriangle size={15}/>Pas d’abonnement actif</span>
        <h2>Votre abonnement est terminé</h2>
        <p className="mc-status-help">Adressez-vous à votre coach pour le renouveler. On garde le rythme !</p>
        <button className="mc-link" onClick={() => go("subscription")}>Voir les formules<ChevronRight size={17}/></button>
      </Card>
    )}

    {/* 3 chiffres simples */}
    <div className="mc-stats">
      <button className="mc-stat" onClick={() => go("history")}>
        <span className="mc-stat-icon mc-icon-purple"><Footprints size={21}/></span>
        <strong>{visits.length}</strong>
        <span>séance{visits.length > 1 ? "s" : ""} faite{visits.length > 1 ? "s" : ""}</span>
      </button>
      <button className="mc-stat" onClick={() => go("history")}>
        <span className="mc-stat-icon mc-icon-blue"><CalendarDays size={21}/></span>
        <strong>{lastVisit ? (isToday(lastVisit.occurredAt) ? "Aujourd’hui" : dateLabel(lastVisit.occurredAt)) : "-"}</strong>
        <span>dernière visite</span>
      </button>
      <button className="mc-stat" onClick={() => go("history")}>
        <span className="mc-stat-icon mc-icon-green"><Wallet size={21}/></span>
        <strong>{money(totalPaid)}</strong>
        <span>FCFA réglés</span>
      </button>
    </div>

    {/* Dernière présence */}
    {lastVisit && (
      <Card className="mc-latest">
        <span className="mc-latest-icon"><Footprints size={20}/></span>
        <div>
          <strong>Votre dernière séance</strong>
          <p>{isToday(lastVisit.occurredAt) ? "Aujourd’hui" : fullDate(lastVisit.occurredAt)} à {timeLabel(lastVisit.occurredAt)}</p>
        </div>
      </Card>
    )}

    {/* Mot du coach */}
    {latestMessage && (
      <Card className="mc-coach-msg">
        <div className="mc-coach-head"><span className="mc-coach-avatar"><MessageCircle size={19}/></span><div><strong>Le mot du coach</strong><small>{fullDate(latestMessage.createdAt)}</small></div></div>
        <p>{latestMessage.text}</p>
      </Card>
    )}

    <div className="mc-quick">
      <button className="mc-quick-btn" onClick={() => go("subscription")}><CreditCard size={19}/>Mon abonnement</button>
      <button className="mc-quick-btn" onClick={() => go("history")}><ClipboardList size={19}/>Mes paiements</button>
    </div>
  </>;
}

/* ---------- Abonnement ---------- */
function SubscriptionTab({ data, member, sub, subs, go }: { data: Snapshot; member: Member; sub: ReturnType<typeof currentSubscription>; subs: Snapshot["subscriptions"]; go: (t: Tab) => void }) {
  const [showOld, setShowOld] = useState(false);
  const left = sub ? daysLeft(sub.endsAt) : 0;
  const paid = data.payments.find(p => p.id === sub?.paymentId);
  const oldSubs = subs.filter(s => s.id !== sub?.id);
  return <>
    <h1 className="mc-page-title">Mon abonnement</h1>

    {sub ? (
      <Card className="mc-sub-hero">
        <span className="mc-pill mc-pill-ok"><CheckCircle2 size={15}/>Actif</span>
        <h2>{sub.planName}</h2>
        <div className="mc-sub-dates">
          <div><small>Début</small><strong>{fullDate(sub.startsAt)}</strong></div>
          <span className="mc-arrow">→</span>
          <div><small>Fin</small><strong>{fullDate(sub.endsAt)}</strong></div>
        </div>
        <div className="mc-bar mc-bar-big"><i style={{ width: `${Math.min(100, Math.max(6, Math.round((left / Math.max(1, Math.ceil((new Date(sub.endsAt).getTime() - new Date(sub.startsAt).getTime()) / 86400000))) * 100)))}%` }}/></div>
        <p className="mc-sub-left">{left === 0 ? "C’est votre dernier jour." : `Il vous reste ${left} jour${left > 1 ? "s" : ""}.`}</p>
        {paid && <div className="mc-sub-price"><span>Prix payé</span><strong>{money(paid.amount)} FCFA</strong></div>}
      </Card>
    ) : (
      <Card className="mc-sub-hero mc-sub-hero-none">
        <span className="mc-pill mc-pill-none"><AlertTriangle size={15}/>Terminé</span>
        <h2>Aucun abonnement actif</h2>
        <p>Votre coach vous attend à la salle pour le renouveler.</p>
      </Card>
    )}

    <Card>
      <CardTitle sub="Tout est compris dans votre formule, sans supplément.">Ce qui est inclus</CardTitle>
      <ul className="mc-benefits">
        <li><CheckCircle2 size={20}/>Coaching complet avec votre coach</li>
        <li><CheckCircle2 size={20}/>Accès à tous les équipements</li>
        <li><CheckCircle2 size={20}/>Tapis roulant sans supplément</li>
        <li><CheckCircle2 size={20}/>Accès à la salle pendant toute la durée</li>
      </ul>
    </Card>

    {sub && (
      <Card className="mc-note">
        <Info size={18}/>
        <p>Votre accès est vérifié à la salle par votre coach. Les informations affichées ici sont celles du {fullDate(data.syncedAt)}.</p>
      </Card>
    )}

    <Card>
      <CardTitle sub="Les prix affichés par votre coach.">Les formules de la salle</CardTitle>
      <div className="mc-plans">
        {data.plans.filter(p => p.unit !== "session").map(p => (
          <div key={p.id} className={`mc-plan ${sub?.planId === p.id ? "mc-plan-current" : ""}`}>
            <div><strong>{p.name}</strong><small>{p.unit === "month" ? "1 mois complet" : `${p.duration} jours`}</small></div>
            <b>{money(p.price)} <small>FCFA</small></b>
            {sub?.planId === p.id && <span className="mc-plan-tag">La vôtre</span>}
          </div>
        ))}
      </div>
    </Card>

    {oldSubs.length > 0 && (
      <Card>
        <button className="mc-fold" onClick={() => setShowOld(v => !v)} aria-expanded={showOld}>
          <span>Mes anciens abonnements ({oldSubs.length})</span><ChevronDown size={19} className={showOld ? "mc-rot" : ""}/>
        </button>
        {showOld && <div className="mc-old-list">{oldSubs.map(s => (
          <div key={s.id} className="mc-old">
            <div><strong>{s.planName}</strong><small>du {fullDate(s.startsAt)} au {fullDate(s.endsAt)}</small></div>
            <span className={`mc-chip ${s.status === "cancelled" ? "mc-chip-red" : "mc-chip-grey"}`}>{s.status === "cancelled" ? "Annulé" : "Terminé"}</span>
          </div>
        ))}</div>}
      </Card>
    )}
  </>;
}

/* ---------- Historique : paiements + présences ---------- */
function HistoryTab({ data, visits, payments, open }: { data: Snapshot; visits: Snapshot["visits"]; payments: Snapshot["payments"]; open: OpenModal }) {
  const [view, setView] = useState<"payments" | "visits">("payments");
  const [limit, setLimit] = useState(6);
  const switchView = (next: "payments" | "visits") => { setView(next); setLimit(6); };
  return <>
    <h1 className="mc-page-title">Mon historique</h1>
    <div className="mc-seg" role="tablist">
      <button role="tab" aria-selected={view === "payments"} className={view === "payments" ? "on" : ""} onClick={() => switchView("payments")}><Wallet size={17}/>Paiements</button>
      <button role="tab" aria-selected={view === "visits"} className={view === "visits" ? "on" : ""} onClick={() => switchView("visits")}><Footprints size={17}/>Présences</button>
    </div>

    {view === "payments" ? (
      payments.length ? <>
        <Card className="mc-total"><span>Total réglé</span><strong>{money(payments.filter(p => p.status === "confirmed").reduce((s, p) => s + p.amount, 0))} <small>FCFA</small></strong></Card>
        <div className="mc-list">
          {payments.slice(0, limit).map(p => (
            <button key={p.id} className="mc-row" onClick={() => open({ type: "receipt", id: p.id })}>
              <span className={`mc-row-icon ${p.status === "confirmed" ? "mc-icon-green" : "mc-icon-red"}`}><Wallet size={20}/></span>
              <span className="mc-row-main"><strong>{p.planName}</strong><small>{fullDate(p.createdAt)} · {p.method === "cash" ? "Espèces" : "Mobile Money"}</small></span>
              <span className="mc-row-end"><b>{money(p.amount)} F</b><small className={p.status === "confirmed" ? "mc-ok-text" : "mc-red-text"}>{p.status === "confirmed" ? "Payé" : "Annulé"}</small></span>
              <ChevronRight size={18} className="mc-row-chev"/>
            </button>
          ))}
        </div>
        <More shown={limit} total={payments.length} onMore={() => setLimit(l => l + 10)} label="Voir plus de paiements"/>
        <p className="mc-hint"><Receipt size={15}/>Touchez un paiement pour voir ou imprimer le reçu.</p>
      </> : <Card><Empty icon={Wallet} title="Aucun paiement pour le moment" text="Vos paiements apparaîtront ici dès votre premier abonnement."/></Card>
    ) : (
      visits.length ? <>
        <Card className="mc-total"><span>Séances effectuées</span><strong>{visits.length}</strong></Card>
        <div className="mc-list">
          {visits.slice(0, limit).map(v => (
            <div key={v.id} className="mc-row mc-row-static">
              <span className={`mc-row-icon ${isToday(v.occurredAt) ? "mc-icon-orange" : "mc-icon-purple"}`}><Footprints size={20}/></span>
              <span className="mc-row-main"><strong>{isToday(v.occurredAt) ? "Aujourd’hui" : fullDate(v.occurredAt)}</strong><small>Entrée à {timeLabel(v.occurredAt)}{v.treadmill ? " · tapis inclus" : ""}</small></span>
              <span className="mc-row-end"><small className={v.status === "confirmed" ? "mc-ok-text" : "mc-red-text"}>{v.status === "confirmed" ? "Enregistrée" : "Annulée"}</small></span>
            </div>
          ))}
        </div>
        <More shown={limit} total={visits.length} onMore={() => setLimit(l => l + 10)} label="Voir plus de présences"/>
      </> : <Card><Empty icon={Footprints} title="Pas encore de séance" text="Votre première visite à la salle sera enregistrée ici."/></Card>
    )}
  </>;
}

/* ---------- Profil + carte + progression ---------- */
function ProfileTab({ data, member, progress, open, onSignOut, onSwitchRole, online }: { data: Snapshot; member: Member; progress: Snapshot["progress"]; open: OpenModal; onSignOut: () => void; onSwitchRole?: () => void; online: boolean }) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? progress : progress.slice(0, 2);
  const weights = progress.filter(p => p.weight).map(p => ({ date: p.createdAt, value: Number(p.weight) })).reverse();
  return <>
    <h1 className="mc-page-title">Mon profil</h1>

    <Card className="mc-profile-card">
      <Avatar member={member} size="large"/>
      <h2>{member.name}</h2>
      <span className="mc-code">{member.code}</span>
      <div className="mc-profile-lines">
        <div><Phone size={16}/><span>{member.phone}</span></div>
        <div><CalendarDays size={16}/><span>Membre depuis le {fullDate(member.joinedAt)}</span></div>
        {member.birthDate && <div><Sparkles size={16}/><span>Né(e) le {fullDate(member.birthDate)}</span></div>}
      </div>
    </Card>

    {/* Carte numérique avec QR */}
    <Card className="mc-idcard">
      <div className="mc-idcard-head">
        <div className="mc-idcard-brand"><NextImage unoptimized width={80} height={80} src="/logo.svg" alt=""/><span>YIROU<small>TRÈS FORT</small></span></div>
        <span>CARTE MEMBRE</span>
      </div>
      <div className="mc-idcard-body">
        <div>
          <small>LA FORCE DU COLLECTIF</small>
          <strong>{member.name}</strong>
          <span>{member.code}</span>
        </div>
        <div className="mc-qr"><QRCode value={`YTF:${member.id}`} size={92}/></div>
      </div>
      <p className="mc-idcard-foot">Montrez cette carte à la salle. Le QR contient uniquement votre identifiant, pas vos informations personnelles.</p>
    </Card>

    {/* Objectif */}
    {member.goal && (
      <Card className="mc-goal">
        <span className="mc-goal-icon"><Target size={22}/></span>
        <div><small>Mon objectif</small><strong>{member.goal}</strong></div>
      </Card>
    )}

    {/* Progression */}
    <Card>
      <CardTitle sub="Ce que votre coach a noté pour vous.">Ma progression</CardTitle>
      {weights.length >= 2 && (
        <div className="mc-weight">
          <div className="mc-weight-head">
            <span><TrendingUp size={17}/>Poids</span>
            <strong>{weights[weights.length - 1].value} kg</strong>
          </div>
          <div className="mc-weight-diff">{(weights[weights.length - 1].value - weights[0].value) > 0 ? "+" : ""}{(weights[weights.length - 1].value - weights[0].value).toFixed(1)} kg depuis le {fullDate(weights[0].date)}</div>
        </div>
      )}
      {progress.length ? <>
        <div className="mc-prog-list">
          {shown.map(p => (
            <article key={p.id} className="mc-prog">
              <time>{fullDate(p.createdAt)}</time>
              {p.weight && <div className="mc-prog-weight"><Dumbbell size={15}/>{p.weight} kg</div>}
              {p.performance && <strong>{p.performance}</strong>}
              {p.observation && <p>{p.observation}</p>}
            </article>
          ))}
        </div>
        <More shown={shown.length} total={progress.length} onMore={() => setShowAll(true)} label="Voir tout mon suivi"/>
      </> : <Empty icon={TrendingUp} title="Votre suivi démarre bientôt" text="Votre coach notera ici vos objectifs, vos performances et ses conseils."/>}
    </Card>

    {/* Actions utiles */}
    <Card className="mc-actions-card">
      <button className="mc-action" onClick={() => open({ type: "install" })}><Download size={20}/><span>Installer l’application sur mon téléphone</span><ChevronRight size={18}/></button>
      <button className="mc-action" onClick={() => open({ type: "help" })}><Info size={20}/><span>Besoin d’aide ? Comment ça marche</span><ChevronRight size={18}/></button>
      {data.workspace.demo && onSwitchRole && <button className="mc-action" onClick={onSwitchRole}><User size={20}/><span>Revenir à l’espace coach (démo)</span><ChevronRight size={18}/></button>}
      <button className="mc-action mc-action-danger" onClick={onSignOut}><LogOut size={20}/><span>Me déconnecter</span><ChevronRight size={18}/></button>
    </Card>
    {!online && <p className="mc-hint"><CloudOff size={15}/>Vous êtes hors ligne : la déconnexion efface vos données de cet appareil.</p>}
  </>;
}

/* ---------- Espace client complet ---------- */
export default function MemberSpace({ data, open, online, syncing, onSync, onSignOut, onSwitchRole }: Props) {
  const [tab, setTab] = useState<Tab>("home");
  const member = data.members[0];
  useEffect(() => { window.scrollTo({ top: 0, behavior: "smooth" }); }, [tab]);
  if (!member) {
    return <div className="mc-shell"><div className="mc-main"><Empty icon={User} title="Votre dossier est en préparation" text="Votre coach finalise votre inscription. Revenez dans un instant."/></div></div>;
  }
  const sub = currentSubscription(data, member.id);
  const visits = data.visits.filter(v => v.status === "confirmed");
  const payments = data.payments;
  const subs = data.subscriptions;
  const progress = data.progress;
  const go = (t: Tab) => setTab(t);
  const tabs: { id: Tab; label: string; icon: typeof Home }[] = [
    { id: "home", label: "Accueil", icon: Home },
    { id: "subscription", label: "Abonnement", icon: CreditCard },
    { id: "history", label: "Historique", icon: ClipboardList },
    { id: "profile", label: "Profil", icon: User },
  ];
  return (
    <div className="mc-shell">
      <ConnectionBar data={data} online={online} syncing={syncing} onSync={() => void onSync()}/>
      <main className="mc-main" id="main-content">
        {tab === "home" && <HomeTab data={data} member={member} sub={sub} visits={visits} payments={payments} go={go} open={open}/>}
        {tab === "subscription" && <SubscriptionTab data={data} member={member} sub={sub} subs={subs} go={go}/>}
        {tab === "history" && <HistoryTab data={data} visits={visits} payments={payments} open={open}/>}
        {tab === "profile" && <ProfileTab data={data} member={member} progress={progress} open={open} onSignOut={onSignOut} onSwitchRole={onSwitchRole} online={online}/>}
        {data.workspace.demo && <p className="mc-demo-note">Espace de démonstration · données fictives</p>}
      </main>
      <nav className="mc-tabbar" aria-label="Mon espace">
        {tabs.map(t => (
          <button key={t.id} className={tab === t.id ? "on" : ""} aria-current={tab === t.id ? "page" : undefined} onClick={() => setTab(t.id)}>
            <span className="mc-tab-icon"><t.icon size={22} strokeWidth={tab === t.id ? 2.3 : 1.9}/></span>
            <span className="mc-tab-label">{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
