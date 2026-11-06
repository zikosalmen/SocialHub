import { useState } from 'react';
import { processMessage } from '../api/inboxApi';
import { MessageSquare, Send, User, Bot, AlertTriangle, Code2, ShieldCheck, Sparkles } from 'lucide-react';

function MessageBubble({ role, text, action, confidence, rawXml }) {
  const isBot = role === 'bot';
  const isHandoff = action === 'HUMAN_HANDOFF' || action === 'SAFETY_REVIEW';
  const color = isHandoff ? '#fbbf24' : '#38bdf8';
  const [showXml, setShowXml] = useState(false);

  return (
    <div style={{ display: 'flex', gap: '12px', justifyContent: isBot ? 'flex-start' : 'flex-end', marginBottom: '16px' }}>
      {isBot && (
        <div style={{
          width: '32px',
          height: '32px',
          borderRadius: '50%',
          background: `${color}18`,
          border: `1px solid ${color}40`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}>
          {isHandoff ? <AlertTriangle size={16} color={color} /> : <Bot size={16} color={color} />}
        </div>
      )}

      <div style={{
        maxWidth: '75%',
        padding: '12px 16px',
        borderRadius: isBot ? '4px 14px 14px 14px' : '14px 4px 14px 14px',
        background: isBot ? 'rgba(15, 23, 42, 0.85)' : 'rgba(56, 189, 248, 0.15)',
        border: `1px solid ${isBot ? 'rgba(255, 255, 255, 0.1)' : 'rgba(56, 189, 248, 0.3)'}`,
        color: '#f8fafc',
        fontSize: '13px',
        lineHeight: 1.5,
        boxShadow: '0 4px 16px rgba(0, 0, 0, 0.2)',
      }}>
        <div>{text}</div>

        {isBot && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            marginTop: '8px',
            paddingTop: '6px',
            borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            fontSize: '11px',
            color: '#64748b',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{
                color: isHandoff ? '#fbbf24' : '#34d399',
                fontWeight: 600,
                background: isHandoff ? 'rgba(251, 191, 36, 0.1)' : 'rgba(52, 211, 153, 0.1)',
                padding: '2px 6px',
                borderRadius: '4px',
              }}>
                {action || 'RÉPONSE'}
              </span>
              {confidence !== undefined && (
                <span>Confiance : <strong>{(confidence * 100).toFixed(0)}%</strong></span>
              )}
            </div>
            {rawXml && (
              <button
                onClick={() => setShowXml(!showXml)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#38bdf8',
                  fontSize: '10px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <Code2 size={12} /> {showXml ? 'Masquer XML' : 'Voir XML'}
              </button>
            )}
          </div>
        )}

        {showXml && rawXml && (
          <pre style={{
            marginTop: '8px',
            background: '#030712',
            padding: '8px',
            borderRadius: '6px',
            fontSize: '10px',
            color: '#38bdf8',
            overflowX: 'auto',
            fontFamily: 'monospace',
          }}>{rawXml}</pre>
        )}
      </div>

      {!isBot && (
        <div style={{
          width: '32px',
          height: '32px',
          borderRadius: '50%',
          background: 'rgba(56, 189, 248, 0.2)',
          border: '1px solid rgba(56, 189, 248, 0.4)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}>
          <User size={16} color="#38bdf8" />
        </div>
      )}
    </div>
  );
}

export default function InboxPage() {
  const [messages, setMessages] = useState([
    {
      role: 'bot',
      text: 'Bonjour ! Je suis le moteur PagePilot IA relié au service REST XML. Posez une question sur les produits de votre catalogue pour tester le RAG déterministe.',
      action: 'INIT',
      confidence: 1.0,
    }
  ]);
  const [input, setInput] = useState('');
  const [language, setLanguage] = useState('fr');
  const [loading, setLoading] = useState(false);

  const handleSend = async () => {
    if (!input.trim() || loading) return;
    const userText = input.trim();
    const userMsg = { role: 'user', text: userText };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const xml = await processMessage({
        messageId: `msg-${Date.now()}`,
        body: userText,
        language,
      });

      const parser = new DOMParser();
      const doc = parser.parseFromString(xml, 'application/xml');
      const action = doc.querySelector('action')?.textContent || 'DRAFT';
      const reply = doc.querySelector('replyText')?.textContent || 'Aucune réponse générée.';
      const confidence = parseFloat(doc.querySelector('confidence')?.textContent || '0');

      setMessages(prev => [...prev, {
        role: 'bot',
        text: reply,
        action,
        confidence,
        rawXml: xml,
      }]);
    } catch (err) {
      setMessages(prev => [...prev, {
        role: 'bot',
        text: 'Erreur lors de la communication avec le endpoint REST /api/inbox/process.',
        action: 'ERROR',
        confidence: 0,
      }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div style={{ marginBottom: '24px' }}>
        <h1 style={{ color: '#f8fafc', fontSize: '24px', fontWeight: 800, margin: 0 }}>Messagerie Client & IA Groundée</h1>
        <p style={{ color: '#64748b', fontSize: '13px', marginTop: '4px' }}>
          Endpoint REST <code style={{ color: '#38bdf8' }}>POST /api/inbox/process</code> (Content-Type: <code style={{ color: '#34d399' }}>application/xml</code>) · RAG XPath 1.0
        </p>
      </div>

      <div style={{
        background: 'rgba(15, 23, 42, 0.75)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: '16px',
        display: 'flex',
        flexDirection: 'column',
        height: '540px',
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.4)',
      }}>
        {/* Chat Messages */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '24px' }}>
          {messages.map((m, i) => <MessageBubble key={i} {...m} />)}
          {loading && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#38bdf8', fontSize: '12px' }}>
              <Sparkles size={14} className="animate-spin" />
              Évaluation du message et recherche XPath dans le catalogue XML...
            </div>
          )}
        </div>

        {/* Input Bar */}
        <div style={{
          padding: '16px 20px',
          borderTop: '1px solid rgba(255, 255, 255, 0.08)',
          background: 'rgba(7, 10, 18, 0.6)',
          display: 'flex',
          gap: '12px',
          alignItems: 'center',
          borderRadius: '0 0 16px 16px',
        }}>
          <select
            value={language}
            onChange={e => setLanguage(e.target.value)}
            style={{
              padding: '10px 12px',
              borderRadius: '8px',
              background: 'rgba(255, 255, 255, 0.05)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              color: '#f8fafc',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <option value="fr">🇫🇷 FR</option>
            <option value="en">🇬🇧 EN</option>
            <option value="ar">🇹🇳 AR</option>
          </select>

          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSend()}
            placeholder="Ex : Avez-vous du pain complet au levain en stock ce matin ?"
            style={{
              flex: 1,
              padding: '12px 16px',
              borderRadius: '10px',
              background: 'rgba(255, 255, 255, 0.05)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              color: '#f8fafc',
              fontSize: '13px',
              outline: 'none',
            }}
          />

          <button
            onClick={handleSend}
            disabled={loading || !input.trim()}
            style={{
              padding: '12px 20px',
              borderRadius: '10px',
              background: input.trim() ? 'linear-gradient(135deg, #38bdf8, #818cf8)' : '#334155',
              border: 'none',
              color: '#070a12',
              fontWeight: 700,
              fontSize: '13px',
              cursor: input.trim() ? 'pointer' : 'not-allowed',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              boxShadow: input.trim() ? '0 4px 16px rgba(56, 189, 248, 0.3)' : 'none',
            }}
          >
            <Send size={14} /> Envoyer XML
          </button>
        </div>
      </div>
    </div>
  );
}

