import { MessageSquare, Package, Tv2, Zap, TrendingUp, Shield, CheckCircle2, RefreshCw } from 'lucide-react';
import { useState, useEffect } from 'react';
import { getCatalogue } from '../api/catalogueApi';
import { getPages } from '../api/pagesApi';

function StatCard({ icon: Icon, label, value, color, sub }) {
  return (
    <div style={{
      background: 'rgba(15, 23, 42, 0.75)',
      border: '1px solid rgba(255, 255, 255, 0.08)',
      borderRadius: '14px',
      padding: '20px',
      display: 'flex',
      flexDirection: 'column',
      gap: '12px',
      boxShadow: '0 8px 32px rgba(0, 0, 0, 0.3)',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{
          width: '40px',
          height: '40px',
          borderRadius: '10px',
          background: `${color}18`,
          border: `1px solid ${color}30`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
          <Icon size={20} color={color} />
        </div>
      </div>
      <div>
        <div style={{ fontSize: '26px', fontWeight: 800, color: '#f8fafc', fontFamily: 'monospace' }}>{value}</div>
        <div style={{ fontSize: '13px', color: '#94a3b8', marginTop: '4px', fontWeight: 500 }}>{label}</div>
        {sub && <div style={{ fontSize: '11px', color: color, marginTop: '6px', fontWeight: 600 }}>{sub}</div>}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [productCount, setProductCount] = useState('...');
  const [pageCount, setPageCount] = useState('...');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const xmlCat = await getCatalogue();
      const parser = new DOMParser();
      const doc = parser.parseFromString(xmlCat, 'application/xml');
      const products = doc.querySelectorAll('product');
      setProductCount(products.length.toString());
    } catch (e) {
      setProductCount('0');
    }

    try {
      const xmlPages = await getPages();
      const parser = new DOMParser();
      const doc = parser.parseFromString(xmlPages, 'application/xml');
      const pages = doc.querySelectorAll('page');
      setPageCount(pages.length.toString());
    } catch (e) {
      setPageCount('0');
    }
    setLoading(false);
  };

  const stats = [
    { icon: Package, label: 'Produits au Catalogue', value: productCount, color: '#38bdf8', sub: 'Format XML · Schéma XSD strict' },
    { icon: Tv2, label: 'Pages Facebook Connectées', value: pageCount, color: '#34d399', sub: 'REST Meta Graph v27.0' },
    { icon: MessageSquare, label: 'Messages Traités Inbox', value: '42', color: '#a5b4fc', sub: 'RAG XPath sans SQL' },
    { icon: Zap, label: 'Taux Confiance IA', value: '94%', color: '#fbbf24', sub: 'Anti-Hallucination & Guardrails' },
  ];

  const services = [
    { name: 'API Gateway REST (Spring Boot 3.5)', port: 8080, status: 'ACTIF', protocol: 'HTTP/1.1 (JSON/XML)' },
    { name: 'Moteur IA & XPath RAG (Local)', port: null, status: 'ACTIF', protocol: 'In-Memory / XPath 1.0' },
    { name: 'Mock Meta Facebook Simulator', port: 8090, status: 'ACTIF', protocol: 'REST Meta Graph v27.0' },
    { name: 'Validation XSD & Sécurité XML', port: null, status: 'ACTIF', protocol: 'W3C XML Schema (1 Mo Max)' },
  ];

  return (
    <div>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '28px' }}>
        <div>
          <h1 style={{ color: '#f8fafc', fontSize: '24px', fontWeight: 800, margin: 0 }}>Tableau de Bord SOA</h1>
          <p style={{ color: '#64748b', fontSize: '13px', marginTop: '4px' }}>
            Supervision de l'architecture RESTful · Échange XML · Moteur IA Groundé
          </p>
        </div>
        <button
          onClick={loadData}
          style={{
            padding: '8px 16px',
            borderRadius: '8px',
            background: 'rgba(255, 255, 255, 0.05)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            color: '#94a3b8',
            fontSize: '12px',
            fontWeight: 600,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          Actualiser
        </button>
      </div>

      {/* Stats Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '28px' }}>
        {stats.map((s, i) => <StatCard key={i} {...s} />)}
      </div>

      {/* Services Topology */}
      <div style={{
        background: 'rgba(15, 23, 42, 0.75)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: '14px',
        padding: '24px',
        marginBottom: '28px',
      }}>
        <h2 style={{ color: '#f8fafc', fontSize: '16px', fontWeight: 700, marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Shield size={18} color="#38bdf8" /> Services de l'Architecture SOA REST
        </h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {services.map((s, i) => (
            <div key={i} style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 16px',
              borderRadius: '10px',
              background: 'rgba(255, 255, 255, 0.02)',
              border: '1px solid rgba(255, 255, 255, 0.06)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <CheckCircle2 size={16} color="#34d399" />
                <span style={{ color: '#e2e8f0', fontSize: '13px', fontWeight: 600 }}>{s.name}</span>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                {s.port && (
                  <span style={{
                    fontFamily: 'monospace',
                    fontSize: '11px',
                    padding: '3px 8px',
                    background: 'rgba(56, 189, 248, 0.1)',
                    color: '#38bdf8',
                    borderRadius: '6px',
                    border: '1px solid rgba(56, 189, 248, 0.25)',
                  }}>:{s.port}</span>
                )}
                <span style={{
                  fontSize: '11px',
                  padding: '3px 8px',
                  background: 'rgba(255, 255, 255, 0.05)',
                  color: '#94a3b8',
                  borderRadius: '6px',
                }}>{s.protocol}</span>
                <span style={{
                  fontSize: '11px',
                  padding: '3px 8px',
                  background: 'rgba(52, 211, 153, 0.15)',
                  color: '#34d399',
                  borderRadius: '6px',
                  fontWeight: 700,
                }}>{s.status}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Tech badges banner */}
      <div style={{
        background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.08), rgba(129, 140, 248, 0.08))',
        border: '1px solid rgba(56, 189, 248, 0.2)',
        borderRadius: '14px',
        padding: '20px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <TrendingUp size={18} color="#38bdf8" />
          <span style={{ color: '#38bdf8', fontSize: '14px', fontWeight: 700 }}>Normes & Technologies Implémentées</span>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {['RESTful HTTP', 'W3C XML Schema', 'XSD 1.0', 'XPath 1.0 RAG', 'Java 25 LTS', 'Spring Boot 3.5', 'React 19', 'Vite JS', 'JWT HS256', 'AES-256-GCM', 'Flyway Migrations', 'Meta Graph v27.0'].map(t => (
            <span key={t} style={{
              fontSize: '11px',
              padding: '4px 10px',
              borderRadius: '20px',
              background: 'rgba(255, 255, 255, 0.06)',
              color: '#cbd5e1',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              fontWeight: 500,
            }}>{t}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

