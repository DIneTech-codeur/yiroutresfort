"use client";
import NextImage from "next/image";
import { useState, type ReactNode } from "react";
import { Search, X, Users, ChevronLeft, ChevronRight, ArrowUpRight, type LucideIcon } from "lucide-react";
import { initials, memberStatus, type Member, type Snapshot } from "@/lib/domain";
export type Page = "dashboard" | "members" | "subscriptions" | "payments" | "attendance" | "equipment" | "progress" | "messages" | "settings" | "member-home";
export type ModalState = { type: "member" | "profile" | "payment" | "visit" | "equipment" | "progress" | "expense" | "message" | "sync" | "help" | "install" | "notifications" | "payment-methods" | "price" | "receipt" | "cancel" | "reminder" | "search" | "my-profile" | "gym-settings"; memberId?: string; id?: string; tab?: string; mode?: "all" | "subscription" | "session" };
export type OpenModal = (modal: ModalState) => void;
export function Avatar({ member, size = "normal" }: { member: Pick<Member, "name" | "photo">; size?: "small" | "normal" | "large" }) {
  const color = member.name.charCodeAt(0) % 6;
  return <span className={`avatar avatar-${size} avatar-color-${color}`}><span>{initials(member.name)}</span>{member.photo && <NextImage unoptimized width={80} height={80} src={member.photo} alt="" loading="lazy" onError={e => { e.currentTarget.style.display = "none"; }} />}</span>;
}
export function Badge({ children, tone = "neutral", dot = false }: { children: ReactNode; tone?: string; dot?: boolean }) { return <span className={`badge badge-${tone}`}>{dot && <i />}{children}</span>; }
export function StatusBadge({ data, member }: { data: Snapshot; member: Member }) {
  const status = memberStatus(data, member); const labels = { active: "Actif", expired: "Expiré", session: "À la séance", inactive: "Désactivé" };
  return <Badge tone={status === "active" ? "green" : status === "expired" ? "red" : "neutral"} dot>{labels[status]}</Badge>;
}
export function EmptyState({ title = "Rien pour le moment", description = "Les informations apparaîtront ici dès leur enregistrement.", icon: Icon = Users, children }: { title?: string; description?: string; icon?: LucideIcon; children?: ReactNode }) {
  return <div className="empty-state"><span className="empty-icon"><Icon size={26} /></span><h3>{title}</h3><p>{description}</p>{children}</div>;
}
export function PageHeading({ eyebrow, title, description, children }: { eyebrow?: string; title: string; description: string; children?: ReactNode }) {
  return <div className="page-heading"><div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<h1>{title}</h1><p>{description}</p></div><div className="heading-actions">{children}</div></div>;
}
export function SearchInput({ value, onChange, placeholder = "Rechercher un membre…" }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  return <div className="search-input"><Search size={17} /><input aria-label={placeholder} placeholder={placeholder} value={value} onChange={e => onChange(e.target.value)} />{value && <button type="button" aria-label="Effacer la recherche" onClick={() => onChange("")}><X size={15} /></button>}</div>;
}
export function MemberPicker({ data, value, onChange }: { data: Snapshot; value: string; onChange: (id: string) => void }) {
  const [query, setQuery] = useState(""); const selected = data.members.find(m => m.id === value);
  const results = data.members.filter(m => m.status === "active" && `${m.name} ${m.phone} ${m.code} ${m.id}`.toLowerCase().includes(query.replace(/^YTF:/, "").toLowerCase())).slice(0, 8);
  return <div className="member-picker">{selected ? <div className="selected-member"><Avatar member={selected} /><div><strong>{selected.name}</strong><span>{selected.code} · {selected.phone}</span></div><button className="icon-button" type="button" aria-label="Choisir un autre membre" onClick={() => onChange("")}><X size={17} /></button></div> : <><SearchInput value={query} onChange={setQuery} placeholder="Nom, téléphone ou identifiant…" /><div className="picker-results">{results.map(m => <button type="button" key={m.id} onClick={() => onChange(m.id)}><Avatar member={m} size="small" /><span><strong>{m.name}</strong><small>{m.code}</small></span><StatusBadge data={data} member={m} /></button>)}{!results.length && <p className="muted small-text">Aucun membre trouvé.</p>}</div></>}</div>;
}
export function Pagination({ page, total, perPage = 12, onChange }: { page: number; total: number; perPage?: number; onChange: (n: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  return <div className="pagination"><span>{total ? `${(page - 1) * perPage + 1}–${Math.min(page * perPage, total)}` : "0"} sur {total} résultat{total !== 1 ? "s" : ""}</span><div><button className="icon-button" aria-label="Page précédente" disabled={page === 1} onClick={() => onChange(page - 1)}><ChevronLeft size={17} /></button><span>{page} / {pages}</span><button className="icon-button" aria-label="Page suivante" disabled={page >= pages} onClick={() => onChange(page + 1)}><ChevronRight size={17} /></button></div></div>;
}
export function MetricCard({ label, value, unit, icon: Icon, footer, tone = "orange" }: { label: string; value: string | number; unit?: string; icon: LucideIcon; footer: ReactNode; tone?: string }) {
  return <div className="metric-card"><div className="metric-top"><span>{label}</span><div className={`metric-icon ${tone}`}><Icon size={19} strokeWidth={1.8} /></div></div><div className="metric-value">{value}{unit && <small>{unit}</small>}</div><div className="metric-footer">{footer}</div></div>;
}
export function SectionHeader({ title, description, children }: { title: string; description?: string; children?: ReactNode }) { return <div className="section-header"><div><h2>{title}</h2>{description && <p>{description}</p>}</div>{children}</div>; }
export function TextLink({ children, onClick }: { children: ReactNode; onClick: () => void }) { return <button className="text-link" onClick={onClick}>{children}<ArrowUpRight size={15} /></button>; }
