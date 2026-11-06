import { useState, useEffect, useRef } from 'react';
import {
  importFile, importDatabase, importMongodb, importSupabase, importRest,
  getCatalogueJson, getCatalogueHistory, previewFile
} from '../api/catalogueApi';
import {
  Package, Upload, Database, Globe, FileSpreadsheet,
  CheckCircle2, AlertCircle, ChevronRight, RefreshCw,
  Layers, History, Search, Tag, DollarSign, Info,
  Server, Zap, ArrowRight, Eye, XCircle, Loader2,
  FileText, Link2, Table, BarChart3, Clock, TrendingUp,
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
  { id: 'file',      label: 'Fichier (Excel, CSV, SQL, Mongo)', icon: FileSpreadsheet, color: '#34d399', desc: '.xlsx · .csv · .sql · .json' },
  { id: 'mongodb',   label: 'MongoDB Atlas',                    icon: Database,        color: '#10b981', desc: 'Atlas Data API' },
  { id: 'supabase',  label: 'Supabase',                         icon: Zap,             color: '#818cf8', desc: 'PostgREST API' },
  { id: 'database',  label: 'SQL Serveur (Postgres/MySQL)',      icon: Server,          color: '#38bdf8', desc: 'JDBC direct' },
  { id: 'rest',      label: 'API REST externe',                 icon: Globe,           color: '#f59e0b', desc: 'JSON endpoint' },
];

const FIELD_LABELS = {
  id: 'Identifiant produit *', name: 'Nom du produit *', category: 'Catégorie *',
  price: 'Prix *', currency: 'Devise *', stock: 'Stock *',
  discountedPrice: 'Prix soldé', description: 'Description', url: 'URL produit',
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
  const [sbUrl,     setSbUrl]     = useState('');
  const [sbKey,     setSbKey]     = useState('');
  const [sbTable,   setSbTable]   = useState('');
  const [sbColumns, setSbColumns] = useState({ id: 'id', name: 'name', category: 'category', price: 'price', currency: 'currency', stock: 'stock', discountedPrice: '', description: '', url: '' });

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

  useEffect(() => { loadCatalogue(); }, []);

  const loadCatalogue = async () => {
    setLoading(true);
    try {
      const data = await getCatalogueJson();
      setCatalogue(data);
      if (data?.xml) setProducts(parseXmlProducts(data.xml));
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
      const ok = res?.result?.status === 'SUCCEEDED';
      setStatus({
        type: ok ? 'success' : 'error',
        message: ok
          ? `✅ Catalogue importé avec succès — ${res.result.importedRows} produits chargés (${res.result.added} ajoutés, ${res.result.updated} mis à jour).`
          : `❌ Échec : ${res?.message || 'Erreur inconnue'} (code : ${res?.errorCode || '?'})`,
      });
      if (ok) await loadCatalogue();
    } catch (err) {
      setStatus({ type: 'error', message: err?.response?.data?.message || err.message || 'Erreur réseau' });
    }
    setLoading(false);
  };

  const handlePreview = async () => {
    if (!file) return;
    setLoading(true);
    try {
      const data = await previewFile(file);
      setPreview(data);
    } catch (err) {
      setStatus({ type: 'error', message: 'Prévisualisation impossible : ' + (err.message || 'erreur') });
    }
    setLoading(false);
  };

  // ── Dispatch import ──────────────────────────────────────────────────────
  const handleImport = () => {
    switch (activeSource) {
      case 'file':
        if (!file) { setStatus({ type: 'error', message: 'Choisissez un fichier .xlsx ou .csv' }); return; }
        return handleImportResponse(importFile(file));
      case 'mongodb':
        return handleImportResponse(importMongodb({
          connectionUri: mongoUri, database: mongoDb, collection: mongoCollection,
          fields: cleanMapping(mongoFields),
        }));
      case 'supabase':
        return handleImportResponse(importSupabase({
          projectUrl: sbUrl, apiKey: sbKey, tableName: sbTable,
          columns: cleanMapping(sbColumns),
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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>
        Correspondance des colonnes → champs PagePilot
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '8px' }}>
        {Object.entries(FIELD_LABELS).map(([field, label]) => (
          <div key={field} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <span style={{ fontSize: '11px', color: REQUIRED_FIELDS.includes(field) ? '#38bdf8' : '#64748b', fontWeight: 600 }}>
              {label}
            </span>
            <input
              type="text"
              value={mapping[field] || ''}
              onChange={e => setMapping(prev => ({ ...prev, [field]: e.target.value }))}
              placeholder={field}
              style={{
                padding: '7px 10px', borderRadius: '7px', fontSize: '12px',
                background: '#080e1c', border: `1px solid ${REQUIRED_FIELDS.includes(field) ? 'rgba(56,189,248,0.2)' : 'rgba(255,255,255,0.08)'}`,
                color: '#e2e8f0', outline: 'none', fontFamily: 'JetBrains Mono, monospace',
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );

  // ── Filtered products ────────────────────────────────────────────────────
  const filtered = products.filter(p =>
    !search ||
    p.name.toLowerCase().includes(search.toLowerCase()) ||
    p.category.toLowerCase().includes(search.toLowerCase()) ||
    p.id.toLowerCase().includes(search.toLowerCase())
  );

  const card = {
    background: 'rgba(13,21,38,0.85)', border: '1px solid rgba(255,255,255,0.08)',
    borderRadius: '16px', padding: '22px',
    boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
  };

  // ════════════════════════════════════════════════════════════════════════
  return (
    <div style={{ maxWidth: '1280px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '28px' }}>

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
            <h1 style={{ fontSize: '22px', fontWeight: 800, color: '#f1f5f9', margin: 0 }}>
              Catalogue de Produits
            </h1>
            <p style={{ color: '#64748b', fontSize: '12px', margin: '3px 0 0' }}>
              Importez depuis une BDD, un fichier Excel/CSV ou une API REST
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
            Source de données
          </h2>
          <p style={{ color: '#64748b', fontSize: '12px', margin: 0 }}>
            Choisissez comment importer vos produits dans PagePilot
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
                    {file.name.toLowerCase().endsWith('.sql') ? 'Fichier Dump SQL (requêtes INSERT INTO)' :
                     (file.name.toLowerCase().endsWith('.json') || file.name.toLowerCase().endsWith('.jsonl')) ? 'Export MongoDB (BSON / JSON array / JSON Lines)' :
                     'Classeur Excel / Fichier CSV'}
                    {' '}— Cliquer pour changer
                  </div>
                </div>
              ) : (
                <div>
                  <FileSpreadsheet size={38} color="#334155" style={{ display: 'block', margin: '0 auto 12px' }} />
                  <div style={{ color: '#94a3b8', fontWeight: 600, fontSize: '14px' }}>Glissez votre fichier de données ici</div>
                  <div style={{ color: '#475569', fontSize: '12px', marginTop: '6px', marginBottom: '14px' }}>
                    Cliquez ou déposez votre fichier de base de données ou catalogue
                  </div>

                  {/* Badges des formats supportés */}
                  <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '11px', padding: '4px 10px', borderRadius: '16px', background: 'rgba(52,211,153,0.1)', color: '#34d399', border: '1px solid rgba(52,211,153,0.25)', fontWeight: 600 }}>
                      📊 Excel (.xlsx, .xls)
                    </span>
                    <span style={{ fontSize: '11px', padding: '4px 10px', borderRadius: '16px', background: 'rgba(56,189,248,0.1)', color: '#38bdf8', border: '1px solid rgba(56,189,248,0.25)', fontWeight: 600 }}>
                      📄 CSV (.csv)
                    </span>
                    <span style={{ fontSize: '11px', padding: '4px 10px', borderRadius: '16px', background: 'rgba(129,140,248,0.1)', color: '#a5b4fc', border: '1px solid rgba(129,140,248,0.25)', fontWeight: 600 }}>
                      🗄️ Dump SQL (.sql)
                    </span>
                    <span style={{ fontSize: '11px', padding: '4px 10px', borderRadius: '16px', background: 'rgba(16,185,129,0.1)', color: '#6ee7b7', border: '1px solid rgba(16,185,129,0.25)', fontWeight: 600 }}>
                      🍃 Export MongoDB (.json, .jsonl)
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
                <strong style={{ color: '#94a3b8' }}>Formats pris en charge & traitement automatique :</strong>
                <ul style={{ margin: '6px 0 0 16px', padding: 0 }}>
                  <li><strong style={{ color: '#cbd5e1' }}>Excel & CSV :</strong> Première ligne d'en-têtes, extraction des colonnes de prix, devises et stocks.</li>
                  <li><strong style={{ color: '#cbd5e1' }}>Dump SQL (.sql) :</strong> Analyse sécurisée des requêtes <code style={{ color: '#38bdf8' }}>INSERT INTO table (...) VALUES (...)</code> sans exécution de code arbitraire.</li>
                  <li><strong style={{ color: '#cbd5e1' }}>Export MongoDB (.json, .jsonl) :</strong> Support des exports <code style={{ color: '#34d399' }}>mongoexport</code> (tableaux JSON ou lignes JSONL) avec déballage automatique des types BSON (<code style={{ color: '#a5b4fc' }}>$oid</code>, <code style={{ color: '#a5b4fc' }}>$numberDecimal</code>, <code style={{ color: '#a5b4fc' }}>$numberInt</code>).</li>
                </ul>
                <div style={{ marginTop: '6px' }}>
                  Colonnes requises : {REQUIRED_FIELDS.map(f => <code key={f} style={{ color: '#38bdf8', fontFamily: 'JetBrains Mono, monospace', fontSize: '11px', margin: '0 3px' }}>{f}</code>)} (max 10 000 produits).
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
                        {['id', 'name', 'category', 'price', 'currency', 'stock'].map(h => (
                          <th key={h} style={{ padding: '8px 12px', textAlign: 'left', color: '#64748b', fontWeight: 700, background: 'rgba(255,255,255,0.03)', borderBottom: '1px solid rgba(255,255,255,0.08)', whiteSpace: 'nowrap' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {preview.sample?.slice(0, 8).map((p, i) => (
                        <tr key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                          {['id', 'name', 'category', 'price', 'currency', 'stock'].map(f => (
                            <td key={f} style={{ padding: '7px 12px', color: '#94a3b8', fontFamily: f === 'id' ? 'JetBrains Mono, monospace' : 'inherit' }}>{p[f] ?? '—'}</td>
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
                <strong style={{ color: '#94a3b8' }}>MongoDB Atlas Data API</strong> — Fournissez l'URL de votre Data API endpoint (format :{' '}
                <code style={{ color: '#10b981', fontFamily: 'monospace', fontSize: '11px' }}>https://data.mongodb-api.com/app/APP_ID/endpoint/data/v1</code>).
                Ajoutez <code style={{ color: '#10b981', fontFamily: 'monospace', fontSize: '11px' }}>?apiKey=VOTRE_CLE</code> à la fin ou utilisez la clé API dans votre URL.
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '12px' }}>
              <FieldRow label="URL Data API + clé *" value={mongoUri} onChange={setMongoUri}
                placeholder="https://data.mongodb-api.com/app/data-xxxxx/endpoint/data/v1?apiKey=..."
                hint="URL complète de l'Atlas Data API avec votre clé API en paramètre" />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <FieldRow label="Base de données *" value={mongoDb} onChange={setMongoDb} placeholder="myDatabase" />
                <FieldRow label="Collection *" value={mongoCollection} onChange={setMongoCollection} placeholder="products" />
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
              {loading ? 'Connexion en cours...' : 'Importer depuis MongoDB Atlas'}
            </button>
          </div>
        )}

        {/* ── SUPABASE source ── */}
        {activeSource === 'supabase' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{
              padding: '12px 16px', borderRadius: '10px', display: 'flex', gap: '10px',
              background: 'rgba(129,140,248,0.06)', border: '1px solid rgba(129,140,248,0.15)',
            }}>
              <Info size={15} color="#818cf8" style={{ flexShrink: 0, marginTop: '1px' }} />
              <div style={{ fontSize: '12px', color: '#64748b', lineHeight: 1.6 }}>
                <strong style={{ color: '#94a3b8' }}>Supabase PostgREST</strong> — Trouvez vos infos dans votre Dashboard Supabase :{' '}
                <strong style={{ color: '#a5b4fc' }}>Settings › API</strong>. Utilisez la clé <code style={{ color: '#818cf8', fontFamily: 'monospace', fontSize: '11px' }}>anon public</code> (lecture seule) ou <code style={{ color: '#818cf8', fontFamily: 'monospace', fontSize: '11px' }}>service_role</code>.
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '12px' }}>
              <FieldRow label="URL du projet Supabase *" value={sbUrl} onChange={setSbUrl}
                placeholder="https://xyzcompany.supabase.co"
                hint="Trouvez-la dans Settings › API › Project URL" />
              <FieldRow label="Clé API (anon ou service_role) *" value={sbKey} onChange={setSbKey}
                type="password" placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI..."
                hint="Settings › API › Project API keys" />
              <FieldRow label="Nom de la table *" value={sbTable} onChange={setSbTable}
                placeholder="products" hint="Nom exact de la table PostgreSQL dans Supabase" />
            </div>

            <FieldMapper mapping={sbColumns} setMapping={setSbColumns} />

            <button onClick={handleImport} disabled={loading || !sbUrl || !sbKey || !sbTable}
              style={{
                padding: '12px 24px', borderRadius: '10px', border: 'none',
                background: sbUrl && sbKey && sbTable && !loading ? 'linear-gradient(135deg, #818cf8, #6366f1)' : 'rgba(255,255,255,0.05)',
                color: '#fff', fontSize: '13px', fontWeight: 700, cursor: 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                boxShadow: sbUrl && !loading ? '0 4px 20px rgba(129,140,248,0.3)' : 'none',
              }}>
              {loading ? <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> : <Zap size={15} />}
              {loading ? 'Connexion Supabase...' : 'Importer depuis Supabase'}
            </button>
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
                <strong style={{ color: '#94a3b8' }}>Connexion JDBC directe</strong> — L'hôte doit être autorisé par l'administrateur PagePilot. La connexion utilise SSL obligatoire. Maximum 10 000 lignes.
              </div>
            </div>

            {/* DB Type selector */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#94a3b8', marginBottom: '8px' }}>
                Type de base de données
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

            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '12px' }}>
              <FieldRow label="Hôte (host) *" value={dbHost} onChange={setDbHost} placeholder="db.example.com" />
              <FieldRow label="Port *" value={dbPort} onChange={setDbPort} placeholder={dbType === 'POSTGRESQL' ? '5432' : '3306'} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <FieldRow label="Base de données *" value={dbName} onChange={setDbName} placeholder="ma_base" />
              <FieldRow label="Table / Vue *" value={dbTable} onChange={setDbTable} placeholder="products" />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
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
              {loading ? 'Connexion SQL...' : `Importer depuis ${dbType}`}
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
                <strong style={{ color: '#94a3b8' }}>API REST externe</strong> — L'endpoint doit retourner un JSON. Le pointeur JSON (ex: <code style={{ color: '#fbbf24', fontFamily: 'monospace', fontSize: '11px' }}>/data/products</code>) indique où se trouve le tableau de produits dans la réponse.
              </div>
            </div>

            <FieldRow label="URL de l'API REST *" value={restUrl} onChange={setRestUrl}
              placeholder="https://api.example.com/v1/products" />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <FieldRow label="Pointeur JSON (itemsPointer) *" value={restPointer} onChange={setRestPointer}
                placeholder="/products" hint="Chemin vers le tableau (ex: /data/items)" />
              <FieldRow label="Token Bearer (optionnel)" value={restToken} onChange={setRestToken}
                type="password" placeholder="eyJhbGci..." hint="Laisser vide si l'API est publique" />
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
              {loading ? 'Chargement API...' : 'Importer depuis l\'API REST'}
            </button>
          </div>
        )}

        {/* Status alert */}
        {status && <StatusAlert status={status} />}
      </div>

      {/* ── View Tabs ── */}
      <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid rgba(255,255,255,0.07)', paddingBottom: '0' }}>
        {[
          { id: 'products', label: `Produits (${products.length})`, icon: Package },
          { id: 'history',  label: `Historique (${history.length})`, icon: History },
          { id: 'xml',      label: 'Données XML brutes', icon: FileText },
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

      {/* ── Products Grid ── */}
      {activeView === 'products' && (
        <div>
          {/* Search + filter */}
          <div style={{ marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search size={16} color="#475569" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text" value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Rechercher par nom, catégorie ou ID..."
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
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '16px' }}>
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
                      fontSize: '10px', fontFamily: 'JetBrains Mono, monospace', padding: '3px 7px',
                      borderRadius: '5px', background: 'rgba(56,189,248,0.1)', color: '#38bdf8',
                      border: '1px solid rgba(56,189,248,0.2)', maxWidth: '110px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>{p.id}</span>
                    <span style={{
                      fontSize: '10px', padding: '3px 8px', borderRadius: '20px',
                      background: 'rgba(255,255,255,0.05)', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.3px',
                    }}>{p.category}</span>
                  </div>

                  {/* Name & desc */}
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
                return (
                  <div key={h.importId} style={{
                    padding: '14px 16px', display: 'flex', alignItems: 'center', gap: '14px',
                    borderBottom: i < history.length - 1 ? '1px solid rgba(255,255,255,0.05)' : 'none',
                  }}>
                    {ok
                      ? <CheckCircle2 size={18} color="#34d399" style={{ flexShrink: 0 }} />
                      : <XCircle size={18} color="#fb7185" style={{ flexShrink: 0 }} />}
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ color: ok ? '#34d399' : '#fb7185', fontWeight: 700, fontSize: '13px' }}>
                          {h.status}
                        </span>
                        <Badge color="#94a3b8" bg="rgba(255,255,255,0.05)">{h.sourceType}</Badge>
                        {ok && <Badge color="#34d399" bg="rgba(52,211,153,0.08)">{h.importedRows} produits</Badge>}
                      </div>
                      <div style={{ color: '#334155', fontSize: '11px', marginTop: '3px' }}>
                        {new Date(h.importedAt).toLocaleString('fr-FR')} —
                        +{h.added} ajoutés · ~{h.updated} mis à jour · -{h.removed} supprimés
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── XML View ── */}
      {activeView === 'xml' && (
        <div style={card}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <span style={{ fontSize: '12px', color: '#475569', fontFamily: 'JetBrains Mono, monospace' }}>
              GET /api/catalogue → application/xml (validé par catalogue.xsd)
            </span>
            <Badge color="#38bdf8" bg="rgba(56,189,248,0.08)">W3C XML Schema ✓</Badge>
          </div>
          <pre style={{
            background: '#030712', border: '1px solid rgba(255,255,255,0.08)', borderRadius: '10px',
            padding: '18px', overflowX: 'auto', fontSize: '12px', color: '#7dd3fc',
            lineHeight: 1.6, maxHeight: '520px', overflowY: 'auto',
            fontFamily: 'JetBrains Mono, monospace',
          }}>
            {catalogue?.xml || '<!-- Catalogue vide — importez des produits -->'}
          </pre>
        </div>
      )}

    </div>
  );
}
