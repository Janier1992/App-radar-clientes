import React, { useEffect, useState } from 'react';
import { ExternalLink, FileText, Loader2, Search, X } from 'lucide-react';
import { BusinessLead } from '../../types';
import { searchGooglePlaces } from '../../services/googlePlacesClient';
import { useOutreach } from '../../services/outreachContext';
import { MAX_COMPETITORS, buildDiagnosis, comparableBusinesses, zoneOf } from '../../services/reputationDiagnosis';

const field =
  'w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-hidden';

/** Prepara el diagnóstico: busca negocios comparables, anota lo que se revisa a mano y genera el PDF. */
export const ReputationDiagnosisModal: React.FC<{
  lead: BusinessLead;
  apiKey?: string;
  onPlacesCall?: () => void;
  onGenerated?: () => void;
  onClose: () => void;
}> = ({ lead, apiKey, onPlacesCall, onGenerated, onClose }) => {
  const { seller, settings } = useOutreach();
  const [zone, setZone] = useState(zoneOf(lead));
  const [niche, setNiche] = useState(lead.primaryTypeDisplayName || '');
  // Los comparables viven solo en esta ventana: no se guardan en el navegador.
  const [options, setOptions] = useState<BusinessLead[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [searchedZone, setSearchedZone] = useState('');
  const reviewed = Math.min(10, lead.userRatingCount ?? 0);
  const [unanswered, setUnanswered] = useState('');
  const [oldPhotos, setOldPhotos] = useState(false);
  const [incompleteInfo, setIncompleteInfo] = useState(false);
  const [busy, setBusy] = useState<'search' | 'pdf' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const search = async () => {
    if (!zone.trim() || !niche.trim()) return setError('Escribe el tipo de negocio y la zona.');
    setBusy('search');
    setError('');
    try {
      onPlacesCall?.();
      const found = comparableBusinesses(lead, await searchGooglePlaces(zone, niche, apiKey || '')).slice(0, 10);
      setOptions(found);
      setPicked(found.slice(0, MAX_COMPETITORS).map((c) => c.id));
      setSearchedZone(zone.trim());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo consultar Google. Inténtalo de nuevo.');
    } finally {
      setBusy(null);
    }
  };

  const toggle = (id: string) =>
    setPicked((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : prev.length < MAX_COMPETITORS ? [...prev, id] : prev));

  const generate = async () => {
    setBusy('pdf');
    setError('');
    try {
      const competitors = (options ?? []).filter((c) => picked.includes(c.id));
      const n = unanswered.trim() === '' ? undefined : Math.min(reviewed, Number(unanswered) || 0);
      const diagnosis = buildDiagnosis(lead, competitors, { unanswered: n, reviewed, oldPhotos, incompleteInfo });
      const { exportReputationPdf } = await import('../../services/reputationPdf');
      await exportReputationPdf({ lead, competitors, diagnosis, zone: searchedZone, seller, settings });
      onGenerated?.();
      onClose();
    } catch (err) {
      console.warn('No se pudo generar el diagnóstico:', err);
      setError('No se pudo generar el PDF. Inténtalo de nuevo.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-slate-950/80 backdrop-blur-xs p-0 sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Diagnóstico de reputación de ${lead.name}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl p-5 space-y-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-100">Diagnóstico de reputación</h3>
            <p className="text-xs text-slate-400 truncate">{lead.name}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold text-slate-200 mb-1">Negocios para comparar</legend>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[11px] text-slate-400">Tipo de negocio</span>
              <input className={field} value={niche} onChange={(e) => setNiche(e.target.value)} placeholder="peluquerías" />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-slate-400">Zona</span>
              <input className={field} value={zone} onChange={(e) => setZone(e.target.value)} placeholder="Laureles, Medellín" />
            </label>
          </div>
          <button
            type="button"
            onClick={search}
            disabled={busy !== null || !apiKey}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
          >
            {busy === 'search' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            {options ? 'Buscar otra vez' : 'Buscar en Google'}
          </button>
          <p className="text-[11px] text-slate-500">{apiKey ? 'Usa una consulta de tu cuota de Google Places.' : 'Falta la clave de Google Maps en Ajustes.'}</p>
          {options && options.length === 0 && (
            <p className="text-xs text-amber-300">No aparecieron negocios comparables. Prueba con una zona más amplia o con otro tipo de negocio.</p>
          )}
          {options && options.length > 0 && (
            <div className="space-y-1">
              <p className="text-[11px] text-slate-400">Elige hasta {MAX_COMPETITORS}. Deja solo los que de verdad se parezcan.</p>
              {options.map((c) => (
                <label key={c.id} className="flex items-start gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={picked.includes(c.id)}
                    disabled={!picked.includes(c.id) && picked.length >= MAX_COMPETITORS}
                    onChange={() => toggle(c.id)}
                  />
                  <span className="min-w-0 break-words">
                    {c.name} <span className="text-slate-400">({c.rating?.toFixed(1)}, {c.userRatingCount} reseñas)</span>
                  </span>
                </label>
              ))}
              <p className="text-[11px] text-slate-500">Datos de Google Maps.</p>
            </div>
          )}
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="text-xs font-semibold text-slate-200 mb-1">Revísalo tú en Google Maps (opcional)</legend>
          {lead.googleMapsUri && (
            <a href={lead.googleMapsUri} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-sky-300 hover:underline">
              Abrir su ficha <ExternalLink className="w-3 h-3" />
            </a>
          )}
          {reviewed > 0 && (
            <label className="block space-y-1">
              <span className="text-[11px] text-slate-400">
                {reviewed === 1 ? '¿Su única reseña está sin respuesta? Escribe 1 o 0' : `De sus últimas ${reviewed} reseñas, ¿cuántas están sin respuesta?`}
              </span>
              <input
                inputMode="numeric"
                className={field}
                value={unanswered}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '');
                  setUnanswered(digits === '' ? '' : String(Math.min(reviewed, Number(digits))));
                }}
                placeholder="Vacío si no lo revisaste"
              />
            </label>
          )}
          <label className="flex items-start gap-2 text-xs text-slate-200 cursor-pointer">
            <input type="checkbox" className="mt-0.5" checked={oldPhotos} onChange={(e) => setOldPhotos(e.target.checked)} />
            Tiene pocas fotos o son antiguas
          </label>
          <label className="flex items-start gap-2 text-xs text-slate-200 cursor-pointer">
            <input type="checkbox" className="mt-0.5" checked={incompleteInfo} onChange={(e) => setIncompleteInfo(e.target.checked)} />
            Le falta información (horario, servicios, enlace o descripción)
          </label>
        </fieldset>

        {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}

        <button
          type="button"
          onClick={generate}
          disabled={busy !== null || picked.length === 0}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
        >
          {busy === 'pdf' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
          {busy === 'pdf' ? 'Generando…' : 'Generar diagnóstico'}
        </button>
        {picked.length === 0 && <p className="text-[11px] text-slate-500 text-center">Busca y elige al menos un negocio para comparar.</p>}
      </div>
    </div>
  );
};
