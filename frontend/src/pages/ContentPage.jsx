import { useState } from 'react';
import { generatePost } from '../api/contentApi';
import { Sparkles, Copy, CheckCheck, Code2, AlertCircle, FileText } from 'lucide-react';

export default function ContentPage() {
  const [objective, setObjective] = useState('');
  const [language, setLanguage] = useState('fr');
  const [variants, setVariants] = useState(3);
  const [results, setResults] = useState([]);
  const [rawXml, setRawXml] = useState('');
  const [showXml, setShowXml] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(null);

  const handleGenerate = async () => {
    if (!objective.trim()) return;
    setLoading(true);
    setError('');
    setResults([]);
    setRawXml('');

    try {
      const xml = await generatePost({ objective, language, variants });
      setRawXml(xml);

      const parser = new DOMParser();
      const doc = parser.parseFromString(xml, 'application/xml');
      const variantNodes = doc.querySelectorAll('variant');
      const parsed = Array.from(variantNodes).map(v => ({
        id: v.querySelector('variantId')?.textContent || 'variant-1',
        body: v.querySelector('body')?.textContent || '',
      }));

      if (parsed.length === 0) {
        setError('Aucune variante générée. Assurez-vous d\'avoir importé un catalogue XML valide au préalable.');
      } else {
        setResults(parsed);
      }
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data || 'Erreur lors de la génération. Le service REST ou le catalogue est indisponible.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (text, idx) => {
    navigator.clipboard.writeText(text);
    setCopied(idx);
    setTimeout(() => setCopied(null), 2000);
  };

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
      <div style={{ marginBottom: '28px' }}>
        <h1 style={{ color: '#f8fafc', fontSize: '24px', fontWeight: 800, margin: 0 }}>Générateur de Publications Facebook IA</h1>
        <p style={{ color: '#64748b', fontSize: '13px', marginTop: '4px' }}>
          Endpoint REST <code style={{ color: '#38bdf8' }}>POST /api/content/generate-post</code> · Contrat XML ancré sur le catalogue
        </p>
      </div>

      {/* Generation Form */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <label style={{ color: '#cbd5e1', fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '8px' }}>
              Objectif Marketing de la Publication
            </label>
            <textarea
              value={objective}
              onChange={e => setObjective(e.target.value)}
              rows={3}
              placeholder="Ex : Promouvoir notre pain complet au levain artisanal et nos gâteaux aux dattes pour les fêtes de fin de semaine..."
              style={{
                width: '100%',
                padding: '12px 16px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.05)',
                border: '1px solid rgba(255, 255, 255, 0.12)',
                color: '#f8fafc',
                fontSize: '13px',
                resize: 'vertical',
                outline: 'none',
                boxSizing: 'border-box',
                fontFamily: 'inherit',
                lineHeight: 1.5,
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div>
              <label style={{ color: '#94a3b8', fontSize: '12px', fontWeight: 600, display: 'block', marginBottom: '6px' }}>
                Langue du Contenu
              </label>
              <select
                value={language}
                onChange={e => setLanguage(e.target.value)}
                style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  color: '#f8fafc',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <option value="fr">🇫🇷 Français</option>
                <option value="en">🇬🇧 English</option>
                <option value="ar">🇹🇳 العربية (RTL)</option>
              </select>
            </div>

            <div>
              <label style={{ color: '#94a3b8', fontSize: '12px', fontWeight: 600, display: 'block', marginBottom: '6px' }}>
                Nombre de Variantes
              </label>
              <select
                value={variants}
                onChange={e => setVariants(Number(e.target.value))}
                style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  color: '#f8fafc',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {[1, 2, 3, 4, 5].map(n => (
                  <option key={n} value={n}>{n} variante{n > 1 ? 's' : ''}</option>
                ))}
              </select>
            </div>

            <button
              onClick={handleGenerate}
              disabled={!objective.trim() || loading}
              style={{
                padding: '11px 24px',
                borderRadius: '10px',
                background: objective.trim() ? 'linear-gradient(135deg, #38bdf8, #818cf8)' : '#334155',
                border: 'none',
                color: '#070a12',
                fontWeight: 700,
                fontSize: '13px',
                cursor: objective.trim() ? 'pointer' : 'not-allowed',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: objective.trim() ? '0 4px 16px rgba(56, 189, 248, 0.3)' : 'none',
              }}
            >
              <Sparkles size={16} />
              {loading ? 'Génération XML en cours...' : 'Générer Variantes'}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div style={{
          padding: '14px 18px',
          borderRadius: '10px',
          marginBottom: '20px',
          background: 'rgba(244, 63, 94, 0.12)',
          border: '1px solid rgba(244, 63, 94, 0.3)',
          color: '#fb7185',
          fontSize: '13px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
        }}>
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      {/* Raw XML inspect button if available */}
      {rawXml && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '12px' }}>
          <button
            onClick={() => setShowXml(!showXml)}
            style={{
              background: 'none',
              border: 'none',
              color: '#38bdf8',
              fontSize: '12px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <Code2 size={14} />
            {showXml ? 'Masquer le flux XML brut' : 'Inspecter la réponse REST XML brute'}
          </button>
        </div>
      )}

      {showXml && rawXml && (
        <div style={{ ...cardStyle, background: '#030712' }}>
          <pre style={{
            fontSize: '11px',
            color: '#34d399',
            lineHeight: 1.5,
            overflowX: 'auto',
            fontFamily: 'monospace',
          }}>{rawXml}</pre>
        </div>
      )}

      {/* Results Variants Cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {results.map((v, i) => (
          <div key={v.id} style={{
            background: 'rgba(15, 23, 42, 0.75)',
            border: '1px solid rgba(129, 140, 248, 0.25)',
            borderRadius: '14px',
            padding: '22px',
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.25)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '3px 10px',
                  borderRadius: '20px',
                  background: 'rgba(129, 140, 248, 0.15)',
                  border: '1px solid rgba(129, 140, 248, 0.3)',
                  color: '#a5b4fc',
                  textTransform: 'uppercase',
                }}>
                  Variante {i + 1}
                </span>
                <span style={{ fontSize: '11px', color: '#64748b', fontFamily: 'monospace' }}>{v.id}</span>
              </div>

              <button
                onClick={() => handleCopy(v.body, i)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: 600,
                  background: 'rgba(255, 255, 255, 0.05)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                  color: copied === i ? '#34d399' : '#cbd5e1',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                {copied === i ? <CheckCheck size={14} color="#34d399" /> : <Copy size={14} />}
                {copied === i ? 'Copié !' : 'Copier'}
              </button>
            </div>

            <p style={{
              color: '#f8fafc',
              fontSize: '14px',
              lineHeight: 1.6,
              margin: 0,
              whiteSpace: 'pre-line',
            }}>
              {v.body}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

