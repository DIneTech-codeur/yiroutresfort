"use client";
import NextImage from "next/image";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  Dumbbell, X, ArrowUpRight, ArrowRight, ShieldCheck, CheckCircle2, AlertTriangle, LoaderCircle,
} from "lucide-react";
import { currentSubscription, hasRecentVisit, type Snapshot } from "@/lib/domain";
import {
  allPending, api, clearLocal, loadSnapshot, removePending, RequestError,
  savePending, saveSnapshot, serverAvailable, type PendingVisit,
} from "@/lib/offline";
import CoachSpace from "./coach-space";
import MemberSpace from "./member-space";
import { type ModalState } from "./ui";
import Dialogs, { type ActionResult } from "./dialogs";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
type AuthMode = "login" | "activate" | "setup";

export default function GymApp() {
  const [data, setData] = useState<Snapshot | null>(null);
  const dataRef = useRef<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [initialError, setInitialError] = useState("");
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const syncRef = useRef(false);
  const [modal, setModal] = useState<ModalState | null>(null);
  const [pending, setPending] = useState<PendingVisit[]>([]);
  const [toast, setToast] = useState<{ message: string; kind: "success" | "error" } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const activationToken = useRef("");
  const installEvent = useRef<InstallEvent | null>(null);
  const initialized = useRef(false);
  const storageWarned = useRef(false);

  const notify = useCallback((message: string, kind: "success" | "error" = "success") => {
    setToast({ message, kind });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 5500);
  }, []);

  const open = useCallback((value: ModalState) => setModal(value), []);
  const close = useCallback(() => setModal(null), []);

  const accept = useCallback(async (fresh: Snapshot) => {
    const previous = dataRef.current;
    if (previous && previous.user.id !== fresh.user.id) await clearLocal();
    dataRef.current = fresh;
    setData(fresh);
    setOnline(true);
    setInitialError("");
    try {
      await saveSnapshot(fresh);
      const queue = await allPending();
      setPending(queue.filter(q => q.userId === fresh.user.id));
    } catch {
      if (!storageWarned.current) {
        notify("Le stockage local n’est pas disponible. Le mode hors ligne ne peut pas être garanti sur ce navigateur.", "error");
        storageWarned.current = true;
      }
    }
  }, [notify]);

  const synchronize = useCallback(async (manual = false) => {
    if (syncRef.current) return;
    syncRef.current = true;
    setSyncing(true);
    try {
      await serverAvailable();
      let fresh = await api<Snapshot>("data");
      if (dataRef.current && dataRef.current.user.id !== fresh.user.id) await clearLocal();
      const queue = (await allPending().catch(() => [])).filter(q => q.userId === fresh.user.id);
      let conflicts = 0;
      let syncedCount = 0;
      for (const item of queue) {
        try {
          await api("visits", { operationId: item.id, memberId: item.memberId, occurredAt: item.occurredAt });
          await removePending(item.id);
          syncedCount++;
        } catch (e) {
          if (e instanceof RequestError && e.status !== 401) {
            await savePending({ ...item, error: e.message });
            conflicts++;
          } else {
            throw e;
          }
        }
      }
      if (queue.length) fresh = await api<Snapshot>("data");
      await accept(fresh);
      if (manual) {
        notify(
          conflicts
            ? `${conflicts} présence(s) à vérifier. Ouvrez la synchronisation.`
            : syncedCount
              ? `${syncedCount} présence(s) synchronisée(s) avec succès.`
              : "Toutes vos données sont à jour.",
          conflicts ? "error" : "success",
        );
      } else if (syncedCount > 0) {
        notify(`${syncedCount} présence(s) hors ligne synchronisée(s).`);
      }
    } catch (e) {
      if (e instanceof RequestError && e.status === 401) {
        await clearLocal().catch(() => {});
        dataRef.current = null;
        setData(null);
        setPending([]);
        localStorage.setItem("ytf-signed-out", "1");
        setInitialError("Votre session a expiré. Connectez-vous à nouveau.");
      } else {
        setOnline(false);
        if (manual) notify("Serveur inaccessible. Vos dernières données restent disponibles hors ligne.", "error");
      }
    } finally {
      syncRef.current = false;
      setSyncing(false);
    }
  }, [accept, notify]);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    async function start() {
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker
          .register("/sw.js")
          .catch(() => notify("L’installation hors ligne n’a pas abouti. Réessayez depuis un navigateur compatible en HTTPS.", "error"));
      }
      const params = new URLSearchParams(location.search);
      const token = params.get("activate");
      if (token) {
        activationToken.current = token;
        setAuthMode("activate");
        await clearLocal().catch(() => {});
        setLoading(false);
        return;
      }
      const forceLogin = params.has("login") || params.has("connexion") || params.has("test") || params.has("comptes");
      if (forceLogin) {
        await clearLocal().catch(() => {});
        try { await api("logout", {}); } catch { /* déjà déconnecté */ }
        localStorage.setItem("ytf-signed-out", "1");
        localStorage.removeItem("ytf-logout-pending");
        dataRef.current = null;
        setData(null);
        setAuthMode("login");
        setLoading(false);
        return;
      }
      if (localStorage.getItem("ytf-signed-out")) {
        if (localStorage.getItem("ytf-logout-pending")) {
          api("logout", {}).then(() => localStorage.removeItem("ytf-logout-pending")).catch(() => {});
        }
        setLoading(false);
        return;
      }
      const cached = await loadSnapshot().catch(() => undefined);
      if (cached) {
        dataRef.current = cached;
        setData(cached);
        setOnline(false);
        setLoading(false);
        setPending((await allPending().catch(() => [])).filter(q => q.userId === cached.user.id));
      }
      try {
        await serverAvailable();
        let fresh: Snapshot;
        try {
          fresh = await api<Snapshot>("data");
        } catch (e) {
          if (e instanceof RequestError && e.status === 401) {
            if (cached) {
              await clearLocal();
              dataRef.current = null;
              setData(null);
            }
            await api("demo", {});
            fresh = await api<Snapshot>("data");
          } else {
            throw e;
          }
        }
        await accept(fresh);
      } catch (e) {
        setOnline(false);
        if (!cached) setInitialError(e instanceof Error ? e.message : "Le serveur est momentanément indisponible.");
      } finally {
        setLoading(false);
      }
    }
    void start();
  }, [accept, notify]);

  useEffect(() => {
    const onlineListener = () => { if (dataRef.current) void synchronize(); };
    const offlineListener = () => setOnline(false);
    const visible = () => { if (document.visibilityState === "visible" && dataRef.current) void synchronize(); };
    const onInstall = (e: Event) => { e.preventDefault(); installEvent.current = e as InstallEvent; };
    const installed = () => { installEvent.current = null; notify("Yirou Très Fort a été ajouté à votre appareil."); };

    window.addEventListener("online", onlineListener);
    window.addEventListener("offline", offlineListener);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("beforeinstallprompt", onInstall);
    window.addEventListener("appinstalled", installed);
    const interval = setInterval(() => {
      if (dataRef.current && document.visibilityState === "visible") void synchronize();
    }, online ? 60000 : 15000);

    return () => {
      window.removeEventListener("online", onlineListener);
      window.removeEventListener("offline", offlineListener);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("beforeinstallprompt", onInstall);
      window.removeEventListener("appinstalled", installed);
      clearInterval(interval);
    };
  }, [synchronize, notify, online]);

  const install = async () => {
    if (installEvent.current) {
      await installEvent.current.prompt();
      await installEvent.current.userChoice;
      installEvent.current = null;
    } else {
      notify("Utilisez le menu de votre navigateur. Sur iPhone : Safari → Partager → Sur l’écran d’accueil.");
    }
    if (navigator.storage?.persist) void navigator.storage.persist();
  };

  const action = async (name: string, body: unknown): Promise<ActionResult> => {
    if (!data) throw new Error("Connectez-vous pour continuer.");
    const queueVisitOffline = async () => {
      const input = body as { operationId: string; memberId: string };
      if (data.user.role !== "admin") throw new Error("Action réservée au coach.");
      if (Date.now() - new Date(data.syncedAt).getTime() > 86400000) {
        throw new Error("Les données ont plus de 24 heures. Reconnectez-vous avant d’enregistrer une présence.");
      }
      const member = data.members.find(m => m.id === input.memberId && m.status === "active");
      if (!member) throw new Error("Ce client est introuvable ou désactivé.");
      if (!currentSubscription(data, member.id)) {
        throw new Error("Aucun abonnement actif connu. Enregistrez une séance payante en ligne.");
      }
      const existingQueue = (await allPending()).filter(v => v.userId === data.user.id);
      if (existingQueue.some(v => v.id === input.operationId)) return { queued: true };
      const recent = hasRecentVisit(data.visits, existingQueue, member.id, Date.now());
      if (recent) {
        throw new Error("Une présence est déjà enregistrée pour ce client depuis moins de 15 minutes.");
      }
      await savePending({
        id: input.operationId,
        userId: data.user.id,
        memberId: input.memberId,
        occurredAt: new Date().toISOString(),
      });
      setPending((await allPending()).filter(v => v.userId === data.user.id));
      notify(`Présence de ${member.name} mise en attente. Synchronisation automatique au retour d’Internet.`);
      return { queued: true };
    };

    if (name === "visits" && !online) return queueVisitOffline();
    let result: ActionResult;
    try {
      result = await api<ActionResult>(name, body);
    } catch (e) {
      if (name === "visits" && !(e instanceof RequestError)) {
        setOnline(false);
        return queueVisitOffline();
      }
      throw e;
    }
    if (name !== "activation" && name !== "reset-access") await synchronize();
    const labels: Record<string, string> = {
      members: "La fiche client est enregistrée.",
      payments: "Paiement confirmé et droits d’accès mis à jour.",
      visits: "Présence enregistrée. Bonne séance !",
      equipment: "L’état de l’équipement est à jour.",
      progress: "Le suivi sportif a été ajouté.",
      expenses: "La dépense est enregistrée.",
      messages: "Votre message est publié dans l’espace client.",
      plans: "Le tarif a été mis à jour.",
      "payment-settings": "Les moyens de paiement ont été mis à jour.",
      "cancel-payment": "Paiement annulé. L’historique a été conservé.",
      activation: "Le lien d’activation est prêt à être partagé.",
      "reset-access": "Le lien de réinitialisation est prêt à être partagé.",
      profile: "Votre profil est à jour.",
      "change-password": "Mot de passe modifié. Vos autres appareils ont été déconnectés.",
      workspace: "Les informations de la salle sont à jour.",
    };
    notify(labels[name] ?? "Opération enregistrée.");
    return result;
  };

  const switchRole = async () => {
    if (!data?.workspace.demo) return;
    try {
      await clearLocal();
      await api("demo-role", { role: data.user.role === "admin" ? "member" : "admin" });
      dataRef.current = null;
      setData(null);
      setLoading(true);
      await synchronize();
      setModal(null);
      notify("Vous avez changé d’espace dans la démonstration.");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Le changement d’espace n’a pas abouti.", "error");
    } finally {
      setLoading(false);
    }
  };

  const signOut = async () => {
    if (
      pending.length &&
      !window.confirm("Des présences attendent une synchronisation. Se déconnecter les effacera de cet appareil. Continuer ?")
    ) {
      return;
    }
    try {
      await clearLocal();
    } catch {
      notify("Impossible d’effacer les données locales. Fermez le navigateur et effacez les données de ce site avant de partager l’appareil.", "error");
      return;
    }
    localStorage.setItem("ytf-signed-out", "1");
    try {
      await api("logout", {});
    } catch {
      localStorage.setItem("ytf-logout-pending", "1");
    }
    dataRef.current = null;
    setData(null);
    setPending([]);
    setModal(null);
    setAuthMode("login");
    setInitialError("");
    window.history.replaceState(null, "", "/");
  };

  const authenticate = async (kind: AuthMode | "demo", body: Record<string, unknown>) => {
    await clearLocal().catch(() => {});
    await api(kind, { ...body, ...(kind === "activate" ? { token: activationToken.current } : {}) });
    localStorage.removeItem("ytf-signed-out");
    localStorage.removeItem("ytf-logout-pending");
    const fresh = await api<Snapshot>("data");
    await accept(fresh);
    setModal(null);
    window.history.replaceState(null, "", "/");
  };

  const discardPending = async (id: string) => {
    if (!data) return;
    await removePending(id);
    setPending((await allPending()).filter(q => q.userId === data.user.id));
    notify("La présence locale a été retirée.");
  };

  if (loading) return <Loading />;
  if (!data) {
    return (
      <>
        <AuthView mode={authMode} changeMode={setAuthMode} authenticate={authenticate} initialError={initialError} />
        {toast && <Toast toast={toast} close={() => setToast(null)} />}
      </>
    );
  }

  return (
    <>
      {data.user.role === "member" ? (
        <MemberSpace
          data={data}
          open={open}
          online={online}
          syncing={syncing}
          onSync={() => synchronize(true)}
          onSignOut={signOut}
          onSwitchRole={data.workspace.demo ? () => void switchRole() : undefined}
        />
      ) : (
        <CoachSpace
          data={data}
          online={online}
          syncing={syncing}
          pending={pending}
          open={open}
          onSync={() => synchronize(true)}
          onAction={action}
          onDiscard={discardPending}
          onSignOut={signOut}
          onSwitchRole={data.workspace.demo ? () => void switchRole() : undefined}
          notify={notify}
        />
      )}

      {modal && (
        <Dialogs
          key={`${modal.type}-${modal.memberId ?? modal.id ?? "new"}-${modal.mode ?? "all"}`}
          modal={modal}
          data={data}
          online={online}
          open={open}
          close={close}
          action={action}
          notify={notify}
          sync={() => synchronize(true)}
          pending={pending}
          discard={discardPending}
          install={install}
        />
      )}
      {toast && <Toast toast={toast} close={() => setToast(null)} />}
    </>
  );
}

function Toast({ toast, close }: { toast: { message: string; kind: "success" | "error" }; close: () => void }) {
  return (
    <div className={`toast toast-${toast.kind}`} role="status" aria-live="polite">
      {toast.kind === "success" ? <CheckCircle2 size={20} /> : <AlertTriangle size={20} />}
      <span>{toast.message}</span>
      <button className="icon-button" onClick={close} aria-label="Fermer le message">
        <X size={16} />
      </button>
    </div>
  );
}

function Loading() {
  return (
    <div className="cc-loading">
      <div className="cc-loading-brand">
        <NextImage unoptimized width={80} height={80} src="/logo.svg" alt="" />
        <strong>YIROU<span>.</span></strong>
        <small>TRÈS FORT</small>
      </div>
      <div className="cc-loading-status">
        <LoaderCircle size={18} className="spin" />
        <span>Votre salle se prépare…</span>
      </div>
    </div>
  );
}

function AuthView({
  mode, changeMode, authenticate, initialError,
}: {
  mode: AuthMode;
  changeMode: (mode: AuthMode) => void;
  authenticate: (mode: AuthMode | "demo", body: Record<string, unknown>) => Promise<void>;
  initialError: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [demoOn, setDemoOn] = useState(false);
  useEffect(() => {
    fetch("/api/health", { cache: "no-store" })
      .then(r => r.json())
      .then(j => setDemoOn(Boolean(j?.demo)))
      .catch(() => setDemoOn(false));
  }, []);
  const testAccounts = [
    { key: "coach", label: "Coach", email: "coach@yirou.test" },
    { key: "koffi", label: "Client · Koffi (actif)", email: "koffi@yirou.test" },
    { key: "grace", label: "Client · Grâce", email: "grace@yirou.test" },
    { key: "bientot", label: "Client · Estelle (bientôt expiré)", email: "bientot@yirou.test" },
    { key: "expire", label: "Client · Koffi S. (expiré)", email: "expire@yirou.test" },
  ];
  const [loginValue, setLoginValue] = useState(() => {
    if (typeof window === "undefined") return "";
    const q = new URLSearchParams(window.location.search);
    const direct = q.get("email");
    if (direct) return direct;
    const which = (q.get("compte") || "").toLowerCase();
    const found = testAccounts.find(a => a.key === which || a.email.toLowerCase() === which);
    return found ? found.email : "";
  });
  const [showTestHelp] = useState(() => {
    if (typeof window === "undefined") return false;
    const q = new URLSearchParams(window.location.search);
    return q.has("test") || q.has("login") || q.has("comptes") || q.has("connexion");
  });

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const values = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await authenticate(mode, values);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Connexion impossible. Réessayez.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-screen">
      <section className="auth-visual">
        <div className="auth-image" />
        <div className="brand">
          <NextImage unoptimized width={80} height={80} src="/logo.svg" alt="" />
          <span>YIROU<small>TRÈS FORT</small></span>
        </div>
        <div className="auth-copy">
          <span className="hero-eyebrow">FORCE. DISCIPLINE. PROGRÈS.</span>
          <h1>La force du collectif.<br /><em>Le progrès de chacun.</em></h1>
          <p>Votre salle, votre communauté.<br />Toujours à portée de main.</p>
        </div>
        <span className="auth-visual-footer">PENSÉ POUR LE SPORT. CONÇU POUR LE BÉNIN.</span>
      </section>

      <section className="auth-form-section">
        <div className="auth-form-wrap">
          <span className="eyebrow">BIENVENUE CHEZ YIROU</span>
          <h2>
            {mode === "activate"
              ? "Votre aventure commence ici."
              : mode === "setup"
                ? "Créons votre espace coach."
                : "Content de vous retrouver."}
          </h2>
          <p>
            {mode === "activate"
              ? "Choisissez votre mot de passe. Votre coach ne le connaîtra jamais."
              : mode === "setup"
                ? "Une salle, un coach et une organisation qui avance."
                : "Connectez-vous à votre espace et gardez le rythme."}
          </p>
          {error && (
            <div className="form-error" role="alert">
              <AlertTriangle size={17} />
              <span>{error}</span>
            </div>
          )}
          <form onSubmit={submit}>
            {mode === "setup" && (
              <label className="form-field">
                <span>Votre nom</span>
                <input name="name" required minLength={2} autoComplete="name" />
              </label>
            )}
            {mode === "activate" ? (
              <p style={{ fontSize: "0.92rem", opacity: 0.85, margin: "0 0 14px", lineHeight: 1.5 }}>
                Votre identifiant de connexion sera le numéro de téléphone enregistré par votre coach.
              </p>
            ) : (
              <label className="form-field">
                <span>{mode === "setup" ? "Adresse e-mail" : "Numéro de téléphone ou e-mail"}</span>
                <input
                  name="login"
                  required
                  type={mode === "setup" ? "email" : "text"}
                  inputMode={mode === "setup" ? "email" : "text"}
                  autoComplete="username"
                  placeholder={mode === "setup" ? "vous@exemple.com" : "Ex : 01 97 00 00 00"}
                  value={loginValue}
                  onChange={e => setLoginValue(e.target.value)}
                />
              </label>
            )}
            {mode === "login" && showTestHelp && (
              <div className="test-accounts">
                <strong>Comptes de test</strong>
                <p>Choisissez un compte pour remplir l’identifiant, puis saisissez le mot de passe de test fourni.</p>
                <div>
                  {testAccounts.map(a => (
                    <button
                      key={a.key}
                      type="button"
                      className={loginValue.toLowerCase() === a.email ? "selected" : ""}
                      onClick={() => setLoginValue(a.email)}
                    >
                      <span>{a.label}</span>
                      <small>{a.email}</small>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <label className="form-field">
              <span>Mot de passe</span>
              <input
                name="password"
                required
                type="password"
                minLength={mode === "login" ? 1 : 12}
                maxLength={200}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                placeholder={mode === "login" ? "Votre mot de passe" : "12 caractères minimum"}
              />
            </label>
            {mode === "setup" && (
              <label className="form-field">
                <span>Clé de configuration du serveur</span>
                <input name="setupToken" type="password" required autoComplete="off" />
                <small>La variable SETUP_TOKEN doit être configurée par l’administrateur du déploiement.</small>
              </label>
            )}
            <button className="button primary full-width" disabled={busy}>
              {busy ? <LoaderCircle size={17} className="spin" /> : <ArrowRight size={17} />}
              {busy
                ? "Connexion en cours…"
                : mode === "activate"
                  ? "Activer mon compte"
                  : mode === "setup"
                    ? "Créer le compte coach"
                    : "Me connecter"}
            </button>
          </form>
          {mode === "login" && demoOn && (
            <>
              <div className="auth-divider"><span>ou découvrez Yirou</span></div>
              <button
                className="button secondary full-width"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError("");
                  try {
                    await authenticate("demo", {});
                  } catch (e) {
                    setError(e instanceof Error ? e.message : "Démonstration indisponible.");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Dumbbell size={17} />Explorer la démonstration<ArrowUpRight size={15} />
              </button>
              <p className="auth-demo-note">
                Un espace isolé avec des données fictives.<br />
                Aucun mot de passe public, aucune donnée réelle.
              </p>
            </>
          )}
          <button
            className="auth-switch"
            onClick={() => {
              changeMode(mode === "login" ? "setup" : "login");
              setError("");
            }}
          >
            {mode === "login" ? "Première installation ? Créer le compte coach" : "Déjà un compte ? Me connecter"}
          </button>
          <div className="auth-security">
            <ShieldCheck size={15} />Vos informations, dans votre espace personnel.
          </div>
        </div>
      </section>
    </div>
  );
}
