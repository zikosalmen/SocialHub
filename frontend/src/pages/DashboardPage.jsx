import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight, FileText, MessageSquare, Package,
  Plus, RefreshCw, Tv2, Zap,
} from 'lucide-react';
import { getCatalogue } from '../api/catalogueApi';
import { getPages } from '../api/pagesApi';

function countItems(source, itemName) {
  const document = new DOMParser().parseFromString(source, 'application/xml');
  return document.querySelectorAll(itemName).length;
}

function SummaryCard({ icon: Icon, label, value, href, action }) {
  return (
    <Link className="summary-card" to={href}>
      <span className="summary-icon"><Icon size={19} /></span>
      <span className="summary-copy">
        <span className="summary-label">{label}</span>
        <strong className="summary-value">{value}</strong>
        <span className="summary-action">{action}<ArrowUpRight size={14} /></span>
      </span>
    </Link>
  );
}

function QuickAction({ icon: Icon, title, description, href, tone = 'blue' }) {
  return (
    <Link className={`quick-action quick-action-${tone}`} to={href}>
      <span className="quick-action-icon"><Icon size={18} /></span>
      <span className="quick-action-copy">
        <strong>{title}</strong>
        <span>{description}</span>
      </span>
      <ArrowUpRight className="quick-action-arrow" size={17} />
    </Link>
  );
}

export default function DashboardPage() {
  const [productCount, setProductCount] = useState('—');
  const [pageCount, setPageCount] = useState('—');
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    setLoading(true);
    const [catalogueResult, pagesResult] = await Promise.allSettled([
      getCatalogue(),
      getPages(),
    ]);

    setProductCount(catalogueResult.status === 'fulfilled'
      ? countItems(catalogueResult.value, 'product')
      : '—');
    setPageCount(pagesResult.status === 'fulfilled'
      ? countItems(pagesResult.value, 'page')
      : '—');
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  return (
    <div className="overview-page">
      <section className="welcome-panel">
        <div className="welcome-copy">
          <span className="eyebrow">PAGEPILOT</span>
          <h1>Bienvenue dans votre espace</h1>
          <p>Retrouvez vos produits, vos pages et vos publications au même endroit.</p>
          <Link className="primary-action" to="/content">
            <Plus size={17} /> Créer une publication
          </Link>
        </div>
        <div className="welcome-orbit" aria-hidden="true">
          <span className="orbit orbit-one" />
          <span className="orbit orbit-two" />
          <span className="orbit-center"><Zap size={28} fill="currentColor" /></span>
        </div>
      </section>

      <div className="section-heading">
        <div>
          <h2>Votre activité</h2>
          <p>Un aperçu de ce qui est prêt à être utilisé.</p>
        </div>
        <button className="quiet-action" type="button" onClick={loadData} disabled={loading}>
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          Actualiser
        </button>
      </div>

      <section className="summary-grid" aria-label="Résumé de l’activité">
        <SummaryCard
          icon={Package}
          label="Produits"
          value={productCount}
          href="/catalogue"
          action="Voir le catalogue"
        />
        <SummaryCard
          icon={Tv2}
          label="Pages Facebook"
          value={pageCount}
          href="/pages"
          action="Gérer les pages"
        />
      </section>

      <section className="quick-actions-section">
        <div className="section-heading compact-heading">
          <div>
            <h2>Que souhaitez-vous faire ?</h2>
            <p>Accédez rapidement aux tâches courantes.</p>
          </div>
        </div>
        <div className="quick-action-grid">
          <QuickAction
            icon={Package}
            title="Ajouter des produits"
            description="Importez ou mettez à jour votre catalogue."
            href="/catalogue"
          />
          <QuickAction
            icon={MessageSquare}
            title="Répondre aux messages"
            description="Retrouvez les échanges avec vos clients."
            href="/inbox"
            tone="mint"
          />
          <QuickAction
            icon={FileText}
            title="Préparer une publication"
            description="Rédigez un nouveau message pour vos clients."
            href="/content"
            tone="violet"
          />
        </div>
      </section>
    </div>
  );
}
