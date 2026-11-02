import { useEffect, useRef, useState } from "react";
import { PageHeader, Field, inputCls, btnPrimary } from "../components/app-ui";
import { ApiError, crearDataset, listarDatasets, type DatasetVersion } from "../lib/api";
import { formatDate } from "../lib/format";

export default function DatasetPage() {
  const [versions, setVersions] = useState<DatasetVersion[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("microplasticos");
  const [version, setVersion] = useState("");
  const [description, setDescription] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    listarDatasets()
      .then((rows) => {
        if (active) setVersions(rows);
      })
      .catch((reason) => {
        if (active) setError(reason instanceof ApiError ? reason.message : "No se pudieron cargar los datasets.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const pickFile = (files: FileList | null) => {
    setError("");
    setNotice("");
    const selected = files?.[0];
    if (!selected) return;
    if (!selected.name.toLowerCase().endsWith(".zip")) {
      setError("Selecciona un dataset ZIP con data.yaml, imágenes y etiquetas YOLO.");
      return;
    }
    if (selected.size > 250 * 1024 * 1024) {
      setError("El archivo supera el límite de 250 MB.");
      return;
    }
    setFile(selected);
  };

  const save = async () => {
    if (!file || !name.trim() || !version.trim()) {
      setError("Completa nombre, versión y selecciona el archivo ZIP.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const created = await crearDataset({ nombre: name.trim(), version: version.trim(), descripcion: description.trim(), archivo: file });
      setVersions((current) => [created, ...current]);
      setNotice(`Dataset ${created.nombre} ${created.version} registrado con ${created.total_imagenes} imágenes.`);
      setFile(null);
      setVersion("");
      setDescription("");
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : "No se pudo registrar el dataset.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader eyebrow="Administración" title="Gestión del" accent="dataset" description="Versiones reales de imágenes y anotaciones utilizadas para entrenar el modelo YOLO11 de detección." />

      <div className="overflow-x-auto border border-[var(--line-strong)]">
        <table className="w-full min-w-[620px] border-collapse text-left">
          <thead><tr className="border-b border-[var(--line-strong)]">{["Dataset", "Versión", "Imágenes", "Fecha", "Archivo"].map((heading) => <th key={heading} scope="col" className="px-5 py-4 font-mono-sci text-[10px] font-normal uppercase tracking-[0.18em] text-[var(--ink-soft)]">{heading}</th>)}</tr></thead>
          <tbody>
            {loading && <tr><td colSpan={5} className="px-5 py-10 text-center text-sm text-[var(--ink-soft)]">Consultando versiones…</td></tr>}
            {!loading && versions.length === 0 && <tr><td colSpan={5} className="px-5 py-10 text-center text-sm text-[var(--ink-soft)]">Aún no se han registrado datasets.</td></tr>}
            {versions.map((dataset) => (
              <tr key={dataset.id_dataset} className="border-b border-[var(--line)] last:border-b-0 hover:bg-[var(--paper-soft)]">
                <td className="px-5 py-4 text-sm">{dataset.nombre}</td>
                <td className="px-5 py-4 font-mono-sci text-[13px] text-[var(--petrol)]">{dataset.version}</td>
                <td className="px-5 py-4 font-mono-sci text-[12px]">{dataset.total_imagenes.toLocaleString("es-PE")}</td>
                <td className="px-5 py-4 font-mono-sci text-[12px] text-[var(--ink-soft)]">{formatDate(dataset.fecha_creacion)}</td>
                <td className="px-5 py-4">{dataset.archivo_url ? <a href={dataset.archivo_url} download className="link-sweep font-mono-sci text-[11px] uppercase">[Descargar]</a> : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-10 border border-[var(--line-strong)] p-6 md:p-8">
        <h2 className="font-display text-2xl">Registrar un dataset YOLO</h2>
        <p className="mt-2 text-sm text-[var(--ink-soft)]">El ZIP debe incluir data.yaml, imágenes y etiquetas. Se valida su estructura y se cuentan las imágenes antes de guardarlo.</p>
        <div className="mt-6 grid gap-5 sm:grid-cols-2">
          <Field label="Nombre" required><input value={name} onChange={(event) => setName(event.target.value)} className={inputCls} maxLength={80} /></Field>
          <Field label="Versión" required><input value={version} onChange={(event) => setVersion(event.target.value)} className={`${inputCls} font-mono-sci`} placeholder="v1.4" maxLength={20} /></Field>
        </div>
        <div className="mt-5"><Field label="Descripción"><textarea value={description} onChange={(event) => setDescription(event.target.value)} className={inputCls} rows={2} maxLength={300} /></Field></div>

        <div
          role="button"
          tabIndex={0}
          aria-label="Zona de carga del dataset"
          onClick={() => inputRef.current?.click()}
          onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); inputRef.current?.click(); } }}
          onDragOver={(event) => { event.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(event) => { event.preventDefault(); setDragOver(false); pickFile(event.dataTransfer.files); }}
          className={`mt-6 cursor-pointer border border-dashed px-6 py-12 text-center transition-colors ${dragOver ? "border-[var(--petrol)] bg-[var(--paper-soft)]" : "border-[var(--line-strong)] hover:bg-[var(--paper-soft)]"}`}
        >
          {file ? <><p className="font-display text-xl text-[var(--petrol)]">{file.name}</p><p className="mt-2 font-mono-sci text-[10px] uppercase tracking-[0.16em] text-[var(--ink-soft)]">{(file.size / 1024 / 1024).toFixed(2)} MB · listo para validar</p></> : <><p className="font-display text-xl">Arrastra el dataset ZIP aquí</p><p className="mt-2 text-sm text-[var(--ink-soft)]">o haz clic para seleccionarlo (máximo 250 MB)</p></>}
          <input ref={inputRef} type="file" accept=".zip,application/zip" className="hidden" onChange={(event) => pickFile(event.target.files)} />
        </div>

        {error && <p role="alert" className="mt-4 border-l-2 border-[var(--coral)] pl-3 text-sm text-[var(--coral)]">{error}</p>}
        {notice && <p role="status" className="mt-4 border-l-2 border-[var(--petrol)] pl-3 text-sm text-[var(--petrol)]">{notice}</p>}
        <div className="mt-6 flex justify-end"><button type="button" onClick={() => void save()} disabled={saving} className={btnPrimary}>{saving ? "Validando y guardando…" : "Guardar dataset"}</button></div>
      </div>
    </div>
  );
}
