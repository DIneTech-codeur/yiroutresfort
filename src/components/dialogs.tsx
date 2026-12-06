"use client";
import NextImage from "next/image";
import { useNow } from "@/lib/use-now";
import { useEffect, useRef, useState, type ReactNode } from "react";
import QRCode from "react-qr-code";
import {
  X, Plus, Check, ArrowRight, Wallet, Smartphone, ShieldCheck, AlertTriangle,
  RefreshCw, WifiOff, Download, CalendarDays, Footprints, Pencil, Phone,
  Copy, Printer, Link as LinkIcon, Camera, Clock3, MessageCircle, ExternalLink,
  LoaderCircle, Trash2, CheckCircle2, Monitor, Ban, RotateCcw, Target, Dumbbell, ScanLine,
} from "lucide-react";
import {
  renewalAlerts, currentSubscription, latestSubscription, money, dateLabel,
  fullDateLabel, timeLabel, dayKey, daysLeft, addDuration, dayStart, isActive,
  normalizeWhatsAppPhone, buildWhatsAppReminder, buildWhatsAppUrl, hasRecentVisit, parseMemberQr,
  type ReminderKind, type Snapshot,
} from "@/lib/domain";
import type { PendingVisit } from "@/lib/offline";
import { Avatar, Badge, StatusBadge, EmptyState, MemberPicker, type ModalState, type OpenModal } from "./ui";
import { QrScanner } from "./qr-scanner";

export type ActionResult = { ok?: boolean; id?: string; url?: string; queued?: boolean };
type Props = {
  modal: ModalState;
  data: Snapshot;
  online: boolean;
  open: OpenModal;
  close: () => void;
  action: (name: string, body: unknown) => Promise<ActionResult>;
  notify: (message: string, kind?: "success" | "error") => void;
  sync: () => Promise<void>;
  pending: PendingVisit[];
  discard: (id: string) => Promise<void>;
  install: () => Promise<void>;
};
type Submit = (name: string, body: unknown, done?: (result: ActionResult) => void) => Promise<void>;
type FormProps = Props & { submit: Submit; busy: boolean };

const titles: Record<ModalState["type"], string> = {
  member: "Ajouter un client",
  profile: "Fiche client",
  payment: "Enregistrer un paiement",
  visit: "Enregistrer une présence",
  equipment: "Équipement de la salle",
  progress: "Suivi sportif",
  expense: "Enregistrer une dépense",
  message: "Message aux clients",
  sync: "Synchronisation hors ligne",
  help: "Aide & confidentialité",
  install: "Installer l’application",
  notifications: "Rappels & alertes",
  "payment-methods": "Moyens de paiement",
  price: "Modifier un tarif",
  receipt: "Reçu d’encaissement",
  cancel: "Annuler un paiement",
  reminder: "Relancer sur WhatsApp",
  search: "Rechercher un client",
  "my-profile": "Mon profil",
  "gym-settings": "Ma salle",
};

function Footer({ busy, disabled, label = "Enregistrer", close }: { busy: boolean; disabled?: boolean; label?: string; close: () => void }) {
  return (
    <div className="form-footer">
      <button type="button" className="button secondary" disabled={busy} onClick={close}>Annuler</button>
      <button className="button primary" type="submit" disabled={busy || disabled}>
        {busy ? <LoaderCircle size={16} className="spin" /> : <Check size={16} />}
        {busy ? "Enregistrement…" : label}
      </button>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="form-field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

function InfoNote({ children, warning = false }: { children: ReactNode; warning?: boolean }) {
  return (
    <div className={`info-note ${warning ? "warning" : ""}`}>
      {warning ? <AlertTriangle size={18} /> : <ShieldCheck size={18} />}
      <p>{children}</p>
    </div>
  );
}

export default function Dialogs(props: Props) {
  const { modal, data, close, online } = props;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const container = panel.current;
    const timer = setTimeout(() => {
      container?.querySelector<HTMLElement>("input:not([type=checkbox]), select, textarea, button")?.focus();
    }, 40);
    const listener = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) close();
      if (e.key === "Tab" && container) {
        const items = Array.from(
          container.querySelectorAll<HTMLElement>(
            "button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href]",
          ),
        ).filter(el => el.offsetParent !== null);
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", listener);
    document.body.style.overflow = "hidden";
    return () => {
      clearTimeout(timer);
      document.removeEventListener("keydown", listener);
      document.body.style.overflow = "";
      previous?.focus();
    };
  }, [busy, close]);

  const submit: Submit = async (name, body, done) => {
    setBusy(true);
    setError("");
    try {
      const result = await props.action(name, body);
      if (done) done(result);
      else close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "L’opération n’a pas abouti. Réessayez.");
    } finally {
      setBusy(false);
    }
  };

  const p: FormProps = { ...props, submit, busy };
  const writable: ModalState["type"][] = [
    "member", "payment", "equipment", "progress", "expense",
    "message", "price", "cancel", "payment-methods", "my-profile", "gym-settings",
  ];

  const heading =
    modal.type === "member" && modal.memberId
      ? "Modifier la fiche client"
      : modal.type === "payment" && modal.mode === "subscription"
        ? "Ajouter ou renouveler un abonnement"
        : modal.type === "payment" && modal.mode === "session"
          ? "Payer une séance"
          : titles[modal.type];

  return (
    <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !busy) close(); }}>
      <div
        className={`modal-panel ${modal.type === "profile" ? "wide-modal" : ""} ${modal.type === "receipt" ? "receipt-modal" : ""}`}
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
      >
        <div className="modal-header">
          <div>
            <span className="eyebrow">YIROU TRÈS FORT</span>
            <h2 id="dialog-title">{heading}</h2>
          </div>
          <button className="icon-button" aria-label="Fermer la fenêtre" onClick={close} disabled={busy}>
            <X size={21} />
          </button>
        </div>
        <div className="modal-body">
          {error && (
            <div className="form-error" role="alert">
              <AlertTriangle size={18} />
              <span>{error}</span>
            </div>
          )}
          {!online && writable.includes(modal.type) && (
            <InfoNote warning>
              Vous êtes hors ligne. Cette opération nécessite une connexion ; aucun paiement ni modification n’est confirmé sans serveur.
            </InfoNote>
          )}
          {modal.type === "member" && <MemberForm {...p} />}
          {modal.type === "payment" && <PaymentForm {...p} />}
          {modal.type === "visit" && <VisitForm {...p} />}
          {modal.type === "profile" && <Profile {...p} />}
          {modal.type === "receipt" && <Receipt {...p} />}
          {modal.type === "cancel" && <CancelForm {...p} />}
          {modal.type === "equipment" && <EquipmentForm {...p} />}
          {modal.type === "progress" && <ProgressForm {...p} />}
          {modal.type === "expense" && (
            <form onSubmit={e => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void submit("expenses", { label: f.get("label"), amount: Number(f.get("amount")) });
            }}>
              <p className="form-description">Suivez les charges de la salle séparément des encaissements.</p>
              <Field label="Libellé de la dépense *">
                <input name="label" required minLength={2} maxLength={150} placeholder="Ex. Entretien du tapis roulant" />
              </Field>
              <Field label="Montant en FCFA *">
                <input name="amount" required type="number" min="1" max="100000000" placeholder="0" />
              </Field>
              <Footer busy={busy} disabled={!online} close={close} />
            </form>
          )}
          {modal.type === "my-profile" && <MyProfileForm {...p} />}
          {modal.type === "gym-settings" && <GymForm {...p} />}
          {modal.type === "message" && <MessageForm {...p} />}
          {modal.type === "price" && <PriceForm {...p} />}
          {modal.type === "payment-methods" && (
            <form onSubmit={e => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void submit("payment-settings", { methods: f.getAll("method") });
            }}>
              <p className="form-description">Choisissez les moyens acceptés par votre salle. Au moins un moyen doit rester actif.</p>
              <label className="checkbox-label">
                <input name="method" value="cash" type="checkbox" defaultChecked={data.workspace.paymentMethods.includes("cash")} />
                <span>Espèces</span>
              </label>
              <label className="checkbox-label">
                <input name="method" value="mobile" type="checkbox" defaultChecked={data.workspace.paymentMethods.includes("mobile")} />
                <span>Mobile Money · vérification manuelle du transfert</span>
              </label>
              <InfoNote>Les anciens paiements restent dans l’historique, même si leur moyen est désactivé.</InfoNote>
              <Footer busy={busy} disabled={!online} close={close} />
            </form>
          )}
          {modal.type === "reminder" && <Reminder {...p} />}
          {modal.type === "sync" && <SyncDialog {...p} setBusy={setBusy} />}
          {modal.type === "install" && <Install install={props.install} />}
          {modal.type === "help" && <Help />}
          {modal.type === "notifications" && <Notifications {...p} />}
          {modal.type === "search" && (
            <>
              <p className="form-description">Recherchez par nom, numéro WhatsApp, identifiant YTF ou QR code.</p>
              <MemberPicker data={data} value="" onChange={id => props.open({ type: "profile", memberId: id })} />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function SyncDialog({ data, online, pending, discard, sync, busy, setBusy }: FormProps & { setBusy: (v: boolean) => void }) {
  return (
    <div className="sync-content">
      <div className={`sync-state ${online ? "connected" : ""}`}>
        {online ? <CheckCircle2 size={28} /> : <WifiOff size={28} />}
        <div>
          <h3>{online ? "Connecté au serveur" : "Vous êtes hors ligne"}</h3>
          <p>Dernière synchronisation : {dateLabel(data.syncedAt)} à {timeLabel(data.syncedAt)}</p>
        </div>
      </div>
      <InfoNote>
        Hors ligne, les informations affichées sont la dernière copie synchronisée. Les paiements nécessitent toujours Internet ; les présences d’abonnés sont mises en attente puis validées automatiquement au retour de la connexion.
      </InfoNote>
      <h3 className="spaced-top">Présences en attente <Badge tone={pending.length ? "orange" : "neutral"}>{pending.length}</Badge></h3>
      {pending.length ? (
        <div className="queue-list">
          {pending.map(v => (
            <div key={v.id} className="queue-row">
              <Clock3 size={18} />
              <div>
                <strong>{data.members.find(m => m.id === v.memberId)?.name ?? "Client"}</strong>
                <span>{dateLabel(v.occurredAt)} à {timeLabel(v.occurredAt)}</span>
                {v.error && <p className="error-text">{v.error}</p>}
              </div>
              <button
                className="icon-button"
                aria-label="Retirer cette présence en attente"
                onClick={() => {
                  if (window.confirm("Retirer cette présence locale non validée ?")) void discard(v.id);
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="queue-clear"><Check size={20} />Aucune présence en attente.</div>
      )}
      <button
        className="button primary full-width"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await sync();
          setBusy(false);
        }}
      >
        <RefreshCw size={17} className={busy ? "spin" : ""} />
        Synchroniser maintenant
      </button>
      <p className="footnote">En cas de conflit (abonnement expiré ou double passage), la présence reste listée avec son motif exact.</p>
    </div>
  );
}

function MemberForm({ modal, data, submit, busy, close, online, open }: FormProps) {
  const member = data.members.find(m => m.id === modal.memberId);
  const [subscribe, setSubscribe] = useState(!member);
  const [photo, setPhoto] = useState<string>();
  const [photoError, setPhotoError] = useState("");

  async function upload(file?: File) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setPhotoError("Choisissez une image JPG, PNG ou WebP.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setPhotoError("La photo doit faire moins de 8 Mo.");
      return;
    }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext("2d")!;
      const side = Math.min(image.width, image.height);
      ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256);
      setPhoto(canvas.toDataURL("image/jpeg", 0.8));
      setPhotoError("");
      URL.revokeObjectURL(url);
    };
    image.onerror = () => {
      setPhotoError("Impossible de lire cette image.");
      URL.revokeObjectURL(url);
    };
    image.src = url;
  }

  return (
    <form onSubmit={e => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      void submit(
        "members",
        {
          ...(member ? { id: member.id } : {}),
          name: f.get("name"),
          phone: f.get("phone"),
          birthDate: f.get("birthDate") || null,
          goal: f.get("goal") || null,
          notesPrivate: f.get("notesPrivate") || null,
          status: f.get("inactive") === "on" ? "inactive" : "active",
          ...(photo ? { photo } : {}),
        },
        result => {
          if (subscribe && result.id) open({ type: "payment", memberId: result.id, mode: "subscription" });
          else close();
        },
      );
    }}>
      <p className="form-description">L’essentiel pour créer le dossier en quelques secondes.</p>
      <div className="photo-upload">
        <Avatar member={{ name: member?.name ?? "Nouveau client", photo: photo ?? member?.photo ?? null }} size="large" />
        <label className="small-button">
          <Camera size={15} />Ajouter une photo
          <input type="file" accept="image/jpeg,image/png,image/webp" className="visually-hidden" onChange={e => void upload(e.target.files?.[0])} />
        </label>
        <span>Facultatif</span>
      </div>
      {photoError && <p className="error-text">{photoError}</p>}
      <Field label="Nom et prénom *">
        <input name="name" defaultValue={member?.name} placeholder="Ex. Koffi Agossou" required minLength={2} maxLength={100} autoComplete="name" />
      </Field>
      <div className="form-grid">
        <Field label="Téléphone / WhatsApp *" hint="Indicatif conseillé (ex. +229 01 97 00 00 00).">
          <input name="phone" defaultValue={member?.phone} placeholder="+229 01 00 00 00 00" required type="tel" minLength={8} maxLength={24} autoComplete="tel" />
        </Field>
        <Field label="Date de naissance">
          <input name="birthDate" defaultValue={member?.birthDate ?? ""} type="date" max={dayKey()} />
        </Field>
      </div>
      <Field label="Objectif sportif" hint="Visible dans l’espace client.">
        <input name="goal" maxLength={1000} defaultValue={member?.goal ?? ""} placeholder="Ex. Prise de masse, remise en forme…" />
      </Field>
      <Field label="Notes privées du coach" hint="Confidentiel : jamais visible par le client.">
        <textarea name="notesPrivate" rows={2} maxLength={2000} defaultValue={member?.notesPrivate ?? ""} placeholder="Remarques personnelles, suivi particulier…" />
      </Field>
      {member ? (
        <label className="checkbox-label">
          <input type="checkbox" name="inactive" defaultChecked={member.status === "inactive"} />
          <span>Désactiver la fiche (conserve tout l’historique financier)</span>
        </label>
      ) : (
        <label className="checkbox-label">
          <input type="checkbox" checked={subscribe} onChange={e => setSubscribe(e.target.checked)} />
          <span>Choisir un abonnement juste après l’inscription</span>
        </label>
      )}
      <Footer
        busy={busy}
        disabled={!online}
        close={close}
        label={member ? "Enregistrer les modifications" : subscribe ? "Créer et choisir une formule" : "Créer le client"}
      />
    </form>
  );
}

function PaymentForm({ data, modal, submit, busy, online, close }: FormProps) {
  const nowMs = useNow();
  const initialMode = modal.mode ?? "all";
  const [filterMode, setFilterMode] = useState<"all" | "subscription" | "session">(initialMode);
  const [memberId, setMemberId] = useState(modal.memberId ?? "");
  const defaultPlan =
    modal.id ??
    (initialMode === "session"
      ? data.plans.find(p => p.unit === "session")?.id
      : data.plans.find(p => p.key === "month")?.id) ??
    data.plans[0]?.id ??
    "";
  const [planId, setPlanId] = useState(defaultPlan);
  const [method, setMethod] = useState(data.workspace.paymentMethods[0] ?? "cash");
  const [confirmed, setConfirmed] = useState(false);
  const operationId = useRef(crypto.randomUUID());

  const visiblePlans = data.plans.filter(p =>
    filterMode === "subscription" ? p.unit !== "session" : filterMode === "session" ? p.unit === "session" : true,
  );
  const plan = data.plans.find(p => p.id === planId);
  const current = data.subscriptions
    .filter(s => s.memberId === memberId && s.status === "active" && new Date(s.endsAt).getTime() > nowMs)
    .sort((a, b) => b.endsAt.localeCompare(a.endsAt))[0];
  const start = current ? new Date(current.endsAt) : dayStart(new Date(nowMs));

  const switchFilter = (next: "all" | "subscription" | "session") => {
    setFilterMode(next);
    const matches = data.plans.filter(p =>
      next === "subscription" ? p.unit !== "session" : next === "session" ? p.unit === "session" : true,
    );
    if (matches.length && !matches.some(p => p.id === planId)) {
      setPlanId(matches[0].id);
    }
  };

  return (
    <form onSubmit={e => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      void submit("payments", {
        operationId: operationId.current,
        memberId,
        planId,
        method,
        confirmed,
        externalReference: f.get("externalReference") || undefined,
      });
    }}>
      <p className="form-description">Sélectionnez le client, la formule, puis confirmez l’encaissement reçu.</p>
      <div className="form-field">
        <span>Client concerné *</span>
        <MemberPicker data={data} value={memberId} onChange={setMemberId} />
      </div>
      <div className="form-field">
        <div className="dialog-row-between">
          <span>Choisissez une formule *</span>
          <div className="segmented">
            <button type="button" className={filterMode === "all" ? "selected" : ""} onClick={() => switchFilter("all")}>Tout</button>
            <button type="button" className={filterMode === "subscription" ? "selected" : ""} onClick={() => switchFilter("subscription")}>Abonnements</button>
            <button type="button" className={filterMode === "session" ? "selected" : ""} onClick={() => switchFilter("session")}>Séances</button>
          </div>
        </div>
        <div className="formula-options">
          {visiblePlans.map(p => (
            <button type="button" key={p.id} className={planId === p.id ? "formula selected" : "formula"} onClick={() => setPlanId(p.id)}>
              <span className="radio-dot">{planId === p.id && <i />}</span>
              <div>
                <strong>{p.name}</strong>
                <small>{p.unit === "session" ? (p.treadmill ? "Tapis roulant inclus" : "Sans tapis roulant") : "Coaching + tous équipements + tapis inclus"}</small>
              </div>
              <b>{money(p.price)}<small> FCFA</small></b>
            </button>
          ))}
        </div>
      </div>
      {plan && plan.unit !== "session" && (
        <div className="validity-summary">
          <CalendarDays size={18} />
          <span>{current ? "Renouvellement : " : "Validité : "}{fullDateLabel(start)} → {fullDateLabel(addDuration(start, plan.duration, plan.unit))}</span>
        </div>
      )}
      {plan?.unit === "session" && (
        <InfoNote>
          Une présence sera enregistrée automatiquement avec ce paiement. {plan.treadmill ? "Accès au tapis roulant inclus." : "Séance classique : sans accès au tapis roulant."}
        </InfoNote>
      )}
      <div className="form-field">
        <span>Moyen de paiement</span>
        <div className="payment-options">
          {data.workspace.paymentMethods.includes("cash") && (
            <button type="button" className={method === "cash" ? "selected" : ""} onClick={() => setMethod("cash")}>
              <Wallet size={19} />Espèces{method === "cash" && <Check size={15} />}
            </button>
          )}
          {data.workspace.paymentMethods.includes("mobile") && (
            <button type="button" className={method === "mobile" ? "selected" : ""} onClick={() => setMethod("mobile")}>
              <Smartphone size={19} />Mobile Money{method === "mobile" && <Check size={15} />}
            </button>
          )}
        </div>
      </div>
      {method === "mobile" && (
        <Field label="Référence Mobile Money *" hint="Vérifiez le transfert sur votre téléphone avant de confirmer. Aucun débit automatique n’est effectué.">
          <input name="externalReference" required minLength={3} maxLength={100} placeholder="Ex. MP261204-XXXX" />
        </Field>
      )}
      <div className="payment-total">
        <span>Total à encaisser</span>
        <strong>{money(plan?.price ?? 0)} <small>FCFA</small></strong>
      </div>
      <label className="checkbox-label confirmation-check">
        <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} required />
        <span>Je confirme avoir réellement reçu {method === "cash" ? "les espèces" : "le transfert Mobile Money"} et vérifié le montant.</span>
      </label>
      <Footer busy={busy} disabled={!online || !memberId || !planId || !confirmed} close={close} label="Confirmer le paiement" />
    </form>
  );
}

function VisitForm({ data, modal, submit, busy, online, close, open, pending }: FormProps) {
  const now = useNow();
  const [memberId, setMemberId] = useState(modal.memberId ?? "");
  const operationId = useRef(crypto.randomUUID());
  const member = data.members.find(m => m.id === memberId);
  const sub = currentSubscription(data, memberId);
  const lastSub = member ? latestSubscription(data, member.id) : undefined;
  const stale = now - new Date(data.syncedAt).getTime() > 86400000;
  const recent = member ? hasRecentVisit(data.visits, pending, member.id, now) : null;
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
    setMemberId(found.id);
    setScanMessage("");
    setScanning(false);
  }

  return (
    <form onSubmit={e => {
      e.preventDefault();
      void submit("visits", { operationId: operationId.current, memberId });
    }}>
      <p className="form-description">Scannez la carte du client ou cherchez-le, vérifiez son abonnement puis enregistrez sa présence.</p>
      {scanning ? (
        <QrScanner onCode={handleScan} onClose={() => setScanning(false)} />
      ) : (
        <button className="button secondary full-width" type="button" style={{ marginBottom: 12 }} onClick={() => { setScanMessage(""); setScanning(true); }}>
          <ScanLine size={17} />Scanner le QR code
        </button>
      )}
      {scanMessage && <InfoNote warning>{scanMessage}</InfoNote>}
      <MemberPicker data={data} value={memberId} onChange={setMemberId} />
      {member && (
        <div className="entry-check">
          <div className={`entry-icon ${sub ? "valid" : "invalid"}`}>
            {sub ? <ShieldCheck size={28} /> : <AlertTriangle size={28} />}
          </div>
          <h3>
            {recent
              ? recent.kind === "pending"
                ? `Présence déjà mise en attente à ${timeLabel(recent.occurredAt)}`
                : `Déjà enregistré à ${timeLabel(recent.occurredAt)}`
              : sub
                ? "Abonnement valide - prêt pour la séance"
                : "Paiement requis avant l’entrée"}
          </h3>
          <p>
            {sub
              ? `${sub.planName} · Valable jusqu’au ${fullDateLabel(sub.endsAt)}`
              : lastSub
                ? `Dernier abonnement (${lastSub.planName}) expiré le ${fullDateLabel(lastSub.endsAt)}.`
                : "Client à la séance : aucun abonnement actif."}
          </p>
          {sub ? (
            <Badge tone="green"><Check size={13} />Tous les équipements et tapis roulant inclus</Badge>
          ) : (
            <div className="entry-actions">
              <button className="button primary" type="button" onClick={() => open({ type: "payment", memberId, mode: "session" })}>
                <Wallet size={16} />Payer une séance
              </button>
              <button className="button secondary" type="button" onClick={() => open({ type: "payment", memberId, mode: "subscription" })}>
                <RefreshCw size={15} />Abonnement
              </button>
              <button className="button whatsapp-btn" type="button" onClick={() => open({ type: "reminder", memberId })}>
                <MessageCircle size={15} />Relancer sur WhatsApp
              </button>
            </div>
          )}
        </div>
      )}
      {!online && (
        <InfoNote warning>
          Hors connexion : la présence sera mise en attente sur cet appareil et synchronisée automatiquement au retour d’Internet.
          {stale && " Vos données ont plus de 24 heures : reconnectez-vous avant d’enregistrer une entrée."}
        </InfoNote>
      )}
      <Footer
        busy={busy}
        disabled={!memberId || !sub || Boolean(recent) || (!online && stale)}
        close={close}
        label={recent ? "Déjà enregistré" : online ? "Enregistrer sa présence" : "Mettre en attente (hors ligne)"}
      />
    </form>
  );
}

function Profile({ data, modal, open, submit, busy, notify, online, pending }: FormProps) {
  const now = useNow();
  const member = data.members.find(m => m.id === modal.memberId);
  const [tab, setTab] = useState(modal.tab ?? "overview");
  const [activation, setActivation] = useState("");
  const [resetMode, setResetMode] = useState(false);
  const admin = data.user.role === "admin";
  if (!member) return <EmptyState title="Fiche introuvable" />;
  const hasAccount = Boolean(data.accountMemberIds?.includes(member.id));

  const sub = currentSubscription(data, member.id);
  const lastSub = latestSubscription(data, member.id);
  const memberPending = pending.filter(p => p.memberId === member.id);
  const visits = data.visits.filter(v => v.memberId === member.id);
  const confirmedVisits = visits.filter(v => v.status === "confirmed");
  const payments = data.payments.filter(p => p.memberId === member.id);
  const subs = data.subscriptions.filter(s => s.memberId === member.id);
  const progress = data.progress.filter(p => p.memberId === member.id);
  const recent = hasRecentVisit(data.visits, pending, member.id, now);
  const left = sub ? daysLeft(sub.endsAt) : 0;
  const isSoon = Boolean(sub && left <= 3);
  const isExpired = !sub && Boolean(lastSub) && member.status === "active";
  const stale = now - new Date(data.syncedAt).getTime() > 86400000;
  const totalPaid = payments.filter(p => p.status === "confirmed").reduce((sum, p) => sum + p.amount, 0);
  const phoneInfo = normalizeWhatsAppPhone(member.phone);

  const checkInNow = () => {
    void submit("visits", { operationId: crypto.randomUUID(), memberId: member.id }, () => {
      // Reste sur la fiche client pour voir le compteur actualisé immédiatement !
    });
  };

  return (
    <div className="member-profile">
      <div className="profile-header">
        <Avatar member={member} size="large" />
        <div>
          <h2>{member.name}</h2>
          <span>{member.code} <span className="middle-dot">·</span> Inscrit le {fullDateLabel(member.joinedAt)}</span>
        </div>
        {isSoon ? (
          <Badge tone="orange" dot>{left === 0 ? "Expire aujourd’hui" : `Expire dans ${left} j`}</Badge>
        ) : (
          <StatusBadge data={data} member={member} />
        )}
      </div>

      <div className="profile-contact">
        <span><Phone size={14} />{member.phone}</span>
        {member.birthDate && <span><CalendarDays size={14} />Né(e) le {fullDateLabel(member.birthDate)}</span>}
      </div>

      {admin && member.status === "active" && (
        <div className="profile-quick-bar">
          {sub ? (
            <button
              className="button primary"
              disabled={busy || Boolean(recent) || (!online && stale)}
              onClick={checkInNow}
            >
              {busy ? <LoaderCircle size={16} className="spin" /> : <Footprints size={16} />}
              {recent
                ? `Déjà pointé (${timeLabel(recent.occurredAt)})`
                : online
                  ? "Enregistrer sa présence"
                  : "Présence hors ligne"}
            </button>
          ) : (
            <button
              className="button primary"
              disabled={!online}
              onClick={() => open({ type: "payment", memberId: member.id, mode: "subscription" })}
            >
              <RefreshCw size={15} />Renouveler / Payer
            </button>
          )}
          <button
            className="button whatsapp-btn"
            onClick={() => open({ type: "reminder", memberId: member.id })}
          >
            <MessageCircle size={16} />
            {isSoon || isExpired ? "Relancer sur WhatsApp" : "Contacter sur WhatsApp"}
          </button>
          {sub && (
            <button
              className="button secondary"
              disabled={!online}
              onClick={() => open({ type: "payment", memberId: member.id, mode: "subscription" })}
            >
              <RefreshCw size={15} />Renouveler
            </button>
          )}
        </div>
      )}

      <div className="tabs profile-tabs">
        {[
          ["overview", "Essentiel", null],
          ["payments", "Paiements", payments.length],
          ["visits", "Présences", confirmedVisits.length + memberPending.length],
          ["progress", "Sport", progress.length],
          ["subscriptions", "Abonnements", subs.length],
        ].map(([key, label, count]) => (
          <button key={String(key)} className={tab === key ? "active" : ""} onClick={() => setTab(String(key))}>
            {label}
            {typeof count === "number" && count > 0 && <span>{count}</span>}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <>
          <div className="profile-overview">
            <section className={`profile-subscription ${isSoon ? "is-soon" : isExpired ? "is-expired" : ""}`}>
              <span className="eyebrow">ABONNEMENT ACTUEL</span>
              <h3>{sub ? sub.planName : isExpired ? "Abonnement expiré" : "À la séance"}</h3>
              <p>
                {sub
                  ? `Du ${fullDateLabel(sub.startsAt)} au ${fullDateLabel(sub.endsAt)}`
                  : lastSub
                    ? `Dernière formule (${lastSub.planName}) terminée le ${fullDateLabel(lastSub.endsAt)}.`
                    : "Aucun abonnement enregistré. Paiement à la séance."}
              </p>
              {sub && (
                <>
                  <Badge tone={isSoon ? "orange" : "green"} dot>
                    {left === 0 ? "Expire aujourd’hui" : `${left} jour${left > 1 ? "s" : ""} restant${left > 1 ? "s" : ""}`}
                  </Badge>
                  <p className="small-text"><Check size={13} />Coaching, équipements et tapis roulant inclus</p>
                </>
              )}
              {admin && member.status === "active" && !sub && (
                <div className="profile-sub-btns">
                  <button className="button primary" disabled={!online} onClick={() => open({ type: "payment", memberId: member.id, mode: "subscription" })}>
                    <RefreshCw size={14} />Ajouter un abonnement
                  </button>
                  <button className="button secondary" disabled={!online} onClick={() => open({ type: "payment", memberId: member.id, mode: "session" })}>
                    <Wallet size={14} />Séance (500 / 1 000 F)
                  </button>
                </div>
              )}
            </section>

            <section className="profile-qr">
              <QRCode value={`YTF:${member.id}`} size={108} />
              <span>Carte numérique</span>
              <small>Identifiant aléatoire sans donnée personnelle.</small>
            </section>
          </div>

          <div className="profile-stats">
            <div>
              <strong>
                {confirmedVisits.length}
                {memberPending.length > 0 && <small className="pending-plus"> +{memberPending.length}</small>}
              </strong>
              <span>Séances effectuées</span>
            </div>
            <div>
              <strong>{confirmedVisits[0] ? dateLabel(confirmedVisits[0].occurredAt) : memberPending[0] ? "En attente" : "-"}</strong>
              <span>Dernière visite</span>
            </div>
            <div>
              <strong>{money(totalPaid)} F</strong>
              <span>Total réglé</span>
            </div>
          </div>

          {member.goal && (
            <div className="profile-note">
              <strong><Target size={14} />Objectif sportif</strong>
              <p>{member.goal}</p>
            </div>
          )}

          {admin && member.notesPrivate && (
            <div className="profile-note private">
              <strong><ShieldCheck size={14} />Notes privées du coach (confidentiel)</strong>
              <p>{member.notesPrivate}</p>
            </div>
          )}

          {admin && (
            <div className="profile-actions">
              <button className="button secondary" disabled={!online} onClick={() => open({ type: "member", memberId: member.id })}>
                <Pencil size={15} />Modifier la fiche
              </button>
              <button className="button secondary" disabled={!online} onClick={() => open({ type: "progress", memberId: member.id })}>
                <Dumbbell size={15} />Ajouter un suivi sportif
              </button>
              <button
                className="button secondary"
                disabled={!online || busy}
                onClick={() => void submit(hasAccount ? "reset-access" : "activation", { memberId: member.id }, r => { setResetMode(hasAccount); setActivation(r.url ?? ""); })}
              >
                <LinkIcon size={15} />{hasAccount ? "Réinitialiser son accès" : "Activer son espace client"}
              </button>
            </div>
          )}

          {activation && (
            <div className="activation-box">
              <strong>{resetMode ? "Lien de réinitialisation personnel (valable 48 heures)" : "Lien d’activation personnel (valable 48 heures)"}</strong>
              <p>{resetMode ? "Partagez ce lien au client pour qu’il choisisse un nouveau mot de passe. L’ancien ne marchera plus." : "Partagez ce lien au client pour qu’il crée son propre mot de passe."}</p>
              <div>
                <input aria-label="Lien d’activation" readOnly value={activation} />
                <button
                  className="icon-button"
                  aria-label="Copier le lien d’activation"
                  onClick={() =>
                    navigator.clipboard
                      .writeText(activation)
                      .then(() => notify("Lien copié."))
                      .catch(() => notify("Copiez le lien manuellement.", "error"))
                  }
                >
                  <Copy size={17} />
                </button>
              </div>
              {phoneInfo.valid && (
                <a
                  className="small-button spaced-top"
                  href={buildWhatsAppUrl(
                    phoneInfo.digits,
                    `Bonjour ${member.name.split(" ")[0]} 👋, ${resetMode ? `voici ton lien pour choisir un nouveau mot de passe sur ton espace client ${data.workspace.name}` : `voici ton lien personnel pour activer ton espace client ${data.workspace.name}`} (valable 48 h) : ${activation}`,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle size={14} />Envoyer le lien par WhatsApp<ExternalLink size={12} />
                </a>
              )}
            </div>
          )}
        </>
      )}

      {tab === "subscriptions" && (
        <div className="profile-list-wrap">
          {subs.map(s => (
            <div className="profile-list-card" key={s.id}>
              <div>
                <strong>{s.planName}</strong>
                <small>Du {fullDateLabel(s.startsAt)} au {fullDateLabel(s.endsAt)}</small>
              </div>
              <Badge tone={s.status === "cancelled" ? "red" : isActive(s, new Date(now)) ? "green" : "neutral"} dot>
                {s.status === "cancelled" ? "Annulé" : isActive(s, new Date(now)) ? "Actif" : new Date(s.startsAt).getTime() > now ? "À venir" : "Terminé"}
              </Badge>
            </div>
          ))}
          {!subs.length && <EmptyState title="Aucun abonnement enregistré" description="Ce client n’a pas encore pris d’abonnement." />}
        </div>
      )}

      {tab === "payments" && (
        <div className="profile-list-wrap">
          {payments.map(p => (
            <div className="profile-list-card" key={p.id}>
              <div>
                <strong>{p.planName} · {money(p.amount)} FCFA</strong>
                <small>{fullDateLabel(p.createdAt)} à {timeLabel(p.createdAt)} · {p.method === "cash" ? "Espèces" : "Mobile Money"}</small>
              </div>
              <div className="row-actions">
                <Badge tone={p.status === "confirmed" ? "green" : "red"}>{p.status === "confirmed" ? "Confirmé" : "Annulé"}</Badge>
                <button className="icon-button" aria-label="Consulter le reçu" onClick={() => open({ type: "receipt", id: p.id })}>
                  <Printer size={16} />
                </button>
                {admin && p.status === "confirmed" && online && (
                  <button className="icon-button danger-hover" aria-label="Annuler ce paiement" onClick={() => open({ type: "cancel", id: p.id })}>
                    <Ban size={15} />
                  </button>
                )}
              </div>
            </div>
          ))}
          {!payments.length && <EmptyState title="Aucun paiement enregistré" icon={Wallet} />}
        </div>
      )}

      {tab === "visits" && (
        <div className="profile-list-wrap">
          {memberPending.map(v => (
            <div className="profile-list-card is-pending" key={v.id}>
              <div>
                <strong>{fullDateLabel(v.occurredAt)} à {timeLabel(v.occurredAt)}</strong>
                <small>{v.error ? `Conflit : ${v.error}` : "Enregistrée hors ligne - en attente de synchronisation"}</small>
              </div>
              <Badge tone="orange" dot>En attente</Badge>
            </div>
          ))}
          {visits.map(v => (
            <div className="profile-list-card" key={v.id}>
              <div>
                <strong>{fullDateLabel(v.occurredAt)} à {timeLabel(v.occurredAt)}</strong>
                <small>{v.paymentId ? "Séance payante" : "Abonnement"} · {v.treadmill ? "Tapis roulant inclus" : "Sans tapis roulant"}</small>
              </div>
              <Badge tone={v.status === "confirmed" ? "green" : "red"} dot>
                {v.status === "confirmed" ? "Enregistrée" : "Annulée"}
              </Badge>
            </div>
          ))}
          {!visits.length && !memberPending.length && (
            <EmptyState title="Aucune présence enregistrée" description="La première visite du client apparaîtra ici." icon={Footprints} />
          )}
        </div>
      )}

      {tab === "progress" && (
        <div className="profile-progress">
          {member.goal && (
            <div className="profile-note">
              <strong><Target size={14} />Objectif sportif</strong>
              <p>{member.goal}</p>
            </div>
          )}
          {admin && (
            <button className="button primary" disabled={!online} onClick={() => open({ type: "progress", memberId: member.id })}>
              <Plus size={15} />Ajouter une mesure / observation
            </button>
          )}
          {progress.map(p => (
            <article className="progress-entry" key={p.id}>
              <time>{fullDateLabel(p.createdAt)}</time>
              {p.weight && <h3>{p.weight} kg</h3>}
              {p.performance && <strong>{p.performance}</strong>}
              {p.observation && <p>{p.observation}</p>}
            </article>
          ))}
          {!progress.length && (
            <EmptyState title="Aucune observation sportive" description="Ajoutez des performances, observations et poids (avec l’accord du client)." icon={Target} />
          )}
        </div>
      )}
    </div>
  );
}

function Receipt({ data, modal }: FormProps) {
  const payment = data.payments.find(p => p.id === modal.id);
  if (!payment) return <EmptyState title="Reçu introuvable" />;
  const member = data.members.find(m => m.id === payment.memberId);
  const sub = data.subscriptions.find(s => s.paymentId === payment.id);
  return (
    <div className="receipt">
      <div className="receipt-brand">
        <NextImage unoptimized width={80} height={80} src={data.workspace.logo ?? "/logo.svg"} alt="" />
        <div>
          <strong>{data.workspace.name.toUpperCase()}</strong>
          <span>{[data.workspace.phone, data.workspace.address].filter(Boolean).join(" · ") || "Force. Discipline. Progrès."}</span>
        </div>
      </div>
      {data.workspace.demo && <div className="receipt-demo">DÉMONSTRATION · AUCUNE VALEUR COMPTABLE</div>}
      <div className="receipt-top">
        <span>REÇU D’ENCAISSEMENT</span>
        <Badge tone={payment.status === "confirmed" ? "green" : "red"}>
          {payment.status === "confirmed" ? "Paiement confirmé" : "Paiement annulé"}
        </Badge>
      </div>
      <h3>{payment.reference}</h3>
      <p>{dateLabel(payment.createdAt, { year: "numeric" })} à {timeLabel(payment.createdAt)} · Bénin (UTC+1)</p>
      <div className="receipt-member"><span>Reçu de</span><strong>{member?.name}</strong><small>{member?.code}</small></div>
      <div className="receipt-line"><span>{payment.planName}</span><strong>{money(payment.amount)} FCFA</strong></div>
      {sub && <p>Validité : {dateLabel(sub.startsAt, { year: "numeric" })} → {dateLabel(sub.endsAt, { year: "numeric" })}</p>}
      <div className="receipt-line">
        <span>Moyen de paiement</span>
        <strong>{payment.method === "cash" ? "Espèces" : "Mobile Money - vérifié manuellement"}</strong>
      </div>
      {payment.externalReference && <p>Référence opérateur : {payment.externalReference}</p>}
      <div className="receipt-total">
        <span>Total {payment.status === "confirmed" ? "confirmé" : "annulé"}</span>
        <strong>{money(payment.amount)} <small>FCFA</small></strong>
      </div>
      {payment.cancellationReason && <InfoNote warning>Motif d’annulation : {payment.cancellationReason}</InfoNote>}
      <p className="receipt-thanks">Merci de faire partie de la communauté.<br /><strong>Ensemble, on va plus loin.</strong></p>
      <p className="footnote">
        Copie des données synchronisées le {dateLabel(data.syncedAt)} à {timeLabel(data.syncedAt)}.{" "}
        {payment.method === "mobile" && "Ce document n’est pas une attestation émise par l’opérateur Mobile Money."}
      </p>
      <button className="button primary full-width no-print" onClick={() => window.print()}>
        <Printer size={16} />Imprimer / enregistrer en PDF
      </button>
    </div>
  );
}

function CancelForm({ modal, data, submit, busy, close, online }: FormProps) {
  const p = data.payments.find(item => item.id === modal.id);
  return (
    <form onSubmit={e => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      void submit("cancel-payment", { id: modal.id, reason: f.get("reason") });
    }}>
      <InfoNote warning>
        Cette action retire {money(p?.amount ?? 0)} FCFA des recettes confirmées et annule l’abonnement ou la séance associé. L’historique est conservé. Aucun remboursement automatique n’est effectué.
      </InfoNote>
      <Field label="Motif de l’annulation *">
        <textarea name="reason" required minLength={5} maxLength={500} rows={3} placeholder="Expliquez pourquoi ce paiement est annulé…" />
      </Field>
      <label className="checkbox-label">
        <input type="checkbox" required />
        <span>Je confirme l’annulation et la correction des droits d’accès.</span>
      </label>
      <Footer busy={busy} disabled={!online} close={close} label="Confirmer l’annulation" />
    </form>
  );
}

function EquipmentForm({ modal, data, submit, busy, close, online }: FormProps) {
  const equipment = data.equipment.find(e => e.id === modal.id);
  return (
    <form onSubmit={e => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      void submit("equipment", {
        ...(equipment ? { id: equipment.id } : {}),
        name: f.get("name"),
        category: f.get("category"),
        status: f.get("status"),
        note: f.get("note"),
      });
    }}>
      <Field label="Nom de l’équipement *">
        <input name="name" required minLength={2} maxLength={100} defaultValue={equipment?.name} placeholder="Ex. Tapis roulant · 01" />
      </Field>
      <div className="form-grid">
        <Field label="Catégorie">
          <select name="category" defaultValue={equipment?.category ?? "Musculation"}>
            {["Musculation", "Cardio", "Poids libres", "Fitness", "Autre"].map(c => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="État">
          <select name="status" defaultValue={equipment?.status ?? "available"}>
            <option value="available">Disponible</option>
            <option value="maintenance">En maintenance</option>
            <option value="unavailable">Hors service</option>
          </select>
        </Field>
      </div>
      <Field label="Note d’entretien">
        <textarea name="note" maxLength={500} rows={3} defaultValue={equipment?.note ?? ""} placeholder="Entretien à prévoir, intervention réalisée…" />
      </Field>
      <Footer busy={busy} disabled={!online} close={close} />
    </form>
  );
}

function ProgressForm({ modal, data, submit, busy, close, online }: FormProps) {
  const [memberId, setMemberId] = useState(modal.memberId ?? "");
  return (
    <form onSubmit={e => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      void submit("progress", {
        memberId,
        weight: f.get("weight"),
        performance: f.get("performance"),
        observation: f.get("observation"),
        consent: f.get("consent") === "on",
      });
    }}>
      <div className="form-field">
        <span>Client *</span>
        <MemberPicker data={data} value={memberId} onChange={setMemberId} />
      </div>
      <Field label="Poids (kg), facultatif">
        <input type="number" name="weight" min="20" max="400" step="0.1" placeholder="Ex. 76,5" />
      </Field>
      <label className="checkbox-label">
        <input type="checkbox" name="consent" />
        <span>Le client accepte l’enregistrement de son poids.</span>
      </label>
      <Field label="Performance">
        <input name="performance" maxLength={1000} placeholder="Ex. Squat : 3 × 10 à 45 kg" />
      </Field>
      <Field label="Observation partagée avec le client">
        <textarea name="observation" maxLength={2000} rows={3} placeholder="Progrès constatés, conseils pour la prochaine séance…" />
      </Field>
      <InfoNote>Visible dans l’espace client. Utilisez les notes privées de la fiche client pour les remarques confidentielles.</InfoNote>
      <Footer busy={busy} disabled={!online || !memberId} close={close} />
    </form>
  );
}

// Redimensionne une image choisie et la renvoie en data URL (photo carrée recadrée ou logo à proportions conservées).
function readImage(file: File, mode: "square" | "contain", size = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return reject(new Error("Choisissez une image JPG, PNG ou WebP."));
    if (file.size > 8 * 1024 * 1024) return reject(new Error("L’image doit faire moins de 8 Mo."));
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) { URL.revokeObjectURL(url); return reject(new Error("Impossible de traiter cette image.")); }
      if (mode === "square") {
        canvas.width = size; canvas.height = size;
        const side = Math.min(image.width, image.height);
        ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, size, size);
      } else {
        const ratio = Math.min(1, size / Math.max(image.width, image.height));
        canvas.width = Math.max(1, Math.round(image.width * ratio)); canvas.height = Math.max(1, Math.round(image.height * ratio));
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      }
      URL.revokeObjectURL(url);
      let out = mode === "square" ? canvas.toDataURL("image/jpeg", 0.82) : canvas.toDataURL("image/png");
      if (out.length > 280000) out = canvas.toDataURL("image/jpeg", 0.8);
      if (out.length > 290000) return reject(new Error("L’image est trop lourde. Choisissez-en une plus simple."));
      resolve(out);
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Impossible de lire cette image.")); };
    image.src = url;
  });
}

function MyProfileForm({ data, submit, busy, close, online }: FormProps) {
  const [photo, setPhoto] = useState<string | null | undefined>(undefined); // undefined = inchangée, null = supprimée
  const [photoError, setPhotoError] = useState("");
  const [pwError, setPwError] = useState("");
  const shownPhoto = photo === undefined ? data.user.photo : photo;
  return (
    <>
      <form onSubmit={e => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        void submit("profile", { name: f.get("name"), login: f.get("login"), ...(photo !== undefined ? { photo } : {}) });
      }}>
        <p className="form-description">Vos informations de coach. Le numéro ou l’e-mail sert d’identifiant de connexion.</p>
        <div className="photo-upload">
          <Avatar member={{ name: data.user.name, photo: shownPhoto }} size="large" />
          <label className="small-button">
            <Camera size={15} />{shownPhoto ? "Changer la photo" : "Ajouter une photo"}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="visually-hidden" onChange={e => {
              const file = e.target.files?.[0];
              if (!file) return;
              readImage(file, "square").then(v => { setPhoto(v); setPhotoError(""); }).catch(err => setPhotoError(err.message));
            }} />
          </label>
          {shownPhoto && <button type="button" className="small-button" onClick={() => setPhoto(null)}><Trash2 size={14} />Retirer</button>}
        </div>
        {photoError && <p className="error-text">{photoError}</p>}
        <Field label="Nom et prénom *">
          <input name="name" defaultValue={data.user.name} required minLength={2} maxLength={100} autoComplete="name" />
        </Field>
        <Field label="Identifiant de connexion *" hint="Numéro de téléphone (ex. 01 97 00 00 00) ou adresse e-mail.">
          <input name="login" defaultValue={data.user.login} required minLength={3} maxLength={200} autoComplete="username" />
        </Field>
        <Footer busy={busy} disabled={!online} close={close} label="Enregistrer le profil" />
      </form>
      <form className="form-section" onSubmit={e => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        if (f.get("newPassword") !== f.get("confirmPassword")) { setPwError("Les deux nouveaux mots de passe ne sont pas identiques."); return; }
        setPwError("");
        void submit("change-password", { currentPassword: f.get("currentPassword"), newPassword: f.get("newPassword") });
      }}>
        <h3 className="form-section-title">Changer mon mot de passe</h3>
        <Field label="Mot de passe actuel *">
          <input name="currentPassword" type="password" required autoComplete="current-password" />
        </Field>
        <Field label="Nouveau mot de passe *" hint="Au moins 12 caractères.">
          <input name="newPassword" type="password" required minLength={12} maxLength={200} autoComplete="new-password" />
        </Field>
        <Field label="Confirmer le nouveau mot de passe *">
          <input name="confirmPassword" type="password" required minLength={12} maxLength={200} autoComplete="new-password" />
        </Field>
        {pwError && <p className="error-text">{pwError}</p>}
        <InfoNote>Vos autres appareils connectés seront déconnectés. Celui-ci reste ouvert.</InfoNote>
        <Footer busy={busy} disabled={!online} close={close} label="Changer le mot de passe" />
      </form>
    </>
  );
}

function GymForm({ data, submit, busy, close, online }: FormProps) {
  const [logo, setLogo] = useState<string | null | undefined>(undefined);
  const [logoError, setLogoError] = useState("");
  const shownLogo = logo === undefined ? data.workspace.logo : logo;
  return (
    <form onSubmit={e => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      void submit("workspace", { name: f.get("name"), phone: f.get("phone") || null, address: f.get("address") || null, ...(logo !== undefined ? { logo } : {}) });
    }}>
      <p className="form-description">Ces informations apparaissent sur les reçus, les rapports PDF et les messages WhatsApp.</p>
      <div className="photo-upload">
        <span className="logo-preview">
          {shownLogo ? <NextImage unoptimized width={80} height={80} src={shownLogo} alt="Logo de la salle" /> : <Dumbbell size={24} />}
        </span>
        <label className="small-button">
          <Camera size={15} />{shownLogo ? "Changer le logo" : "Ajouter un logo"}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="visually-hidden" onChange={e => {
            const file = e.target.files?.[0];
            if (!file) return;
            readImage(file, "contain").then(v => { setLogo(v); setLogoError(""); }).catch(err => setLogoError(err.message));
          }} />
        </label>
        {shownLogo && <button type="button" className="small-button" onClick={() => setLogo(null)}><Trash2 size={14} />Retirer</button>}
      </div>
      {logoError && <p className="error-text">{logoError}</p>}
      <Field label="Nom de la salle *">
        <input name="name" defaultValue={data.workspace.name} required minLength={2} maxLength={100} />
      </Field>
      <Field label="Téléphone de la salle" hint="Facultatif. Ex. +229 01 97 00 00 00">
        <input name="phone" type="tel" defaultValue={data.workspace.phone ?? ""} maxLength={24} autoComplete="tel" />
      </Field>
      <Field label="Adresse" hint="Facultatif. Ex. Quartier Baka, Djougou">
        <input name="address" defaultValue={data.workspace.address ?? ""} maxLength={200} />
      </Field>
      <Footer busy={busy} disabled={!online} close={close} label="Enregistrer la salle" />
    </form>
  );
}

function MessageForm({ data, submit, busy, close, online }: FormProps) {
  const [destination, setDestination] = useState("all");
  const [memberId, setMemberId] = useState("");
  return (
    <form onSubmit={e => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      void submit("messages", { memberId: destination === "all" ? null : memberId, text: f.get("text") });
    }}>
      <Field label="Destinataire">
        <select value={destination} onChange={e => setDestination(e.target.value)}>
          <option value="all">Tous les clients</option>
          <option value="member">Un client en particulier</option>
        </select>
      </Field>
      {destination === "member" && <MemberPicker data={data} value={memberId} onChange={setMemberId} />}
      <Field label="Votre message">
        <textarea name="text" required minLength={3} maxLength={2000} rows={5} placeholder="Un encouragement, une info d’horaire, un rappel…" />
      </Field>
      <InfoNote>Affiché dans l’espace client après synchronisation. Aucun SMS ni WhatsApp n’est envoyé automatiquement.</InfoNote>
      <Footer busy={busy} disabled={!online || (destination === "member" && !memberId)} close={close} label="Publier le message" />
    </form>
  );
}

function PriceForm({ data, modal, submit, busy, close, online }: FormProps) {
  const plan = data.plans.find(p => p.id === modal.id);
  return (
    <form onSubmit={e => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      void submit("plans", { id: modal.id, price: Number(f.get("price")) });
    }}>
      <h3>{plan?.name}</h3>
      <p className="form-description">Tarif actuel : {money(plan?.price ?? 0)} FCFA</p>
      <Field label="Nouveau tarif (FCFA)">
        <input name="price" type="number" required min="0" max="10000000" defaultValue={plan?.price} />
      </Field>
      <InfoNote>Les paiements précédents conservent leur montant d’origine.</InfoNote>
      <Footer busy={busy} disabled={!online} close={close} label="Mettre à jour le tarif" />
    </form>
  );
}

function Reminder({ data, modal, notify }: FormProps) {
  const member = data.members.find(m => m.id === modal.memberId);
  const sub = member ? currentSubscription(data, member.id) : undefined;
  const lastSub = member ? latestSubscription(data, member.id) : undefined;
  const expiresAt = sub?.endsAt ?? lastSub?.endsAt ?? null;
  const initialKind: ReminderKind = sub
    ? dayKey(sub.endsAt) === dayKey()
      ? "expires_today"
      : "expiring_soon"
    : lastSub
      ? "expired"
      : "general";

  const [kind, setKind] = useState<ReminderKind>(initialKind);
  const [phoneInput, setPhoneInput] = useState(member?.phone ?? "");
  const [text, setText] = useState(() =>
    member ? buildWhatsAppReminder({ memberName: member.name, gymName: data.workspace.name, kind: initialKind, expiresAt }) : "",
  );
  const [confirmed, setConfirmed] = useState(false);

  if (!member) return <EmptyState title="Client introuvable" />;

  const phoneInfo = normalizeWhatsAppPhone(phoneInput);
  const canSend = confirmed && phoneInfo.valid && text.trim().length >= 3;
  const waUrl = phoneInfo.valid ? buildWhatsAppUrl(phoneInfo.digits, text.trim()) : "#";

  const applyTemplate = (next: ReminderKind) => {
    setKind(next);
    setText(buildWhatsAppReminder({ memberName: member.name, gymName: data.workspace.name, kind: next, expiresAt }));
    setConfirmed(false);
  };

  return (
    <div className="wa-reminder">
      <div className="selected-member">
        <Avatar member={member} />
        <div>
          <strong>{member.name}</strong>
          <span>
            {sub
              ? `${sub.planName} · expire le ${fullDateLabel(sub.endsAt)}`
              : lastSub
                ? `${lastSub.planName} · expiré le ${fullDateLabel(lastSub.endsAt)}`
                : "Client à la séance"}
          </span>
        </div>
        <Badge tone={sub ? (daysLeft(sub.endsAt) <= 3 ? "orange" : "green") : lastSub ? "red" : "neutral"} dot>
          {sub ? (daysLeft(sub.endsAt) <= 3 ? "Bientôt expiré" : "Actif") : lastSub ? "Expiré" : "Séance"}
        </Badge>
      </div>

      <Field
        label="Numéro WhatsApp (avec indicatif international)"
        hint={
          phoneInfo.valid
            ? phoneInfo.assumedDefault
              ? `Indicatif Bénin (+229) ajouté automatiquement → ${phoneInfo.formatted}. Corrigez si le client utilise un autre pays.`
              : `Format international prêt pour WhatsApp : ${phoneInfo.formatted}`
            : "Numéro incomplet. Exemple : +229 01 97 12 34 56 ou +33 6 12 34 56 78."
        }
      >
        <input
          type="tel"
          value={phoneInput}
          onChange={e => {
            setPhoneInput(e.target.value);
            setConfirmed(false);
          }}
          placeholder="+229 01 97 00 00 00"
        />
      </Field>

      <div className="form-field">
        <div className="dialog-row-between">
          <span>Modèle de message</span>
          <button type="button" className="text-link" onClick={() => applyTemplate(kind)}>
            <RotateCcw size={13} />Réinitialiser
          </button>
        </div>
        <div className="wa-templates">
          <button type="button" className={kind === "expiring_soon" || kind === "expires_today" ? "selected" : ""} onClick={() => applyTemplate(sub && dayKey(sub.endsAt) === dayKey() ? "expires_today" : "expiring_soon")}>
            Avant expiration
          </button>
          <button type="button" className={kind === "expired" ? "selected" : ""} onClick={() => applyTemplate("expired")}>
            Déjà expiré
          </button>
          <button type="button" className={kind === "general" ? "selected" : ""} onClick={() => applyTemplate("general")}>
            Message simple
          </button>
        </div>
      </div>

      <Field label="Message à relire et modifier avant envoi">
        <textarea rows={6} value={text} onChange={e => setText(e.target.value)} maxLength={2000} />
      </Field>

      {!phoneInfo.valid && (
        <InfoNote warning>
          Le numéro saisi n’est pas un numéro international WhatsApp valide. Corrigez-le ci-dessus (ou modifiez la fiche du client).
        </InfoNote>
      )}

      <label className="checkbox-label confirmation-check">
        <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
        <span>J’ai relu le message et vérifié le numéro <strong>{phoneInfo.valid ? phoneInfo.formatted : "WhatsApp"}</strong> avant d’ouvrir WhatsApp.</span>
      </label>

      <div className="wa-actions">
        <a
          className={`button whatsapp-btn full-width ${!canSend ? "disabled-link" : ""}`}
          aria-disabled={!canSend}
          onClick={e => { if (!canSend) e.preventDefault(); }}
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          <MessageCircle size={18} />
          Ouvrir dans WhatsApp
          <ExternalLink size={15} />
        </a>
        <button
          type="button"
          className="button secondary full-width"
          onClick={() =>
            navigator.clipboard
              .writeText(text)
              .then(() => notify("Message copié dans le presse-papiers."))
              .catch(() => notify("Impossible de copier automatiquement.", "error"))
          }
        >
          <Copy size={15} />Copier le message
        </button>
      </div>

      <p className="footnote">
        Aucun message n’est envoyé automatiquement sans votre validation. WhatsApp s’ouvre avec ce texte prêt : il vous reste à appuyer sur « Envoyer ».
      </p>
    </div>
  );
}

function Install({ install }: { install: () => Promise<void> }) {
  return (
    <div className="install-content">
      <div className="install-logo"><NextImage unoptimized width={80} height={80} src="/logo.svg" alt="Logo Yirou Très Fort" /></div>
      <h3>Votre salle, toujours dans la poche.</h3>
      <p>Ajoutez Yirou Très Fort à votre écran d’accueil, sans passer par le Play Store ou l’App Store.</p>
      <button className="button primary full-width" onClick={() => void install()}>
        <Download size={17} />Installer sur cet appareil
      </button>
      <div className="install-step"><Smartphone size={23} /><div><h4>Android · Chrome / Edge</h4><p>Appuyez sur le bouton ci-dessus ou ouvrez le menu ⋮ puis « Installer l’application ».</p></div></div>
      <div className="install-step"><Smartphone size={23} /><div><h4>iPhone et iPad · Safari</h4><p>Ouvrez ce lien dans Safari, touchez Partager, puis « Sur l’écran d’accueil ».</p></div></div>
      <div className="install-step"><Monitor size={23} /><div><h4>Ordinateur · Chrome / Edge / Safari</h4><p>Cliquez sur l’icône d’installation dans la barre d’adresse (ou Fichier → Ajouter au Dock sur Mac).</p></div></div>
      <InfoNote>Connectez-vous une première fois avec Internet pour synchroniser vos données avant de passer hors ligne.</InfoNote>
    </div>
  );
}

function Help() {
  return (
    <div className="help-content">
      <p className="form-description">Une application conçue pour le quotidien de la salle Yirou Très Fort, au Bénin.</p>
      <details open><summary>Comment fonctionne le mode hors ligne ?</summary><p>Après une première synchronisation avec Internet, les dossiers autorisés sont enregistrés localement dans IndexedDB. Les API privées ne sont jamais stockées dans le cache général du Service Worker.</p></details>
      <details><summary>Que peut faire le coach sans Internet ?</summary><p>Consulter les clients, abonnements et derniers paiements synchronisés, et enregistrer temporairement les présences des abonnés. Elles sont envoyées automatiquement au retour de la connexion. Les paiements nécessitent toujours Internet.</p></details>
      <details><summary>Comment relancer un client sur WhatsApp ?</summary><p>Ouvrez sa fiche (ou la liste des relances) et touchez « Relancer sur WhatsApp ». Le message est préparé automatiquement avec son prénom et sa date d’expiration. Relisez, modifiez si besoin, cochez la confirmation puis ouvrez WhatsApp.</p></details>
      <details><summary>Comment activer un espace client ?</summary><p>Ouvrez la fiche du client puis touchez « Activer son espace client ». Envoyez-lui son lien unique (valable 48 h) : il choisit lui-même son mot de passe.</p></details>
      <details><summary>Appareil partagé et déconnexion</summary><p>La déconnexion efface les données personnelles stockées localement sur cet appareil.</p></details>
    </div>
  );
}

function Notifications({ data, open }: FormProps) {
  const reminders = renewalAlerts(data).map(x => ({ m: x.member, sub: x.subscription, expiredToday: x.expiredToday }));
  return (
    <div className="notification-list">
      {reminders.map(({ m, sub, expiredToday }) => (
        <button key={m.id} onClick={() => open({ type: data.user.role === "admin" ? "reminder" : "profile", memberId: m.id })}>
          <span className="activity-icon orange"><Clock3 size={18} /></span>
          <div>
            <strong>{m.name}</strong>
            <p>Abonnement {sub.planName} : {expiredToday ? "expire aujourd’hui." : `expire dans ${daysLeft(sub.endsAt)} jour(s).`}</p>
          </div>
          <ArrowRight size={16} />
        </button>
      ))}
      {data.messages.slice(0, 4).map(m => (
        <article key={m.id}>
          <span className="activity-icon blue"><MessageCircle size={18} /></span>
          <div><strong>Le mot du coach</strong><p>{m.text}</p><small>{dateLabel(m.createdAt)}</small></div>
        </article>
      ))}
      {!reminders.length && !data.messages.length && (
        <EmptyState title="Tout est à jour" description="Les rappels d’expiration et messages apparaîtront ici." />
      )}
    </div>
  );
}
