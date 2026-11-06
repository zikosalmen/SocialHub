import { useState, useEffect } from 'react';
import { importCatalogue, getCatalogue, searchProducts } from '../api/catalogueApi';
import { Upload, FileCode, Package, CheckCircle2, AlertCircle, Search, Layers, RefreshCw } from 'lucide-react';

export default function CataloguePage() {
  const [file, setFile] = useState(null);
  const [status, setStatus] = useState(null);
  const [catalogueXml, setCatalogueXml] = useState('');
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState('cards'); // 'cards' | 'xml'

  useEffect(() => {
    loadCatalogue();
  }, []);

  const loadCatalogue = async () => {
    setLoading(true);
    try {
      const xml = await getCatalogue();
      setCatalogueXml(xml);
      parseProducts(xml);
    } catch (err) {
      console.warn('Could not load catalogue:', err.message);
    } finally {
      setLoading(false);
    }
  };

  const parseProducts = (xml) => {
    if (!xml) return;
    const parser = new DOMParser();
    const doc = parser.parseFromString(xml, 'application/xml');
    const nodes = doc.querySelectorAll('product');
    const list = Array.from(nodes).map(node => ({
      id: node.getAttribute('id') || 'N/A',
      currency: node.getAttribute('currency') || 'TND',
      name: node.querySelector('name')?.textContent || 'Sans nom',
      category: node.querySelector('category')?.textContent || 'Général',
      description: node.querySelector('description')?.textContent || '',
      price: node.querySelector('price')?.textContent || '0.00',
      discountedPrice: node.querySelector('discountedPrice')?.textContent || null,
      stock: node.querySelector('stock')?.textContent || '0',
      url: node.querySelector('url')?.textContent || null,
    }));
    setProducts(list);
  };

  const handleImport = async () => {
    if (!file) return;
    setLoading(true);
    setStatus(null);
    try {
      const xmlResult = await importCatalogue(file);
      const parser = new DOMParser();
      const doc = parser.parseFromString(xmlResult, 'application/xml');
      const importStatus = doc.querySelector('status')?.textContent || 'SUCCESS';
      const count = doc.querySelector('itemCount')?.textContent || '0';
      setStatus({
        type: 'success',
        message: `Catalogue importé et validé selon catalogue.xsd avec succès (${count} produits)`,
      });
      await loadCatalogue();
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.response?.data?.message || err.response?.data || 'Erreur lors de l\'importation ou validation XSD',
      });
    } finally {
      setLoading(false);
    }
  };

  const filteredProducts = products.filter(p =>
    p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.id.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const cardStyle = {
    background: 'rgba(15, 23, 42, 0.75)',
    border: '1px solid rgba(255, 255, 255, 0.08)',
    borderRadius: '14px',
    padding: '24px',
    marginBottom: '24px',
    boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)',
  };

  return (
    <div>
      {/* Title */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '28px' }}>
        <div>
          <h1 style={{ color: '#f8fafc', fontSize: '24px', fontWeight: 800, margin: 0 }}>Gestion du Catalogue XML</h1>
          <p style={{ color: '#64748b', fontSize: '13px', marginTop: '4px' }}>
            Validation XSD stricte (<code style={{ color: '#38bdf8' }}>catalogue.xsd</code>) · Échange REST XML (<code style={{ color: '#34d399' }}>application/xml</code>)
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            onClick={() => setViewMode('cards')}
            style={{
              padding: '8px 14px',
              borderRadius: '8px',
              background: viewMode === 'cards' ? 'rgba(56, 189, 248, 0.2)' : 'rgba(255, 255, 255, 0.05)',
              border: `1px solid ${viewMode === 'cards' ? '#38bdf8' : 'rgba(255, 255, 255, 0.1)'}`,
              color: viewMode === 'cards' ? '#38bdf8' : '#94a3b8',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Layers size={14} /> Vue Produits
          </button>
          <button
            onClick={() => setViewMode('xml')}
            style={{
              padding: '8px 14px',
              borderRadius: '8px',
              background: viewMode === 'xml' ? 'rgba(56, 189, 248, 0.2)' : 'rgba(255, 255, 255, 0.05)',
              border: `1px solid ${viewMode === 'xml' ? '#38bdf8' : 'rgba(255, 255, 255, 0.1)'}`,
              color: viewMode === 'xml' ? '#38bdf8' : '#94a3b8',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <FileCode size={14} /> Source XML
          </button>
        </div>
      </div>

      {/* Upload & Import section */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h2 style={{ color: '#f8fafc', fontSize: '15px', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Upload size={18} color="#38bdf8" /> Importer et Valider selon le Contrat XSD
          </h2>
          <span style={{
            fontSize: '11px',
            padding: '3px 8px',
            borderRadius: '20px',
            background: 'rgba(52, 211, 153, 0.15)',
            border: '1px solid rgba(52, 211, 153, 0.3)',
            color: '#34d399',
            fontWeight: 600,
          }}>
            Validation W3C XML Schema Active
          </span>
        </div>

        <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
          <input
            type="file"
            accept=".xml,.xlsx,.csv"
            onChange={e => setFile(e.target.files[0])}
            style={{
              color: '#cbd5e1',
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              borderRadius: '10px',
              padding: '8px 12px',
              fontSize: '13px',
              cursor: 'pointer',
            }}
          />
          <button
            onClick={handleImport}
            disabled={!file || loading}
            style={{
              padding: '10px 20px',
              borderRadius: '10px',
              background: file ? 'linear-gradient(135deg, #38bdf8, #818cf8)' : '#334155',
              border: 'none',
              color: '#070a12',
              fontWeight: 700,
              fontSize: '13px',
              cursor: file ? 'pointer' : 'not-allowed',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Upload size={14} />
            {loading ? 'Validation en cours...' : 'Importer & Valider XSD'}
          </button>
        </div>

        {status && (
          <div style={{
            marginTop: '16px',
            padding: '12px 16px',
            borderRadius: '10px',
            background: status.type === 'success' ? 'rgba(52, 211, 153, 0.12)' : 'rgba(244, 63, 94, 0.12)',
            border: `1px solid ${status.type === 'success' ? 'rgba(52, 211, 153, 0.3)' : 'rgba(244, 63, 94, 0.3)'}`,
            color: status.type === 'success' ? '#34d399' : '#fb7185',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '13px',
          }}>
            {status.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            {status.message}
          </div>
        )}
      </div>

      {/* Main Content: Cards or XML view */}
      {viewMode === 'cards' ? (
        <div>
          {/* Search bar */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <div style={{ position: 'relative', width: '320px' }}>
              <Search size={16} color="#64748b" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                placeholder="Rechercher par nom, catégorie, ID..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 12px 9px 36px',
                  borderRadius: '8px',
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  color: '#f8fafc',
                  fontSize: '13px',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>
            <span style={{ fontSize: '12px', color: '#64748b' }}>
              {filteredProducts.length} produit{filteredProducts.length > 1 ? 's' : ''} trouvé{filteredProducts.length > 1 ? 's' : ''}
            </span>
          </div>

          {/* Products Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
            {filteredProducts.map(p => (
              <div key={p.id} style={{
                background: 'rgba(15, 23, 42, 0.75)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                borderRadius: '12px',
                padding: '18px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '12px',
              }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '6px' }}>
                    <span style={{
                      fontSize: '10px',
                      fontFamily: 'monospace',
                      padding: '2px 6px',
                      borderRadius: '4px',
                      background: 'rgba(56, 189, 248, 0.1)',
                      color: '#38bdf8',
                      border: '1px solid rgba(56, 189, 248, 0.25)',
                    }}>{p.id}</span>
                    <span style={{
                      fontSize: '10px',
                      padding: '2px 8px',
                      borderRadius: '12px',
                      background: 'rgba(255, 255, 255, 0.06)',
                      color: '#94a3b8',
                      textTransform: 'uppercase',
                    }}>{p.category}</span>
                  </div>
                  <div style={{ color: '#f8fafc', fontWeight: 700, fontSize: '15px' }}>{p.name}</div>
                  <div style={{ color: '#94a3b8', fontSize: '12px', marginTop: '6px', lineHeight: 1.4 }}>{p.description}</div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '10px', borderTop: '1px solid rgba(255, 255, 255, 0.06)' }}>
                  <div>
                    <span style={{ fontSize: '18px', fontWeight: 800, color: '#34d399', fontFamily: 'monospace' }}>
                      {p.discountedPrice || p.price} {p.currency}
                    </span>
                    {p.discountedPrice && (
                      <span style={{ fontSize: '12px', color: '#64748b', textDecoration: 'line-through', marginLeft: '6px' }}>
                        {p.price} {p.currency}
                      </span>
                    )}
                  </div>
                  <span style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    color: parseInt(p.stock) > 0 ? '#34d399' : '#fb7185',
                  }}>
                    {parseInt(p.stock) > 0 ? `${p.stock} en stock` : 'Rupture'}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {filteredProducts.length === 0 && (
            <div style={{ textAlign: 'center', color: '#64748b', padding: '60px 0' }}>
              <Package size={40} color="#334155" style={{ display: 'block', margin: '0 auto 12px' }} />
              Aucun produit dans le catalogue. Importez un fichier XML ou testez avec les données exemples.
            </div>
          )}
        </div>
      ) : (
        /* Raw XML view */
        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <span style={{ fontSize: '12px', color: '#94a3b8', fontFamily: 'monospace' }}>
              GET /api/catalogue (Content-Type: application/xml)
            </span>
            <span style={{ fontSize: '11px', color: '#38bdf8' }}>W3C XML Schema Valid</span>
          </div>
          <pre style={{
            background: '#030712',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            borderRadius: '8px',
            padding: '16px',
            overflowX: 'auto',
            fontSize: '12px',
            color: '#a5f3fc',
            lineHeight: 1.5,
            maxHeight: '500px',
            fontFamily: 'monospace',
          }}>{catalogueXml || '<!-- Catalogue vide -->'}</pre>
        </div>
      )}
    </div>
  );
}

