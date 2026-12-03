import { useState, useEffect, useRef } from 'react';
import {
  importFile, importDatabase, importMongodb, importSupabase, importRest,
  getCatalogueJson, getCatalogueHistory, clearCatalogue, previewFile, getSupabaseConfig, analyzeSupabase
} from '../api/catalogueApi';
import {
  Package, Upload, Database, Globe, FileSpreadsheet,
  CheckCircle2, AlertCircle, ChevronRight, RefreshCw,
  Layers, History, Search, Tag, DollarSign, Info,
  Server, Zap, ArrowRight, Eye, XCircle, Loader2,
  Link2, Table, BarChart3, Clock, TrendingUp, Trash2,
} from 'lucide-react';

// ─────────────────────────── helpers ────────────────────────────────────────
function parseXmlProducts(xml) {
  if (!xml) return [];
  try {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    return Array.from(doc.querySelectorAll('product')).map(n => ({
      id: n.getAttribute('id') || 'N/A',
      currency: n.getAttribute('currency') || 'TND',
      name: n.querySelector('name')?.textContent || 'Sans nom',
      category: n.querySelector('category')?.textContent || 'Général',
      description: n.querySelector('description')?.textContent || '',
      price: n.querySelector('price')?.textContent || '0.00',
      discountedPrice: n.querySelector('discountedPrice')?.textContent || null,
      stock: n.querySelector('stock')?.textContent || '0',
      url: n.querySelector('url')?.textContent || null,
      imageUrl: n.querySelector('imageUrl')?.textContent || n.querySelector('image')?.textContent || n.querySelector('photo')?.textContent || null,
    }));
  } catch { return []; }
}

function Badge({ children, color = '#38bdf8', bg = 'rgba(56,189,248,0.1)' }) {
  return (
    <span style={{
      fontSize: '10px', fontWeight: 700, color, background: bg,
      border: `1px solid ${color}40`, padding: '2px 8px', borderRadius: '20px',
      letterSpacing: '0.3px', whiteSpace: 'nowrap',
    }}>{children}</span>
  );
}

function StatusAlert({ status }) {
  if (!status) return null;
  const ok = status.type === 'success';
  return (
    <div style={{
      padding: '12px 16px', borderRadius: '10px',
      display: 'flex', alignItems: 'flex-start', gap: '10px',
      background: ok ? 'rgba(16,185,129,0.1)' : 'rgba(244,63,94,0.1)',
      border: `1px solid ${ok ? 'rgba(16,185,129,0.3)' : 'rgba(244,63,94,0.3)'}`,
      color: ok ? '#34d399' : '#fb7185', fontSize: '13px',
    }}>
      {ok ? <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
           : <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '1px' }} />}
      <span>{status.message}</span>
    </div>
  );
}

function FieldRow({ label, value, onChange, placeholder, type = 'text', hint }) {
  return (
    <div>
      <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#94a3b8', marginBottom: '5px' }}>
        {label}
      </label>
      <input
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        style={{
          width: '100%', padding: '10px 13px', borderRadius: '9px',
          background: '#0d1526', border: '1px solid rgba(255,255,255,0.1)',
          color: '#f1f5f9', fontSize: '13px', outline: 'none', boxSizing: 'border-box',
        }}
      />
      {hint && <div style={{ fontSize: '11px', color: '#475569', marginTop: '4px' }}>{hint}</div>}
    </div>
  );
}

// ─────────────────────────── SOURCE TABS ────────────────────────────────────
const SOURCES = [
  { id: 'file',      label: 'Fichier',                          icon: FileSpreadsheet, color: '#34d399', desc: 'Importer un catalogue' },
  { id: 'mongodb',   label: 'MongoDB',                          icon: Database,        color: '#10b981', desc: 'Relier un espace' },
  { id: 'supabase',  label: 'Supabase',                         icon: Zap,             color: '#818cf8', desc: 'Relier un espace' },
  { id: 'database',  label: 'Base de données',                  icon: Server,          color: '#38bdf8', desc: 'Connexion avancée' },
  { id: 'rest',      label: 'Autre service',                    icon: Globe,           color: '#f59e0b', desc: 'Relier un service' },
];

const FIELD_LABELS = {
  id: 'Référence produit *', name: 'Nom du produit *', category: 'Catégorie *',
  price: 'Prix *', currency: 'Devise *', stock: 'Stock *',
  discountedPrice: 'Prix soldé', description: 'Description', url: 'Lien du produit',
};
const REQUIRED_FIELDS = ['id', 'name', 'category', 'price', 'currency', 'stock'];

// ════════════════════════════════════════════════════════════════════════════
export default function CataloguePage() {
  const [activeSource, setActiveSource] = useState('file');
  const [activeView,   setActiveView]   = useState('products'); // 'products' | 'history' | 'xml'
  const [status,       setStatus]       = useState(null);
  const [loading,      setLoading]      = useState(false);
  const [catalogue,    setCatalogue]    = useState(null);
  const [history,      setHistory]      = useState([]);
  const [products,     setProducts]     = useState([]);
  const [search,       setSearch]       = useState('');
  const [preview,      setPreview]      = useState(null);

  // File
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef();

  // MongoDB
  const [mongoUri,        setMongoUri]        = useState('');
  const [mongoDb,         setMongoDb]         = useState('');
  const [mongoCollection, setMongoCollection] = useState('');
  const [mongoFields,     setMongoFields]     = useState({ id: '_id', name: 'name', category: 'category', price: 'price', currency: 'currency', stock: 'stock', discountedPrice: '', description: '', url: '' });

  // Supabase
  const [sbUrl,       setSbUrl]       = useState('');
  const [sbKey,       setSbKey]       = useState('');
  const [sbAnalysis,  setSbAnalysis]  = useState(null);
  const [sbTable,     setSbTable]     = useState('');
  const [analyzingSb, setAnalyzingSb] = useState(false);

  // SQL Database
  const [dbType,     setDbType]     = useState('POSTGRESQL');
  const [dbHost,     setDbHost]     = useState('');
  const [dbPort,     setDbPort]     = useState('5432');
  const [dbName,     setDbName]     = useState('');
  const [dbUser,     setDbUser]     = useState('');
  const [dbPass,     setDbPass]     = useState('');
  const [dbTable,    setDbTable]    = useState('');
  const [dbColumns,  setDbColumns]  = useState({ id: 'id', name: 'name', category: 'category', price: 'price', currency: 'currency', stock: 'stock', discountedPrice: '', description: '', url: '' });

  // REST
  const [restUrl,     setRestUrl]     = useState('');
  const [restToken,   setRestToken]   = useState('');
  const [restPointer, setRestPointer] = useState('/products');
  const [restFields,  setRestFields]  = useState({ id: 'id', name: 'name', category: 'category', price: 'price', currency: 'currency', stock: 'stock', discountedPrice: '', description: '', url: '' });

  useEffect(() => {
    loadCatalogue();
    getSupabaseConfig().then(conf => {
      if (conf?.projectUrl) setSbUrl(conf.projectUrl);
      if (conf?.apiKey) setSbKey(conf.apiKey);
    }).catch(() => {});
  }, []);

  const loadCatalogue = async () => {
    setLoading(true);
    try {
      const data = await getCatalogueJson();
      setCatalogue(data);
      setProducts(data?.xml ? parseXmlProducts(data.xml) : []);
    } catch { /* no catalogue yet */ }
    try {
      const h = await getCatalogueHistory();
      setHistory(h?.imports || []);
    } catch { /* ignore */ }
    setLoading(false);
  };

  const handleImportResponse = async (promise) => {
    setLoading(true);
    setStatus(null);
    setPreview(null);
    try {
      const res = await promise;
      const ok = res?.result?.status === 'SUCCEEDED' || res?.status === 'SUCCEEDED';
      const rows = res?.importedRows ?? res?.result?.importedRows ?? res?.productCount ?? res?.result?.productCount ?? 0;
      setStatus({
        type: ok ? 'success' : 'error',
        message: ok
          ? `${rows} éléments synchronisés avec succès depuis la base de données ! L'IA utilise désormais ces données pour toutes les réponses et publications.`
          : 'Nous n’avons pas pu importer les produits. Vérifiez les informations et réessayez.',
      });
      if (ok) await loadCatalogue();
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.response?.data?.error || err.message || 'La connexion a échoué. Vérifiez les informations et réessayez.'
      });
    }
    setLoading(false);
  };

  const handlePreview = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const data = await previewFile(file);
      setPreview(data);
    } catch {
      setStatus({ type: 'error', message: 'Aperçu indisponible. Vérifiez votre fichier et réessayez.' });
    }
    setLoading(false);
  };

  const handleAnalyzeSupabase = async () => {
    if (!sbUrl || !sbKey || analyzingSb) return;
    setAnalyzingSb(true);
    setStatus(null);
    try {
      const res = await analyzeSupabase({ projectUrl: sbUrl, apiKey: sbKey });
      setSbAnalysis(res);
      const firstValid = res?.tables?.find(t => !t.accessError && t.rowCount > 0) || res?.tables?.[0];
      if (firstValid) setSbTable(firstValid.name);
      setStatus({
        type: 'success',
        message: res.totalTables > 0
          ? `Connexion Supabase réussie (${res.latencyMs} ms) — ${res.totalTables} table(s) détectée(s).`
          : `Connexion Supabase réussie (${res.latencyMs} ms), mais aucune table publique détectée.`,
      });
    } catch (err) {
      setSbAnalysis(null);
      setStatus({
        type: 'error',
        message: err.response?.data?.error || err.message || 'Impossible de joindre Supabase.',
      });
    } finally {
      setAnalyzingSb(false);
    }
  };

  const handleClearAll = async () => {
    if (loading) return;
    setLoading(true);
    setStatus(null);
    try {
      await clearCatalogue();
      setProducts([]);
      setHistory([]);
      setCatalogue(null);
      setStatus({ type: 'success', message: 'Tous les produits et tout l’historique ont été supprimés.' });
    } catch (err) {
      setStatus({ type: 'error', message: err.response?.data?.error || 'Impossible de vider le catalogue.' });
    } finally {
      setLoading(false);
    }
  };

  // ── Dispatch import ──────────────────────────────────────────────────────
  const handleImport = () => {
    switch (activeSource) {
      case 'file':
        if (!file) { setStatus({ type: 'error', message: 'Choisissez un fichier de produits avant de continuer.' }); return; }
        return handleImportResponse(importFile(file));
      case 'mongodb':
        return handleImportResponse(importMongodb({
          connectionUri: mongoUri, database: mongoDb, collection: mongoCollection,
          fields: cleanMapping(mongoFields),
        }));
      case 'supabase':
        return handleImportResponse(importSupabase({
          projectUrl: sbUrl, apiKey: sbKey, tableName: sbTable || undefined,
        }));
      case 'database':
        return handleImportResponse(importDatabase({
          databaseType: dbType, host: dbHost, port: parseInt(dbPort, 10),
          database: dbName, username: dbUser, password: dbPass,
          tableOrView: dbTable, columns: cleanMapping(dbColumns),
        }));
      case 'rest':
        return handleImportResponse(importRest({
          url: restUrl, bearerToken: restToken || undefined,
          itemsPointer: restPointer, fields: cleanMapping(restFields),
        }));
    }
  };

  const cleanMapping = (obj) => Object.fromEntries(Object.entries(obj).filter(([, v]) => v.trim() !== ''));

  const FieldMapper = ({ mapping, setMapping }) => (
    <details className="field-mapper">
      <summary>Ajuster les champs (facultatif)</summary>
      <div className="field-mapper-content">
        <p>Indiquez les intitulés utilisés dans votre fichier pour chaque information.</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(220px, 100%), 1fr))', gap: '8px' }}>
          {Object.entries(FIELD_LABELS).map(([field, label]) => (
            <div key={field} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: '11px', color: REQUIRED_FIELDS.includes(field) ? '#38bdf8' : '#64748b', fontWeight: 600 }}>
                {label}
              </label>
              <input
                type="text"
                value={mapping[field] || ''}
                onChange={e => setMapping(prev => ({ ...prev, [field]: e.target.value }))}
                placeholder={label.replace(' *', '')}
                style={{
                  padding: '7px 10px', borderRadius: '7px', fontSize: '12px',
                  background: '#080e1c', border: `1px solid ${REQUIRED_FIELDS.includes(field) ? 'rgba(56,189,248,0.2)' : 'rgba(255,255,255,0.08)'}`,
                  color: '#e2e8f0', outline: 'none', fontFamily: 'inherit',
                }}
              />
            </div>
          ))}
        </div>
      </div>
    </details>
  );

  // ── Filtered products ────────────────────────────────────────────────────
  const filtered = products.filter(p =>
    !search ||
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    p.category.toLowerCase().includes(search.toLowerCase()) ||
    p.id.toLowerCase().includes(search.toLowerCase())
  );

  const card = {
    background: 'var(--card-bg)', border: '1px solid var(--card-border)',
    borderRadius: '16px', padding: '24px',
    boxShadow: 'var(--shadow-card)',
  };

  // ════════════════════════════════════════════════════════════════════════
  return (
    <div style={{ width: '100%', padding: 'clamp(14px, 2.5vw, 32px)', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '22px' }}>

      {/* ── Header ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            padding: '12px', borderRadius: '14px',
            background: 'linear-gradient(135deg, rgba(52,211,153,0.2), rgba(56,189,248,0.2))',
            border: '1px solid rgba(52,211,153,0.3)',
          }}>
            <Package size={26} color="#34d399" />
          </div>
          <div>
            <h1 style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
              Vos produits
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '13px', margin: '4px 0 0' }}>
              Ajoutez vos produits depuis un fichier ou un espace déjà utilisé.
            </p>
          </div>
        </div>

        {/* Stats rapides */}
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{
            padding: '8px 16px', borderRadius: '20px', display: 'flex', alignItems: 'center', gap: '8px',
            background: products.length > 0 ? 'rgba(52,211,153,0.1)' : 'rgba(255,255,255,0.05)',
            border: `1px solid ${products.length > 0 ? 'rgba(52,211,153,0.3)' : 'rgba(255,255,255,0.08)'}`,
            color: products.length > 0 ? '#34d399' : '#475569', fontSize: '12px', fontWeight: 600,
          }}>
            <Package size={13} />
            {products.length} produit{products.length > 1 ? 's' : ''}
          </div>
          {catalogue?.updatedAt && (
            <div style={{
              padding: '8px 16px', borderRadius: '20px', display: 'flex', alignItems: 'center', gap: '8px',
              background: 'rgba(56,189,248,0.08)', border: '1px solid rgba(56,189,248,0.2)',
              color: '#38bdf8', fontSize: '12px', fontWeight: 600,
            }}>
              <Clock size={13} />
              Mis à jour {new Date(catalogue.updatedAt).toLocaleDateString('fr-FR')}
            </div>
          )}
          <button onClick={loadCatalogue} style={{
            padding: '8px 14px', borderRadius: '20px', background: 'rgba(255,255,255,0.05)',
            border: '1px solid rgba(255,255,255,0.1)', color: '#94a3b8', cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600,
          }}>
            <RefreshCw size={13} style={loading ? { animation: 'spin 1s linear infinite' } : {}} />
            Actualiser
          </button>
        </div>
      </div>

      {/* ── Import Section ── */}
      <div style={card}>
        <div style={{ marginBottom: '20px' }}>
          <h2 style={{ fontSize: '15px', fontWeight: 700, color: '#f1f5f9', margin: '0 0 4px' }}>
            Ajouter des produits
          </h2>
          <p style={{ color: '#64748b', fontSize: '12px', margin: 0 }}>
            Choisissez d’où viennent les informations de votre catalogue.
          </p>
        </div>

        {/* Source tabs */}
        <div style={{
          display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '24px',
          padding: '6px', borderRadius: '14px', background: 'rgba(255,255,255,0.03)',
          border: '1px solid rgba(255,255,255,0.06)',
        }}>
          {SOURCES.map(src => {
            const Icon = src.icon;
            const active = activeSource === src.id;
            return (
              <button key={src.id} onClick={() => { setActiveSource(src.id); setStatus(null); setPreview(null); }}
                style={{
                  display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 16px',
                  borderRadius: '10px', cursor: 'pointer', fontSize: '13px', fontWeight: 600,
                  border: active ? `1px solid ${src.color}50` : '1px solid transparent',
                  background: active ? `${src.color}18` : 'transparent',
                  color: active ? src.color : '#64748b',
                  transition: 'all 0.15s ease',
                }}>
                <Icon size={16} />
                <span>{src.label}</span>
                <span style={{ fontSize: '10px', opacity: 0.7 }}>{src.desc}</span>
              </button>
            );
          })}
        </div>

        {/* ── FILE source ── */}
        {activeSource === 'file' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {/* Drop zone */}
            <div
              onDragOver={e => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={e => {
                e.preventDefault(); setDragging(false);
                const f = e.dataTransfer.files[0];
                if (f) { setFile(f); setPreview(null); }
              }}
              onClick={() => fileRef.current?.click()}
              style={{
                border: `2px dashed ${dragging ? '#34d399' : file ? 'rgba(52,211,153,0.5)' : 'rgba(255,255,255,0.1)'}`,
                borderRadius: '14px', padding: '36px 24px', textAlign: 'center',
                cursor: 'pointer', transition: 'all 0.15s ease',
                background: dragging ? 'rgba(52,211,153,0.05)' : 'rgba(255,255,255,0.02)',
              }}>
              <input ref={fileRef} type="file" accept=".xlsx,.csv,.xls,.sql,.json,.jsonl,.mongo" style={{ display: 'none' }}
                onChange={e => { setFile(e.target.files[0]); setPreview(null); }} />
              
              {file ? (
                <div>
                  <div style={{ display: 'inline-flex', padding: '10px', borderRadius: '12px', background: 'rgba(52,211,153,0.1)', marginBottom: '8px' }}>
                    {file.name.toLowerCase().endsWith('.sql') ? <Server size={32} color="#38bdf8" /> :
                     (file.name.toLowerCase().endsWith('.json') || file.name.toLowerCase().endsWith('.jsonl')) ? <Database size={32} color="#10b981" /> :
                     <FileSpreadsheet size={32} color="#34d399" />}
                  </div>
                  <div style={{ color: '#34d399', fontWeight: 700, fontSize: '15px' }}>
                    📎 {file.name}
                  </div>
                  <div style={{ color: '#94a3b8', fontSize: '12px', marginTop: '4px' }}>
                    {(file.size / 1024).toFixed(1)} Ko —{' '}
                    Fichier prêt à être importé — Cliquez pour le remplacer
                  </div>
                </div>
              ) : (
                <div>
                  <FileSpreadsheet size={38} color="#334155" style={{ display: 'block', margin: '0 auto 12px' }} />
                  <div style={{ color: '#94a3b8', fontWeight: 600, fontSize: '14px' }}>Déposez votre fichier ici</div>
                  <div style={{ color: '#475569', fontSize: '12px', marginTop: '6px', marginBottom: '14px' }}>
                    Choisissez un fichier contenant vos produits.
                  </div>

                  {/* Badges des formats supportés */}
                  <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '11px', padding: '4px 10px', borderRadius: '16px', background: 'rgba(52,211,153,0.1)', color: '#34d399', border: '1px solid rgba(52,211,153,0.25)', fontWeight: 600 }}>
                      📊 Tableur
                    </span>
                    <span style={{ fontSize: '11px', padding: '4px 10px', borderRadius: '16px', background: 'rgba(56,189,248,0.1)', color: '#38bdf8', border: '1px solid rgba(56,189,248,0.25)', fontWeight: 600 }}>
                      📄 Liste de produits
                    </span>
                    <span style={{ fontSize: '11px', padding: '4px 10px', borderRadius: '16px', background: 'rgba(129,140,248,0.1)', color: '#a5b4fc', border: '1px solid rgba(129,140,248,0.25)', fontWeight: 600 }}>
                      🗄️ Export de catalogue
                    </span>
                    <span style={{ fontSize: '11px', padding: '4px 10px', borderRadius: '16px', background: 'rgba(16,185,129,0.1)', color: '#6ee7b7', border: '1px solid rgba(16,185,129,0.25)', fontWeight: 600 }}>
                      🍃 Export de données
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Info box multi-formats */}
            <div style={{
              padding: '14px 18px', borderRadius: '12px', display: 'flex', gap: '12px',
              background: 'rgba(52,211,153,0.05)', border: '1px solid rgba(52,211,153,0.15)',
            }}>
              <Info size={16} color="#34d399" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div style={{ fontSize: '12px', color: '#64748b', lineHeight: 1.6 }}>
                <strong style={{ color: '#94a3b8' }}>Avant de continuer</strong>
                <div style={{ marginTop: '5px' }}>
                  Votre fichier doit contenir la référence, le nom, la catégorie, le prix, la devise et le stock de chaque produit. Vous pourrez vérifier les informations avant de les ajouter.
                </div>
              </div>
            </div>

            {/* Preview table */}
            {preview && (
              <div style={{ borderRadius: '12px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.08)' }}>
                <div style={{ padding: '12px 16px', background: 'rgba(52,211,153,0.08)', borderBottom: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#34d399', fontWeight: 700, fontSize: '13px' }}>
                    <Eye size={15} /> Aperçu — {preview.validRows} lignes valides
                  </div>
                  {preview.errors?.length > 0 && (
                    <Badge color="#fb7185" bg="rgba(244,63,94,0.1)">{preview.errors.length} erreur(s)</Badge>
                  )}
                </div>
                <div style={{ overflowX: 'auto', maxHeight: '220px', overflowY: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                    <thead>
                      <tr>
                        {[
                          ['id', 'Référence'],
                          ['name', 'Nom'],
                          ['category', 'Catégorie'],
                          ['price', 'Prix'],
                          ['currency', 'Devise'],
                          ['stock', 'Stock'],
                        ].map(([field, label]) => (
                          <th key={field} style={{ padding: '8px 12px', textAlign: 'left', color: '#64748b', fontWeight: 700, background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid rgba(255,255,255,0.08)', whiteSpace: 'nowrap' }}>{label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {preview.sample?.slice(0, 8).map((p, i) => (
                        <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                          {['id', 'name', 'category', 'price', 'currency', 'stock'].map(field => (
                            <td key={field} style={{ padding: '7px 12px', color: '#94a3b8' }}>{p[field] ?? '—'}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: '10px' }}>
              <button onClick={handlePreview} disabled={!file || loading}
                style={{
                  padding: '11px 20px', borderRadius: '10px', cursor: file && !loading ? 'pointer' : 'not-allowed',
                  background: 'rgba(52,211,153,0.08)', border: '1px solid rgba(52,211,153,0.25)',
                  color: '#34d399', fontSize: '13px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px',
                }}>
                <Eye size={15} /> Aperçu
              </button>
              <button onClick={handleImport} disabled={!file || loading}
                style={{
                  flex: 1, padding: '11px 24px', borderRadius: '10px',
                  cursor: file && !loading ? 'pointer' : 'not-allowed',
                  background: file && !loading ? 'linear-gradient(135deg, #34d399, #0d9488)' : 'rgba(255,255,255,0.05)',
                  border: 'none', color: '#fff', fontSize: '13px', fontWeight: 700,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                  boxShadow: file && !loading ? '0 4px 20px rgba(52,211,153,0.3)' : 'none',
                }}>
                {loading ? <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> : <Upload size={15} />}
                {loading ? 'Import en cours...' : 'Importer le fichier'}
              </button>
            </div>
          </div>
        )}

        {/* ── MONGODB source ── */}
        {activeSource === 'mongodb' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{
              padding: '12px 16px', borderRadius: '10px', display: 'flex', gap: '10px',
              background: 'rgba(16,185,129,0.06)', border: '1px solid rgba(16,185,129,0.15)',
            }}>
              <Info size={15} color="#10b981" style={{ flexShrink: 0, marginTop: '1px' }} />
              <div style={{ fontSize: '12px', color: '#64748b', lineHeight: 1.6 }}>
                <strong style={{ color: '#94a3b8' }}>Connexion à MongoDB</strong> — Copiez les informations de connexion depuis votre espace MongoDB Atlas. Elles restent privées et servent uniquement à lire votre catalogue.
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '12px' }}>
              <FieldRow label="Lien de connexion *" value={mongoUri} onChange={setMongoUri}
                placeholder="Collez le lien fourni par MongoDB Atlas"
                hint="Copiez le lien complet depuis les réglages de votre espace." />
              <div className="pp-grid-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <FieldRow label="Nom de l’espace *" value={mongoDb} onChange={setMongoDb} placeholder="Mon espace" />
                <FieldRow label="Liste des produits *" value={mongoCollection} onChange={setMongoCollection} placeholder="Produits" />
              </div>
            </div>

            <FieldMapper mapping={mongoFields} setMapping={setMongoFields} />

            <button onClick={handleImport} disabled={loading || !mongoUri || !mongoDb || !mongoCollection}
              style={{
                padding: '12px 24px', borderRadius: '10px', border: 'none',
                background: mongoUri && mongoDb && mongoCollection && !loading ? 'linear-gradient(135deg, #10b981, #047857)' : 'rgba(255,255,255,0.05)',
                color: '#fff', fontSize: '13px', fontWeight: 700, cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                boxShadow: mongoUri && !loading ? '0 4px 20px rgba(16,185,129,0.3)' : 'none',
              }}>
              {loading ? <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> : <Database size={15} />}
              {loading ? 'Connexion en cours…' : 'Importer mes produits'}
            </button>
          </div>
        )}

        {/* ── SUPABASE source ── */}
        {activeSource === 'supabase' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{
              padding: '14px 18px', borderRadius: '12px', display: 'flex', gap: '12px',
              background: 'linear-gradient(135deg, rgba(129,140,248,0.1), rgba(99,102,241,0.05))',
              border: '1px solid rgba(129,140,248,0.25)',
            }}>
              <Zap size={18} color="#818cf8" style={{ flexShrink: 0, marginTop: '2px' }} />
              <div style={{ fontSize: '13px', color: '#94a3b8', lineHeight: 1.6 }}>
                <strong style={{ color: '#c7d2fe', fontSize: '13px', display: 'block', marginBottom: '2px' }}>
                  Connexion directe & Analyse de votre base de données Supabase
                </strong>
                Ajoutez simplement le lien de votre projet et votre clé secrète d'accès. SocialHub analyse automatiquement la structure de votre base de données et synchronise toutes vos données.
                <div style={{ marginTop: '4px', color: '#818cf8', fontWeight: 600, fontSize: '12px' }}>
                  ✨ Toutes les réponses de l'IA (messages Messenger, commentaires et publications automatiques) seront basées sur cette base de données.
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '14px' }}>
              <FieldRow
                label="Lien du projet Supabase (URL) *"
                value={sbUrl}
                onChange={setSbUrl}
                placeholder="https://votre-projet.supabase.co"
                hint="Disponible dans les réglages (API Settings) de votre projet Supabase."
              />
              <FieldRow
                label="Clé secrète d’accès (Secret API Key) *"
                value={sbKey}
                onChange={setSbKey}
                type="password"
                placeholder="sb_secret_... ou eyJhbGciOi..."
                hint="Gardez cette clé confidentielle. Utilisée pour lire les données du catalogue."
              />
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '6px' }}>
              <button
                type="button"
                onClick={handleAnalyzeSupabase}
                disabled={analyzingSb || loading || !sbUrl || !sbKey}
                style={{
                  padding: '13px 18px',
                  borderRadius: '11px',
                  border: '1px solid rgba(129,140,248,0.35)',
                  background: sbUrl && sbKey && !analyzingSb ? 'rgba(99,102,241,0.14)' : 'rgba(255,255,255,0.04)',
                  color: '#c7d2fe',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: sbUrl && sbKey && !analyzingSb ? 'pointer' : 'not-allowed',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                }}
              >
                {analyzingSb ? <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> : <Table size={15} />}
                {analyzingSb ? 'Test en cours…' : 'Tester & Analyser'}
              </button>

              <button
                onClick={handleImport}
                disabled={loading || analyzingSb || !sbUrl || !sbKey}
                style={{
                  flex: 1,
                  padding: '13px 26px',
                  borderRadius: '11px',
                  border: 'none',
                  background: sbUrl && sbKey && !loading
                    ? 'linear-gradient(135deg, #6366f1, #4f46e5)'
                    : 'rgba(255,255,255,0.05)',
                  color: '#fff',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: sbUrl && sbKey && !loading ? 'pointer' : 'not-allowed',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '9px',
                  boxShadow: sbUrl && sbKey && !loading ? '0 4px 20px rgba(99,102,241,0.35)' : 'none',
                  transition: 'all 0.18s ease',
                }}
              >
                {loading ? <Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> : <Zap size={16} />}
                {loading ? 'Analyse et synchronisation en cours…' : 'Analyser et synchroniser la base de données'}
              </button>
            </div>

            {sbAnalysis && sbAnalysis.tables?.length > 0 && (
              <div style={{
                padding: '12px 14px',
                borderRadius: '10px',
                background: 'rgba(16,185,129,0.07)',
                border: '1px solid rgba(16,185,129,0.25)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}>
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#34d399' }}>
                  Tables détectées sur Supabase ({sbAnalysis.tables.length}) :
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  {sbAnalysis.tables.map(t => (
                    <button
                      key={t.name}
                      type="button"
                      onClick={() => setSbTable(t.name)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '8px',
                        cursor: 'pointer',
                        fontSize: '12px',
                        fontWeight: 600,
                        border: sbTable === t.name ? '1px solid #818cf8' : '1px solid rgba(255,255,255,0.1)',
                        background: sbTable === t.name ? 'rgba(99,102,241,0.22)' : 'rgba(255,255,255,0.03)',
                        color: t.accessError ? '#fb7185' : '#e2e8f0',
                      }}
                    >
                      {t.name} ({t.accessError ? 'Accès bloqué' : `${t.rowCount} lignes`})
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── SQL DATABASE source ── */}
        {activeSource === 'database' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{
              padding: '12px 16px', borderRadius: '10px', display: 'flex', gap: '10px',
              background: 'rgba(56,189,248,0.06)', border: '1px solid rgba(56,189,248,0.15)',
            }}>
              <Info size={15} color="#38bdf8" style={{ flexShrink: 0, marginTop: '1px' }} />
              <div style={{ fontSize: '12px', color: '#64748b', lineHeight: 1.6 }}>
                <strong style={{ color: '#94a3b8' }}>Relier une base existante</strong> — Demandez à votre administrateur de vous fournir les informations de connexion. SocialHub consultera uniquement la liste de vos produits.
              </div>
            </div>

            {/* DB Type selector */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#94a3b8', marginBottom: '8px' }}>
                Choisissez votre base de données
              </label>
              <div style={{ display: 'flex', gap: '10px' }}>
                {['POSTGRESQL', 'MYSQL'].map(t => (
                  <button key={t} onClick={() => { setDbType(t); setDbPort(t === 'POSTGRESQL' ? '5432' : '3306'); }}
                    style={{
                      flex: 1, padding: '10px', borderRadius: '10px', cursor: 'pointer',
                      background: dbType === t ? 'rgba(56,189,248,0.12)' : 'rgba(255,255,255,0.03)',
                      border: dbType === t ? '1px solid rgba(56,189,248,0.4)' : '1px solid rgba(255,255,255,0.08)',
                      color: dbType === t ? '#38bdf8' : '#64748b', fontSize: '13px', fontWeight: 700,
                    }}>
                    {t === 'POSTGRESQL' ? '🐘 PostgreSQL' : '🐬 MySQL'}
                  </button>
                ))}
              </div>
            </div>

            <div className="pp-grid-2col" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '12px' }}>
              <FieldRow label="Adresse du serveur *" value={dbHost} onChange={setDbHost} placeholder="Adresse fournie par l’administrateur" />
              <FieldRow label="Numéro de connexion *" value={dbPort} onChange={setDbPort} placeholder={dbType === 'POSTGRESQL' ? '5432' : '3306'} />
            </div>
            <div className="pp-grid-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <FieldRow label="Nom de la base *" value={dbName} onChange={setDbName} placeholder="Nom fourni par l’administrateur" />
              <FieldRow label="Liste des produits *" value={dbTable} onChange={setDbTable} placeholder="Produits" />
            </div>
            <div className="pp-grid-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <FieldRow label="Utilisateur *" value={dbUser} onChange={setDbUser} placeholder="pagepilot_ro" />
              <FieldRow label="Mot de passe *" value={dbPass} onChange={setDbPass} type="password" placeholder="••••••••" />
            </div>

            <FieldMapper mapping={dbColumns} setMapping={setDbColumns} />

            <button onClick={handleImport} disabled={loading || !dbHost || !dbName || !dbUser || !dbPass || !dbTable}
              style={{
                padding: '12px 24px', borderRadius: '10px', border: 'none',
                background: dbHost && !loading ? 'linear-gradient(135deg, #38bdf8, #0284c7)' : 'rgba(255,255,255,0.05)',
                color: '#fff', fontSize: '13px', fontWeight: 700, cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                boxShadow: dbHost && !loading ? '0 4px 20px rgba(56,189,248,0.3)' : 'none',
              }}>
              {loading ? <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> : <Server size={15} />}
              {loading ? 'Connexion en cours…' : 'Importer mes produits'}
            </button>
          </div>
        )}

        {/* ── REST source ── */}
        {activeSource === 'rest' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{
              padding: '12px 16px', borderRadius: '10px', display: 'flex', gap: '10px',
              background: 'rgba(245,158,11,0.06)', border: '1px solid rgba(245,158,11,0.15)',
            }}>
              <Info size={15} color="#f59e0b" style={{ flexShrink: 0, marginTop: '1px' }} />
              <div style={{ fontSize: '12px', color: '#64748b', lineHeight: 1.6 }}>
                <strong style={{ color: '#94a3b8' }}>Relier un autre service</strong> — Indiquez l’adresse du service et où se trouve la liste de vos produits. Si vous ne connaissez pas ces informations, demandez-les à la personne qui gère votre site.
              </div>
            </div>

            <FieldRow label="Adresse du service *" value={restUrl} onChange={setRestUrl}
              placeholder="Collez l’adresse fournie par votre service" />
            <div className="pp-grid-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <FieldRow label="Emplacement des produits *" value={restPointer} onChange={setRestPointer}
                placeholder="Indiqué par votre service" hint="Demandez cette information à la personne qui gère le service." />
              <FieldRow label="Code d’accès (facultatif)" value={restToken} onChange={setRestToken}
                type="password" placeholder="Collez votre code d’accès" hint="Laissez vide si aucun code n’est demandé." />
            </div>

            <FieldMapper mapping={restFields} setMapping={setRestFields} />

            <button onClick={handleImport} disabled={loading || !restUrl || !restPointer}
              style={{
                padding: '12px 24px', borderRadius: '10px', border: 'none',
                background: restUrl && !loading ? 'linear-gradient(135deg, #f59e0b, #d97706)' : 'rgba(255,255,255,0.05)',
                color: '#fff', fontSize: '13px', fontWeight: 700, cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                boxShadow: restUrl && !loading ? '0 4px 20px rgba(245,158,11,0.3)' : 'none',
              }}>
              {loading ? <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> : <Globe size={15} />}
              {loading ? 'Connexion en cours…' : 'Importer mes produits'}
            </button>
          </div>
        )}

        {/* Status alert */}
        {status && <StatusAlert status={status} />}
      </div>

      {/* ── View Tabs ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', borderBottom: '1px solid rgba(255,255,255,0.07)', paddingBottom: '0' }}>
        <div style={{ display: 'flex', gap: '8px' }}>
          {[
            { id: 'products', label: `Produits (${products.length})`, icon: Package },
            { id: 'history',  label: `Historique (${history.length})`, icon: History },
          ].map(tab => {
            const Icon = tab.icon;
            const active = activeView === tab.id;
            return (
              <button key={tab.id} onClick={() => setActiveView(tab.id)}
                style={{
                  display: 'flex', alignItems: 'center', gap: '7px', padding: '10px 16px',
                  background: 'none', border: 'none', borderBottom: active ? '2px solid #38bdf8' : '2px solid transparent',
                  color: active ? '#38bdf8' : '#64748b', fontSize: '13px', fontWeight: 600,
                  cursor: 'pointer', transition: 'all 0.15s ease', marginBottom: '-1px',
                }}>
                <Icon size={15} /> {tab.label}
              </button>
            );
          })}
        </div>
        {(products.length > 0 || history.length > 0) && (
          <button
            type="button"
            onClick={handleClearAll}
            disabled={loading}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 12px',
              borderRadius: '8px', border: '1px solid rgba(244,63,94,0.35)',
              background: 'rgba(244,63,94,0.1)', color: '#fb7185',
              fontSize: '12px', fontWeight: 600, cursor: 'pointer', marginBottom: '6px',
            }}
          >
            <Trash2 size={13} /> Tout supprimer
          </button>
        )}
      </div>

      {/* ── Products Grid ── */}
      {activeView === 'products' && (
        <div>
          {/* Search + filter */}
          <div style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search size={16} color="#475569" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text" value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Rechercher un produit..."
                style={{
                  width: '100%', padding: '10px 14px 10px 38px', borderRadius: '10px',
                  background: '#0d1526', border: '1px solid rgba(255,255,255,0.08)',
                  color: '#f1f5f9', fontSize: '13px', outline: 'none', boxSizing: 'border-box',
                }}
              />
            </div>
            <span style={{ color: '#475569', fontSize: '12px', whiteSpace: 'nowrap' }}>
              {filtered.length} résultat{filtered.length > 1 ? 's' : ''}
            </span>
          </div>

          {filtered.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '64px 24px' }}>
              <Package size={48} color="#1e293b" style={{ display: 'block', margin: '0 auto 16px' }} />
              <div style={{ color: '#334155', fontSize: '15px', fontWeight: 600 }}>Aucun produit dans le catalogue</div>
              <div style={{ color: '#1e293b', fontSize: '13px', marginTop: '8px' }}>
                Importez vos produits depuis une des sources ci-dessus
              </div>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(260px, 100%), 1fr))', gap: '16px' }}>
              {filtered.map(p => (
                <div key={p.id} style={{
                  background: '#080e1c', border: '1px solid rgba(255,255,255,0.07)',
                  borderRadius: '14px', padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px',
                  transition: 'border-color 0.15s ease',
                }}
                  onMouseEnter={e => e.currentTarget.style.borderColor = 'rgba(52,211,153,0.3)'}
                  onMouseLeave={e => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.07)'}
                >
                  {/* Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                    <span style={{
                      fontSize: '10px', padding: '3px 7px',
                      borderRadius: '5px', background: 'rgba(56,189,248,0.1)', color: '#38bdf8',
                      border: '1px solid rgba(56,189,248,0.2)', maxWidth: '110px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>Réf. {p.id}</span>
                    <span style={{
                      fontSize: '10px', padding: '3px 8px', borderRadius: '20px',
                      background: 'rgba(255,255,255,0.05)', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.3px',
                    }}>{p.category}</span>
                  </div>

                  {/* Image + Name & desc */}
                  {p.imageUrl && (
                    <img
                      src={p.imageUrl}
                      alt={p.name}
                      style={{ width: '100%', height: 120, objectFit: 'cover', borderRadius: '9px' }}
                      onError={e => { e.currentTarget.style.display = 'none'; }}
                    />
                  )}
                  <div>
                    <div style={{ color: '#f1f5f9', fontWeight: 700, fontSize: '14px', lineHeight: 1.3 }}>{p.name}</div>
                    {p.description && (
                      <div style={{ color: '#475569', fontSize: '12px', marginTop: '5px', lineHeight: 1.4,
                        display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                        {p.description}
                      </div>
                    )}
                  </div>

                  {/* Price + stock */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                    <div>
                      <span style={{ fontSize: '17px', fontWeight: 800, color: '#34d399', fontFamily: 'JetBrains Mono, monospace' }}>
                        {p.discountedPrice || p.price} {p.currency}
                      </span>
                      {p.discountedPrice && (
                        <span style={{ fontSize: '11px', color: '#334155', textDecoration: 'line-through', marginLeft: '6px' }}>
                          {p.price}
                        </span>
                      )}
                    </div>
                    <span style={{
                      fontSize: '11px', fontWeight: 700, padding: '3px 10px', borderRadius: '20px',
                      background: parseInt(p.stock) > 0 ? 'rgba(52,211,153,0.1)' : 'rgba(244,63,94,0.1)',
                      color: parseInt(p.stock) > 0 ? '#34d399' : '#fb7185',
                      border: `1px solid ${parseInt(p.stock) > 0 ? 'rgba(52,211,153,0.3)' : 'rgba(244,63,94,0.3)'}`,
                    }}>
                      {parseInt(p.stock) > 0 ? `${p.stock} en stock` : 'Rupture'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── History ── */}
      {activeView === 'history' && (
        <div style={card}>
          {history.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '40px', color: '#334155' }}>
              <History size={36} style={{ display: 'block', margin: '0 auto 12px', color: '#1e293b' }} />
              Aucun import enregistré
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
              {history.map((h, i) => {
                const ok = h.status === 'SUCCEEDED';
                const source = h.source_type || h.sourceType;
                const rowsCount = h.imported_rows ?? h.importedRows ?? 0;
                const importedAt = h.created_at || h.importedAt;
                const added = h.added_count ?? h.added ?? 0;
                const updated = h.updated_count ?? h.updated ?? 0;
                const removed = h.removed_count ?? h.removed ?? 0;
                return (
                  <div key={h.id || h.importId || i} style={{
                    padding: '14px 16px', display: 'flex', alignItems: 'center', gap: '14px',
                    borderBottom: i < history.length - 1 ? '1px solid rgba(255,255,255,0.05)' : 'none',
                  }}>
                    {ok
                      ? <CheckCircle2 size={18} color="#34d399" style={{ flexShrink: 0 }} />
                      : <XCircle size={18} color="#fb7185" style={{ flexShrink: 0 }} />}
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ color: ok ? '#34d399' : '#fb7185', fontWeight: 700, fontSize: '13px' }}>
                          {ok ? 'Terminé' : 'À vérifier'}
                        </span>
                        <Badge color="#94a3b8" bg="rgba(255,255,255,0.05)">{({ FILE: 'Fichier', CSV: 'CSV', EXCEL: 'Excel', XML: 'XML', MONGODB: 'MongoDB', SUPABASE: 'Supabase', SQL_DATABASE: 'Base SQL', DATABASE: 'Base de données', REST: 'Autre service' })[source] || source || 'Import'}</Badge>
                        {ok && <Badge color="#34d399" bg="rgba(52,211,153,0.08)">{rowsCount} éléments</Badge>}
                      </div>
                      <div style={{ color: '#64748b', fontSize: '11px', marginTop: '3px' }}>
                        {importedAt ? new Date(importedAt).toLocaleString('fr-FR') : ''} — {added} ajoutés · {updated} mis à jour · {removed} retirés
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

    </div>
  );
}
