import { useEffect, useState } from 'react';
import {
  AlertCircle, CheckCircle2, ExternalLink, Eye, EyeOff,
  KeyRound, Play, Save, Sparkles,
} from 'lucide-react';
import { keysApi } from '../api/keysApi';
import ModernSelect from '../components/ModernSelect';
import metaStep1Img from '../assets/meta-step1-home.png';
import metaStep2Img from '../assets/meta-step2-create-app.jpg';
import metaStep3Img from '../assets/meta-step3-tools-menu.jpg';
import metaStep4Img from '../assets/meta-step4-graph-explorer.jpg';
import metaStep5Img from '../assets/meta-step5-generate-token.jpg';
import metaStep6Img from '../assets/meta-step6-page-id.jpg';
import geminiStep1Img from '../assets/gemini-step1-home.png';
import geminiStep2Img from '../assets/gemini-step2-get-api-key.jpg';
import geminiStep3Img from '../assets/gemini-step3-create-key.jpg';

const Facebook = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
  </svg>
);

const GOOGLE_SETUP_URL = 'https://aistudio.google.com/app/apikey';
const FACEBOOK_SETUP_URL = 'https://developers.facebook.com/tools/explorer/';

function fallbackModels(provider) {
  if (provider === 'gemini') {
    return [
      { value: 'gemini-1.5-flash' },
      { value: 'gemini-1.5-pro' },
    ];
  }
  if (provider === 'openai') {
    return [
      { value: 'gpt-4o-mini' },
      { value: 'gpt-4o' },
    ];
  }
  return [{ value: 'demo-model' }];
}

function suggestedModel(models) {
  return models.find(model => /flash|mini/i.test(model.value)) || models[0];
}

function modelChoices(models) {
  const quick = suggestedModel(models);
  const detailed = models.find(model => model !== quick && /pro|gpt-4o/i.test(model.value))
    || models.find(model => model !== quick);
  const choices = [];
  if (quick) choices.push({ value: quick.value, label: 'Réponse rapide' });
  if (detailed) choices.push({ value: detailed.value, label: 'Réponse plus détaillée' });
  return choices;
}

const FACEBOOK_GUIDE = {
  id: 'facebook',
  title: 'Guide Facebook',
  intro: 'Suivez les étapes pour relier votre Page à PagePilot.',
  openLabel: 'Ouvrir Facebook',
  href: FACEBOOK_SETUP_URL,
  steps: [
    { title: 'Ouvrez votre espace Facebook', text: 'Connectez-vous avec le compte qui administre votre Page Facebook.', image: metaStep1Img, alt: 'Page d’accueil Facebook for Developers' },
    { title: 'Préparez votre espace', text: 'Ouvrez la gestion de vos applications et créez un espace pour votre entreprise si nécessaire.', image: metaStep2Img, alt: 'Création d’une application Facebook' },
    { title: 'Accédez aux outils', text: 'Dans le menu, ouvrez l’outil qui permet de choisir votre Page Facebook.', image: metaStep3Img, alt: 'Menu des outils Facebook' },
    { title: 'Choisissez votre Page', text: 'Sélectionnez la Page à relier et accordez les autorisations demandées.', image: metaStep4Img, alt: 'Choix d’une Page Facebook' },
    { title: 'Copiez le code d’accès', text: 'Créez le code demandé par Facebook, copiez-le, puis collez-le dans le champ « Code d’accès Facebook » de PagePilot.', image: metaStep5Img, alt: 'Création d’un code d’accès Facebook' },
    { title: 'Ajoutez le code de la Page', text: 'Si Facebook vous le demande, copiez le code de votre Page et ajoutez-le dans les détails facultatifs de PagePilot.', image: metaStep6Img, alt: 'Où trouver le code d’une Page Facebook' },
  ],
};

const GEMINI_GUIDE = {
  id: 'gemini',
  title: 'Guide Google Gemini',
  intro: 'Créez une clé Google et ajoutez-la à PagePilot.',
  openLabel: 'Ouvrir Google AI Studio',
  href: GOOGLE_SETUP_URL,
  steps: [
    { title: 'Ouvrez Google AI Studio', text: 'Connectez-vous avec le compte Google que vous souhaitez utiliser.', image: geminiStep1Img, alt: 'Page d’accueil Google AI Studio' },
    { title: 'Accédez à vos clés', text: 'Ouvrez la rubrique qui permet de créer et gérer vos clés.', image: geminiStep2Img, alt: 'Rubrique des clés dans Google AI Studio' },
    { title: 'Créez votre clé', text: 'Créez une clé, copiez-la et collez-la dans le champ « Clé d’accès Google » de PagePilot.', image: geminiStep3Img, alt: 'Création d’une clé Google Gemini' },
  ],
};

function SetupGuide({ guide }) {
  const [activeStep, setActiveStep] = useState(0);
  const step = guide.steps[activeStep];

  return (
    <details className={`setup-guide setup-guide-${guide.id}`}>
      <summary>
        <span className="setup-guide-icon">{guide.id === 'facebook' ? <Facebook size={18} /> : <Sparkles size={18} />}</span>
        <span className="setup-guide-summary-copy">
          <strong>{guide.title}</strong>
          <small>{guide.intro}</small>
        </span>
        <span className="setup-guide-count">{guide.steps.length} étapes</span>
      </summary>

      <div className="setup-guide-content">
        <nav className="setup-guide-step-list" aria-label={`Étapes du ${guide.title}`}>
          {guide.steps.map((item, index) => (
            <button
              key={item.title}
              type="button"
              className={index === activeStep ? 'is-active' : ''}
              aria-current={index === activeStep ? 'step' : undefined}
              onClick={() => setActiveStep(index)}
            >
              <span>{index + 1}</span>
              {item.title}
            </button>
          ))}
        </nav>

        <div className="setup-guide-current" aria-live="polite">
          <div className="setup-guide-image">
            <img src={step.image} alt={step.alt} loading="lazy" />
          </div>
          <div className="setup-guide-copy">
            <span className="setup-guide-step-count">Étape {activeStep + 1} sur {guide.steps.length}</span>
            <h3>{step.title}</h3>
            <p>{step.text}</p>
            <div className="setup-guide-actions">
              <button type="button" className="secondary-action" onClick={() => setActiveStep(index => Math.max(0, index - 1))} disabled={activeStep === 0}>
                Précédente
              </button>
              <a className="setup-link" href={guide.href} target="_blank" rel="noreferrer">
                {guide.openLabel} <ExternalLink size={13} />
              </a>
              <button type="button" className="secondary-action" onClick={() => setActiveStep(index => Math.min(guide.steps.length - 1, index + 1))} disabled={activeStep === guide.steps.length - 1}>
                Suivante
              </button>
            </div>
          </div>
        </div>
      </div>
    </details>
  );
}

export default function ApiKeysPage() {
  const [config, setConfig] = useState({
    aiProvider: 'gemini',
    aiModel: 'gemini-1.5-flash',
    aiKeyConfigured: false,
    aiKeyMasked: '',
    metaTokenConfigured: false,
    metaTokenMasked: '',
    metaPageId: '',
    metaPageName: '',
  });
  const [aiProvider, setAiProvider] = useState('gemini');
  const [aiModel, setAiModel] = useState('gemini-1.5-flash');
  const [aiKey, setAiKey] = useState('');
  const [facebookCode, setFacebookCode] = useState('');
  const [facebookPageCode, setFacebookPageCode] = useState('');
  const [facebookPageName, setFacebookPageName] = useState('');
  const [showAiKey, setShowAiKey] = useState(false);
  const [showFacebookCode, setShowFacebookCode] = useState(false);
  const [availableModels, setAvailableModels] = useState(fallbackModels('gemini'));
  const [modelsLoading, setModelsLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [testingFacebook, setTestingFacebook] = useState(false);
  const [saveStatus, setSaveStatus] = useState(null);
  const [aiTestResult, setAiTestResult] = useState(null);
  const [facebookTestResult, setFacebookTestResult] = useState(null);

  const loadConfig = async () => {
    setLoading(true);
    try {
      const data = await keysApi.getConfig();
      setConfig(data);
      setAiProvider(data.aiProvider || 'gemini');
      setAiModel(data.aiModel || 'gemini-1.5-flash');
      setFacebookPageCode(data.metaPageId || '');
      setFacebookPageName(data.metaPageName || '');
    } catch {
      setSaveStatus({ type: 'error', message: 'Impossible de charger vos réglages. Actualisez la page et réessayez.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  useEffect(() => {
    if (aiProvider === 'demo') {
      setAvailableModels(fallbackModels('demo'));
      setAiModel('demo-model');
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setModelsLoading(true);
      try {
        const key = aiKey.trim();
        const data = await keysApi.fetchModels(aiProvider, key || undefined);
        if (cancelled) return;
        const models = (data.models || []).map(model => ({ value: model.id }));
        const choices = models.length ? models : fallbackModels(aiProvider);
        setAvailableModels(choices);
        setAiModel(current => choices.some(model => model.value === current)
          ? current
          : (suggestedModel(choices)?.value || choices[0]?.value));
      } catch {
        if (!cancelled) {
          const choices = fallbackModels(aiProvider);
          setAvailableModels(choices);
          setAiModel(current => choices.some(model => model.value === current)
            ? current
            : (suggestedModel(choices)?.value || choices[0]?.value));
        }
      } finally {
        if (!cancelled) setModelsLoading(false);
      }
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [aiProvider, aiKey]);

  const handleSave = async () => {
    setSaving(true);
    setSaveStatus(null);
    try {
      const values = {
        aiProvider,
        aiModel,
        metaPageId: facebookPageCode,
        metaPageName: facebookPageName,
      };
      if (aiKey.trim()) values.aiApiKey = aiKey.trim();
      if (facebookCode.trim()) values.metaAccessToken = facebookCode.trim();

      await keysApi.updateConfig(values);
      setAiKey('');
      setFacebookCode('');
      await loadConfig();
      setSaveStatus({ type: 'success', message: 'Vos réglages ont été enregistrés.' });
    } catch {
      setSaveStatus({ type: 'error', message: 'L’enregistrement a échoué. Vérifiez les informations et réessayez.' });
    } finally {
      setSaving(false);
    }
  };

  const handleTestAi = async () => {
    setTestingAi(true);
    setAiTestResult(null);
    try {
      const result = await keysApi.testAi({
        provider: aiProvider,
        apiKey: aiKey,
        model: aiModel,
      });
      setAiTestResult({
        success: Boolean(result.success),
        message: result.success
          ? 'La connexion fonctionne.'
          : 'Connexion impossible. Vérifiez la clé puis réessayez.',
      });
    } catch {
      setAiTestResult({ success: false, message: 'Connexion impossible. Vérifiez la clé puis réessayez.' });
    } finally {
      setTestingAi(false);
    }
  };

  const handleTestFacebook = async () => {
    setTestingFacebook(true);
    setFacebookTestResult(null);
    try {
      const result = await keysApi.testMeta({
        accessToken: facebookCode,
        pageId: facebookPageCode,
      });
      const success = Boolean(result.success);
      setFacebookTestResult({
        success,
        message: success
          ? `La page ${result.pageName || facebookPageName || 'Facebook'} est prête.`
          : 'Connexion impossible. Vérifiez le code d’accès puis réessayez.',
        suggestedPageId: result.pageId || result.suggestedPageId,
        suggestedPageName: result.pageName || result.suggestedPageName,
      });
      if (success && result.pageId) setFacebookPageCode(result.pageId);
      if (success && result.pageName) setFacebookPageName(result.pageName);
    } catch {
      setFacebookTestResult({ success: false, message: 'Connexion impossible. Vérifiez le code d’accès puis réessayez.' });
    } finally {
      setTestingFacebook(false);
    }
  };

  const currentModels = availableModels.length ? availableModels : fallbackModels(aiProvider);
  const aiProviderLabel = aiProvider === 'openai' ? 'ChatGPT' : aiProvider === 'demo' ? 'Mode d’essai' : 'Google Gemini';

  return (
    <div className="connections-page">
      <header className="connections-heading">
        <div className="connections-heading-icon"><KeyRound size={22} /></div>
        <div>
          <h1>Connexions</h1>
          <p>Reliez PagePilot à vos outils pour préparer des réponses et des publications.</p>
        </div>
      </header>

      {saveStatus && (
        <div className={`connection-notice ${saveStatus.type}`} role="status">
          {saveStatus.type === 'success' ? <CheckCircle2 size={17} /> : <AlertCircle size={17} />}
          <span>{saveStatus.message}</span>
        </div>
      )}

      <section className="connection-card">
        <div className="connection-card-heading">
          <span className="connection-service-icon assistant"><Sparkles size={19} /></span>
          <div>
            <h2>Assistant de rédaction</h2>
            <p>{config.aiKeyConfigured ? `${aiProviderLabel} est relié.` : 'Choisissez un service pour préparer vos textes.'}</p>
          </div>
          <span className={`connection-state ${config.aiKeyConfigured || aiProvider === 'demo' ? 'connected' : 'needs-setup'}`}>
            {config.aiKeyConfigured || aiProvider === 'demo' ? 'Prêt' : 'À relier'}
          </span>
        </div>

        <div className="connection-fields">
          <div className="connection-field">
            <label>Service de rédaction</label>
            <ModernSelect
              value={aiProvider}
              onChange={value => {
                setAiProvider(value);
                setAiModel(value === 'openai' ? 'gpt-4o-mini' : value === 'demo' ? 'demo-model' : 'gemini-1.5-flash');
              }}
              options={[
                { value: 'gemini', label: 'Google Gemini' },
                { value: 'openai', label: 'ChatGPT' },
                { value: 'demo', label: 'Mode d’essai' },
              ]}
              width="100%"
              ariaLabel="Service de rédaction"
            />
          </div>

          {aiProvider !== 'demo' && (
            <div className="connection-field">
              <div className="field-title-row">
                <label>Style de réponse</label>
                {modelsLoading && <span className="field-hint">Chargement des options…</span>}
              </div>
              <ModernSelect
                value={aiModel}
                onChange={setAiModel}
                options={modelChoices(currentModels)}
                width="100%"
                ariaLabel="Style de réponse"
              />
            </div>
          )}

          {aiProvider !== 'demo' && (
            <div className="connection-field full-width">
              <div className="field-title-row">
                <label htmlFor="writing-key">Clé d’accès {aiProvider === 'gemini' ? 'Google' : 'ChatGPT'}</label>
                <a className="setup-link" href={aiProvider === 'gemini' ? GOOGLE_SETUP_URL : 'https://platform.openai.com/api-keys'} target="_blank" rel="noreferrer">
                  Où la trouver ? <ExternalLink size={13} />
                </a>
              </div>
              <div className="secret-input-wrap">
                <input
                  id="writing-key"
                  type={showAiKey ? 'text' : 'password'}
                  value={aiKey}
                  onChange={event => setAiKey(event.target.value)}
                  placeholder={config.aiKeyConfigured ? `Clé enregistrée (${config.aiKeyMasked}) — collez une nouvelle clé pour la remplacer` : 'Collez votre clé ici'}
                  autoComplete="off"
                />
                <button type="button" className="reveal-button" aria-label={showAiKey ? 'Masquer la clé' : 'Afficher la clé'} onClick={() => setShowAiKey(value => !value)}>
                  {showAiKey ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              <span className="field-hint">Votre clé reste privée et ne sera jamais affichée en entier.</span>
            </div>
          )}
        </div>

        {aiTestResult && (
          <div className={`connection-notice ${aiTestResult.success ? 'success' : 'error'}`} role="status">
            {aiTestResult.success ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{aiTestResult.message}</span>
          </div>
        )}

        <div className="connection-card-actions">
          {aiProvider !== 'demo' && (
            <button className="secondary-action" type="button" onClick={handleTestAi} disabled={testingAi || loading}>
              <Play size={15} /> {testingAi ? 'Vérification…' : 'Vérifier la connexion'}
            </button>
          )}
          <span className="field-hint">{loading ? 'Chargement…' : config.aiKeyConfigured ? `Clé enregistrée : ${config.aiKeyMasked}` : 'Vos réglages seront enregistrés en bas de page.'}</span>
        </div>
      </section>

      <section className="connection-card">
        <div className="connection-card-heading">
          <span className="connection-service-icon facebook"><Facebook size={19} /></span>
          <div>
            <h2>Page Facebook</h2>
            <p>{config.metaTokenConfigured ? (config.metaPageName || 'Votre page est reliée.') : 'Reliez votre page pour gérer les messages et les publications.'}</p>
          </div>
          <span className={`connection-state ${config.metaTokenConfigured ? 'connected' : 'needs-setup'}`}>
            {config.metaTokenConfigured ? 'Reliée' : 'À relier'}
          </span>
        </div>

        <div className="connection-fields">
          <div className="connection-field full-width">
            <div className="field-title-row">
              <label htmlFor="facebook-code">Code d’accès Facebook</label>
              <a className="setup-link" href={FACEBOOK_SETUP_URL} target="_blank" rel="noreferrer">
                Comment le retrouver ? <ExternalLink size={13} />
              </a>
            </div>
            <div className="secret-input-wrap">
              <input
                id="facebook-code"
                type={showFacebookCode ? 'text' : 'password'}
                value={facebookCode}
                onChange={event => setFacebookCode(event.target.value)}
                placeholder={config.metaTokenConfigured ? `Code enregistré (${config.metaTokenMasked}) — collez un nouveau code pour le remplacer` : 'Collez le code fourni par Facebook'}
                autoComplete="off"
              />
              <button type="button" className="reveal-button" aria-label={showFacebookCode ? 'Masquer le code' : 'Afficher le code'} onClick={() => setShowFacebookCode(value => !value)}>
                {showFacebookCode ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            <span className="field-hint">Ce code reste privé et est enregistré de manière sécurisée.</span>
          </div>
        </div>

        <details className="connection-advanced">
          <summary>Ajouter les détails de la page (facultatif)</summary>
          <div className="connection-fields advanced-fields">
            <div className="connection-field">
              <label htmlFor="facebook-page-code">Code de la page</label>
              <input id="facebook-page-code" value={facebookPageCode} onChange={event => setFacebookPageCode(event.target.value)} placeholder="Laissez vide si la page est détectée" />
            </div>
            <div className="connection-field">
              <label htmlFor="facebook-page-name">Nom de la page</label>
              <input id="facebook-page-name" value={facebookPageName} onChange={event => setFacebookPageName(event.target.value)} placeholder="Nom de votre page" />
            </div>
          </div>
        </details>

        {facebookTestResult && (
          <div className={`connection-notice ${facebookTestResult.success ? 'success' : 'error'}`} role="status">
            {facebookTestResult.success ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{facebookTestResult.message}</span>
            {facebookTestResult.suggestedPageId && (
              <button className="inline-action" type="button" onClick={() => {
                setFacebookPageCode(facebookTestResult.suggestedPageId);
                if (facebookTestResult.suggestedPageName) setFacebookPageName(facebookTestResult.suggestedPageName);
                setFacebookTestResult(null);
              }}>
                Utiliser la page détectée
              </button>
            )}
          </div>
        )}

        <div className="connection-card-actions">
          <button className="secondary-action" type="button" onClick={handleTestFacebook} disabled={testingFacebook || loading}>
            <Play size={15} /> {testingFacebook ? 'Vérification…' : 'Vérifier la connexion'}
          </button>
          <span className="field-hint">{config.metaTokenConfigured ? `Code enregistré : ${config.metaTokenMasked}` : 'La page peut être détectée automatiquement.'}</span>
        </div>
      </section>

      <section className="setup-guides" aria-labelledby="setup-guides-title">
        <div className="setup-guides-heading">
          <h2 id="setup-guides-title">Guides pas à pas</h2>
          <p>Retrouvez les instructions illustrées pour relier vos comptes.</p>
        </div>
        <SetupGuide guide={FACEBOOK_GUIDE} />
        <SetupGuide guide={GEMINI_GUIDE} />
      </section>

      <footer className="connection-save-bar">
        <span>Les clés restent masquées après leur enregistrement.</span>
        <button className="primary-action" type="button" onClick={handleSave} disabled={saving || loading}>
          <Save size={16} /> {saving ? 'Enregistrement…' : 'Enregistrer les réglages'}
        </button>
      </footer>
    </div>
  );
}
