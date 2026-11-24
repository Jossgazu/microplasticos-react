import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader, StatusBadge, Field, inputCls, btnPrimary, btnGhost } from "../components/app-ui";
import { actualizarUsuario, ApiError, crearUsuario, listarUsuarios, type Usuario } from "../lib/api";
import { useAuth } from "../auth/context";
import { Skeleton } from "../components/ui/skeleton";

type FormState = { name: string; username: string; email: string; role: string; password: string; active: boolean };
const EMPTY_FORM: FormState = { name: "", username: "", email: "", role: "INVESTIGADOR", password: "", active: true };

export default function UsuariosPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const usersQuery = useQuery({
    queryKey: ["usuarios", user?.id_usuario],
    queryFn: listarUsuarios,
    enabled: Boolean(user?.id_usuario),
  });
  const users = usersQuery.data || [];
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [editing, setEditing] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [filterRol, setFilterRol] = useState("todos");
  const [filterEstado, setFilterEstado] = useState("todos");
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const loading = usersQuery.isPending;

  const filtered = users.filter((user) => {
    if (filterRol !== "todos" && user.rol !== filterRol) return false;
    if (filterEstado === "activo" && !user.activo) return false;
    if (filterEstado === "inactivo" && user.activo) return false;
    if (search && !`${user.nombre_completo} ${user.username} ${user.email}`.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const startEdit = (user: Usuario) => {
    setEditing(user.id_usuario);
    setForm({ name: user.nombre_completo, username: user.username, email: user.email, role: user.rol, password: "", active: user.activo });
    setError("");
    setNotice("");
  };

  const reset = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setError("");
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (form.name.trim().length < 2) return setError("Ingresa el nombre completo.");
    if (!editing && !/^[a-z0-9._-]{3,}$/i.test(form.username.trim())) return setError("Usuario inválido: mínimo 3 caracteres, sin espacios.");
    if (!editing && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) return setError("Ingresa un correo válido.");
    if (!editing && form.password.length < 8) return setError("La contraseña temporal debe tener al menos 8 caracteres.");
    setSaving(true);
    setError("");
    try {
      if (editing) {
        const updated = await actualizarUsuario(editing, { nombre_completo: form.name, rol: form.role, activo: form.active });
        setNotice(`Usuario ${updated.username} actualizado.`);
      } else {
        const created = await crearUsuario({ nombre_completo: form.name, username: form.username.trim(), email: form.email.trim(), password: form.password, rol: form.role, activo: form.active });
        setNotice(`Usuario ${created.username} creado.`);
      }
      reset();
      void queryClient.invalidateQueries({ queryKey: ["usuarios", user?.id_usuario] });
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "No se pudo guardar el usuario.");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (user: Usuario) => {
    setError("");
    try {
      await actualizarUsuario(user.id_usuario, { nombre_completo: user.nombre_completo, rol: user.rol, activo: !user.activo });
      void queryClient.invalidateQueries({ queryKey: ["usuarios"] });
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "No se pudo cambiar el estado.");
    }
  };

  return (
    <div>
      <PageHeader eyebrow="Administración" title="Gestión de" accent="usuarios" description="Alta, edición y activación de cuentas del equipo de investigación." actions={<button type="button" onClick={reset} className={btnPrimary}>+ Nuevo</button>} />

      <div className="flex flex-wrap items-end gap-4 border border-[var(--line-strong)] p-5">
        <label className="block min-w-44 flex-1"><span className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">Buscar</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nombre, usuario o correo…" className={`${inputCls} mt-2`} /></label>
        <label className="block"><span className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">Rol</span><select value={filterRol} onChange={(event) => setFilterRol(event.target.value)} className={`${inputCls} mt-2 w-44 cursor-pointer`}><option value="todos">Todos</option><option value="INVESTIGADOR">Investigador</option><option value="ADMINISTRADOR">Administrador</option><option value="INVITADO">Invitado</option></select></label>
        <label className="block"><span className="font-mono-sci text-[10px] uppercase tracking-[0.2em] text-[var(--ink-soft)]">Estado</span><select value={filterEstado} onChange={(event) => setFilterEstado(event.target.value)} className={`${inputCls} mt-2 w-40 cursor-pointer`}><option value="todos">Todos</option><option value="activo">Activo</option><option value="inactivo">Inactivo</option></select></label>
      </div>

      {error && <p role="alert" className="mt-5 border-l-2 border-[var(--coral)] pl-3 text-sm text-[var(--coral)]">{error}</p>}
      <div className="mt-8 overflow-x-auto border border-[var(--line-strong)]">
        <table className="w-full min-w-[680px] border-collapse text-left">
          <thead><tr className="border-b border-[var(--line-strong)]">{["Usuario", "Nombre", "Rol", "Estado", "Acción"].map((heading) => <th key={heading} scope="col" className="px-5 py-4 font-mono-sci text-[10px] font-normal uppercase tracking-[0.18em] text-[var(--ink-soft)]">{heading}</th>)}</tr></thead>
          <tbody>
            {loading && <tr><td colSpan={5} className="p-5"><div role="status" aria-busy="true"><span className="sr-only">Consultando cuentas…</span><div aria-hidden="true" className="space-y-4">{[0,1,2,3].map(row => <div key={row} className="grid grid-cols-5 gap-4">{[0,1,2,3,4].map(col => <Skeleton key={col} className="h-6 rounded-sm bg-[var(--line)] motion-reduce:animate-none" />)}</div>)}</div></div></td></tr>}
            {!loading && filtered.length === 0 && <tr><td colSpan={5} className="px-5 py-10 text-center text-sm text-[var(--ink-soft)]">No hay usuarios que coincidan con los filtros.</td></tr>}
            {!loading && filtered.map((user) => (
              <tr key={user.id_usuario} className="border-b border-[var(--line)] transition-colors last:border-b-0 hover:bg-[var(--paper-soft)]">
                <td className="px-5 py-4"><p className="font-mono-sci text-[13px] text-[var(--petrol)]">{user.username}</p><p className="text-xs text-[var(--ink-soft)]">{user.email}</p></td>
                <td className="px-5 py-4 text-sm">{user.nombre_completo}</td>
                <td className="px-5 py-4 text-sm">{user.rol}</td>
                <td className="px-5 py-4"><StatusBadge status={user.activo ? "Activo" : "Inactivo"} /></td>
                <td className="px-5 py-4"><div className="flex gap-4"><button type="button" onClick={() => startEdit(user)} className="link-sweep min-h-11 cursor-pointer font-mono-sci text-[11px] uppercase md:min-h-0">[Editar]</button><button type="button" onClick={() => void toggleActive(user)} className="link-sweep min-h-11 cursor-pointer font-mono-sci text-[11px] uppercase text-[var(--ink-soft)] md:min-h-0">{user.activo ? "[Desactivar]" : "[Reactivar]"}</button></div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form onSubmit={save} noValidate className="mt-10 border border-[var(--line-strong)] p-6 md:p-8">
        <h2 className="font-display text-2xl">{editing ? "Editar usuario" : "Nuevo usuario"}</h2>
        <div className="mt-6 grid gap-6 sm:grid-cols-2">
          <Field label="Nombre completo" required><input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className={inputCls} placeholder="Ej. M. Quispe" /></Field>
          <Field label="Usuario" required><input value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} className={`${inputCls} font-mono-sci`} placeholder="mquispe" disabled={Boolean(editing)} /></Field>
          <Field label="Correo" required><input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className={inputCls} placeholder="investigador@ucsm.edu.pe" disabled={Boolean(editing)} /></Field>
          <Field label="Rol" required><select value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })} className={`${inputCls} cursor-pointer`}><option value="INVESTIGADOR">Investigador</option><option value="ADMINISTRADOR">Administrador</option><option value="INVITADO">Invitado</option></select></Field>
        </div>
        <div className="mt-6 flex flex-wrap items-end gap-6">
          {!editing && <Field label="Contraseña temporal" required hint="Mínimo 8 caracteres; se valida en Django."><input type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} className={`${inputCls} w-56`} placeholder="••••••••" /></Field>}
          <label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" checked={form.active} onChange={(event) => setForm({ ...form, active: event.target.checked })} className="h-4 w-4 cursor-pointer accent-[#0c5f54]" /><span className="font-mono-sci text-[11px] uppercase tracking-[0.16em]">Cuenta activa</span></label>
        </div>
        {notice && <p role="status" className="mt-5 border-l-2 border-[var(--petrol)] pl-3 text-sm text-[var(--petrol)]">{notice}</p>}
        <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><button type="button" onClick={reset} className={btnGhost} disabled={saving}>Cancelar</button><button type="submit" className={btnPrimary} disabled={saving}>{saving ? "Guardando…" : editing ? "Guardar cambios" : "Crear cuenta"}</button></div>
      </form>
    </div>
  );
}
