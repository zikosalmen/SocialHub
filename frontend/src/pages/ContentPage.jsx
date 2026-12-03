import { useState } from 'react';
import { generatePost } from '../api/contentApi';
import { Sparkles, Copy, CheckCheck, AlertCircle } from 'lucide-react';
import ModernSelect from '../components/ModernSelect';

const LANGUAGE_OPTIONS = [
  { value: 'fr', label: '🇫🇷 Français' },
  { value: 'en', label: '🇬🇧 English' },
  { value: 'ar', label: '🇹🇳 العربية' },
];

const VARIANT_OPTIONS = [
  { value: 1, label: '1 version' },
  { value: 2, label: '2 versions' },
  { value: 3, label: '3 versions' },
  { value: 4, label: '4 versions' },
  { value: 5, label: '5 versions' },
];

export default function ContentPage() {
  const [objective, setObjective] = useState('');
  const [language, setLanguage] = useState('fr');
  const [variants, setVariants] = useState(3);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(null);

  const handleGenerate = async () => {
    if (!objective.trim()) return;
    setLoading(true);
    setError('');
    setResults([]);

    try {
      const xml = await generatePost({ objective, language, variants });
      const parser = new DOMParser();
      const doc = parser.parseFromString(xml, 'application/xml');
      const variantNodes = doc.querySelectorAll('variant');
      const parsed = Array.from(variantNodes).map(v => ({
        id: v.querySelector('variantId')?.textContent || 'variant-1',
        body: v.querySelector('body')?.textContent || '',
      }));

      if (parsed.length === 0) {
        setError('Aucune publication n’a pu être créée. Vérifiez que votre catalogue contient des produits.');
      } else {
        setResults(parsed);
      }
    } catch {
      setError('Impossible de préparer vos publications pour le moment. Réessayez dans un instant.');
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
    background: 'var(--card-bg)',
    border: '1px solid var(--card-border)',
    borderRadius: '16px',
    padding: 'clamp(16px, 2.5vw, 24px)',
    marginBottom: '24px',
    boxShadow: 'var(--shadow-card)',
  };

  return (
    <div style={{ width: '100%', padding: 'clamp(14px, 2.5vw, 40px)', boxSizing: 'border-box' }}>
      <div style={{ marginBottom: '28px' }}>
        <h1 style={{ color: 'var(--text-primary)', fontSize: '26px', fontWeight: 800, margin: 0 }}>Créer une publication</h1>
        <p style={{ color: 'var(--text-secondary)', fontSize: '13px', marginTop: '4px' }}>
          Préparez un message pour votre page Facebook en quelques secondes.
        </p>
      </div>

      {/* Generation Form */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <label style={{ color: 'var(--text-primary)', fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '8px' }}>
              Que souhaitez-vous partager ?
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
                background: 'var(--input-bg)',
                border: '1px solid var(--input-border)',
                color: 'var(--text-primary)',
                fontSize: '13px',
                resize: 'vertical',
                outline: 'none',
                boxSizing: 'border-box',
                fontFamily: 'inherit',
                lineHeight: 1.5,
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <div style={{ flex: '1 1 160px', minWidth: 0 }}>
              <label style={{ color: 'var(--text-secondary)', fontSize: '12px', fontWeight: 600, display: 'block', marginBottom: '6px' }}>
                Langue du Contenu
              </label>
              <ModernSelect
                value={language}
                onChange={setLanguage}
                options={LANGUAGE_OPTIONS}
                width="100%"
                ariaLabel="Langue de la publication"
              />
            </div>

            <div style={{ flex: '1 1 150px', minWidth: 0 }}>
              <label style={{ color: 'var(--text-secondary)', fontSize: '12px', fontWeight: 600, display: 'block', marginBottom: '6px' }}>
                Nombre de versions
              </label>
              <ModernSelect
                value={variants}
                onChange={setVariants}
                options={VARIANT_OPTIONS}
                width="100%"
                ariaLabel="Nombre de versions"
              />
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
              {loading ? 'Préparation en cours…' : 'Créer mes versions'}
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

      {/* Results Variants Cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {results.map((v, i) => (
          <div key={v.id} style={{
            background: 'var(--card-bg)',
            border: '1px solid rgba(129, 140, 248, 0.25)',
            borderRadius: '14px',
            padding: 'clamp(16px, 2.5vw, 22px)',
            boxShadow: 'var(--shadow-card)',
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
                  Version {i + 1}
                </span>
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

            <p dir="auto" style={{
              color: 'var(--text-primary)',
              fontSize: '14px',
              lineHeight: 1.6,
              margin: 0,
              whiteSpace: 'pre-line',
              overflowWrap: 'anywhere',
            }}>
              {v.body}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

