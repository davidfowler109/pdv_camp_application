import {notFound, redirect} from "next/navigation";

import {isLocale} from "../../../lib/copy";

import {currentRole} from "../../../lib/session";

import {getDatabase} from "../../../lib/database";

import {StaffNav} from "../staff-nav";



export const dynamic = "force-dynamic";

export const metadata = {robots: {index: false, follow: false}};

export default async function Audit({params}: {params: Promise<{locale: string}>}) {

  const {locale} = await params;

  if (!isLocale(locale)) notFound();

  if (await currentRole() !== "leadership") redirect("/"+locale);

  const es = locale === "es";

  const db = await getDatabase();

  const {rows} = await db.query<{id: string; occurred_at: string; actor_kind: string; display_name: string | null; tenant_id: string | null; object_id: string | null; staff_role: string | null; table_name: string; record_id: string | null; operation: string}>(

    "SELECT id,occurred_at::text,actor_kind,display_name,tenant_id,object_id,staff_role,table_name,record_id,operation FROM individual_audit ORDER BY id DESC LIMIT 100");

  const operation = es ? {INSERT: "Creación", UPDATE: "Actualización", DELETE: "Eliminación"} : {INSERT: "Created", UPDATE: "Updated", DELETE: "Deleted"};

  return <main><StaffNav locale={locale} active="audit" />

    <h1>{es ? "Historial de cambios" : "Change history"}</h1>

    <p>{es ? "Últimos 100 cambios. La identidad proviene del inicio de sesión; los nombres escritos en los formularios se conservan como información adicional." : "Latest 100 changes. Identity comes from sign-in; names entered in forms remain supporting information."}</p>

    <div className="roster-scroll" tabIndex={0} role="region" aria-label={es ? "Historial de cambios" : "Change history"}><table><thead><tr>{(es ? ["Fecha (UTC)","Persona","Identidad","Función","Registro","Acción"] : ["Time (UTC)","Person","Identity","Role","Record","Action"]).map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>

      <tbody>{rows.map(row=><tr key={row.id}>

        <td>{new Date(row.occurred_at).toISOString()}</td>

        <td>{row.display_name || (row.actor_kind === "public" ? (es ? "Formulario público" : "Public form") : (es ? "Base de datos / mantenimiento" : "Database / maintenance"))}</td>

        <td>{row.object_id ? <><code>{row.tenant_id}</code><br/><code>{row.object_id}</code></> : "—"}</td>

        <td>{row.staff_role || "—"}</td><td>{row.table_name}{row.record_id ? " / "+row.record_id : ""}</td>

        <td>{operation[row.operation as keyof typeof operation] || row.operation}</td>

      </tr>)}</tbody></table></div>

    {!rows.length && <p>{es ? "Todavía no hay cambios registrados." : "No changes recorded yet."}</p>}

  </main>;

}

