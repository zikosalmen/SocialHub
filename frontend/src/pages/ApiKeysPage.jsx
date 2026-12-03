import { useEffect, useState } from 'react';
import {
  AlertCircle, CheckCircle2, ExternalLink, Eye, EyeOff,
  KeyRound, Play, Sparkles, Zap,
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
import groqStep1Img from '../assets/groq-step1-console.jpg';
import groqStep2Img from '../assets/groq-step2-api-keys.jpg';
import groqStep3Img from '../assets/groq-step3-create-key.jpg';

const Facebook = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
  </svg>
);

const GOOGLE_SETUP_URL = 'https://aistudio.google.com/app/apikey';
const GROQ_SETUP_URL = 'https://console.groq.com/keys';
const FACEBOOK_SETUP_URL = 'https://developers.facebook.com/tools/explorer/';

function fallbackModels(provider) {
  if (provider === 'groq') {
    return [
      { value: 'llama-3.3-70b-versatile', label: 'Réponse rapide et naturelle (Recommandé)' },
      { value: 'llama-3.1-8b-instant', label: 'Réponse très courte' },
      { value: 'mixtral-8x7b-32768', label: 'Réponse détaillée' },
    ];
  }
  if (provider === 'gemini') {
    return [
      { value: 'gemini-1.5-flash', label: 'Réponse rapide (Recommandé)' },
      { value: 'gemini-1.5-pro', label: 'Réponse plus détaillée' },
      { value: 'gemini-2.0-flash', label: 'Nouvelle génération' },
    ];
  }
  if (provider === 'openai') {
    return [
      { value: 'gpt-4o-mini', label: 'Réponse rapide' },
      { value: 'gpt-4o', label: 'Réponse plus détaillée' },
    ];
  }
  return [{ value: 'demo-model', label: 'Mode d’essai' }];
}

function suggestedModel(models) {
  return models.find(model => /flash|mini|versatile|instant/i.test(model.value)) || models[0];
}

function modelChoices(models) {
  if (!models || models.length === 0) return [];
  return models.map(m => ({
    value: m.value,
    label: m.label || m.name || m.value,
  }));
}

const FACEBOOK_GUIDE = {
  id: 'facebook',
  title: 'Guide Facebook',
  intro: 'Suivez les étapes pour relier votre Page à SocialHub.',
  openLabel: 'Ouvrir Facebook',
  href: FACEBOOK_SETUP_URL,
  steps: [
    { title: 'Ouvrez votre espace Facebook', text: 'Connectez-vous avec le compte qui administre votre Page Facebook.', image: metaStep1Img, alt: 'Page d’accueil Facebook' },
    { title: 'Préparez votre espace', text: 'Ouvrez la gestion de vos applications et créez un espace pour votre entreprise si nécessaire.', image: metaStep2Img, alt: 'Création d’application' },
    { title: 'Accédez aux outils', text: 'Dans le menu, ouvrez l’outil qui permet de choisir votre Page Facebook.', image: metaStep3Img, alt: 'Menu des outils' },
    { title: 'Choisissez votre Page', text: 'Sélectionnez la Page à relier et accordez les autorisations demandées.', image: metaStep4Img, alt: 'Choix d’une Page' },
    { title: 'Copiez le code d’accès', text: 'Créez le code demandé par Facebook, copiez-le, puis collez-le dans le champ « Code d’accès Facebook » de SocialHub.', image: metaStep5Img, alt: 'Création d’un code d’accès' },
    { title: 'Ajoutez le numéro de la Page', text: 'Si Facebook vous le demande, copiez le numéro de votre Page et ajoutez-le dans les détails facultatifs de SocialHub.', image: metaStep6Img, alt: 'Numéro de Page' },
  ],
};

const GEMINI_GUIDE = {
  id: 'gemini',
  title: 'Guide Google Gemini',
  intro: 'Créez une clé Google gratuite et ajoutez-la à SocialHub.',
  openLabel: 'Ouvrir Google AI Studio',
  href: GOOGLE_SETUP_URL,
  steps: [
    { title: 'Ouvrez Google AI Studio', text: 'Connectez-vous avec le compte Google que vous souhaitez utiliser.', image: geminiStep1Img, alt: 'Accueil Google' },
    { title: 'Accédez à vos clés', text: 'Ouvrez la rubrique qui permet de créer et gérer vos clés.', image: geminiStep2Img, alt: 'Rubrique des clés' },
    { title: 'Créez votre clé', text: 'Créez une clé, copiez-la et collez-la dans le champ « Clé d’accès Google » de SocialHub.', image: geminiStep3Img, alt: 'Création de clé' },
  ],
};

const GROQ_GUIDE = {
  id: 'groq',
  title: 'Guide Groq',
  intro: 'Obtenez votre accès Groq gratuit pour des réponses instantanées.',
  openLabel: 'Ouvrir Groq Console',
  href: GROQ_SETUP_URL,
  steps: [
    { title: 'Ouvrez Groq', text: 'Rendez-vous sur console.groq.com et connectez-vous simplement avec votre compte Google ou GitHub.', image: groqStep1Img, alt: 'Accueil Groq' },
    { title: 'Accédez aux clés', text: 'Dans le menu de gauche, cliquez sur « API Keys ».', image: groqStep2Img, alt: 'Menu des clés' },
    { title: 'Créez et copiez votre clé', text: 'Cliquez sur « Create API Key », copiez la clé affichée et collez-la dans SocialHub.', image: groqStep3Img, alt: 'Copie de la clé' },
  ],
};

function SetupGuide({ guide }) {
  const [activeStep, setActiveStep] = useState(0);
  const step = guide.steps[activeStep];

  return (
    <details className={`setup-guide setup-guide-${guide.id}`}>
      <summary>
        <span className="setup-guide-icon">
          {guide.id === 'facebook' ? <Facebook size={18} /> : guide.id === 'groq' ? <Zap size={18} /> : <Sparkles size={18} />}
        </span>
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
    aiApiKeyMasked: '',
    geminiKeyConfigured: false,
    geminiApiKeyMasked: '',
    groqKeyConfigured: false,
    groqApiKeyMasked: '',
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
      setAiModel(data.aiModel || (data.aiProvider === 'groq' ? 'llama-3.3-70b-versatile' : 'gemini-1.5-flash'));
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
        const models = (data.models || []).map(m => ({ value: m.id, label: m.name }));
        const choices = models.length ? models : fallbackModels(aiProvider);
        setAvailableModels(choices);
        setAiModel(current => choices.some(m => m.value === current)
          ? current
          : (suggestedModel(choices)?.value || choices[0]?.value));
      } catch {
        if (!cancelled) {
          const choices = fallbackModels(aiProvider);
          setAvailableModels(choices);
          setAiModel(current => choices.some(m => m.value === current)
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

  // Enregistrement automatique instantané lors du choix de l'assistant
  const handleSelectProvider = async (value) => {
    setAiProvider(value);
    const newModel =
      value === 'groq' ? 'llama-3.3-70b-versatile' :
      value === 'openai' ? 'gpt-4o-mini' :
      value === 'demo' ? 'demo-model' :
      'gemini-1.5-flash';
    setAiModel(newModel);
    setAiTestResult(null);

    try {
      await keysApi.updateConfig({ aiProvider: value, aiModel: newModel });
      await loadConfig();
    } catch (err) {
      console.warn('Auto-save provider failed:', err);
    }
  };

  // Enregistrement automatique instantané lors du choix du style/modèle
  const handleSelectModel = async (value) => {
    setAiModel(value);
    try {
      await keysApi.updateConfig({ aiProvider, aiModel: value });
      await loadConfig();
    } catch (err) {
      console.warn('Auto-save model failed:', err);
    }
  };

  // Enregistrement automatique lors de la modification des détails de la Page Facebook
  const handleSavePageDetails = async () => {
    if (!facebookPageCode && !facebookPageName) return;
    try {
      await keysApi.updateConfig({
        metaPageId: facebookPageCode,
        metaPageName: facebookPageName,
      });
      await loadConfig();
    } catch (err) {
      console.warn('Auto-save page details failed:', err);
    }
  };

  const handleTestAi = async () => {
    setTestingAi(true);
    setAiTestResult(null);
    try {
      const result = await keysApi.testAi({
        provider: aiProvider,
        apiKey: aiKey.trim(),
        model: aiModel,
      });
      setAiTestResult({
        success: Boolean(result.success),
        message: result.message || (result.success
          ? 'La connexion fonctionne parfaitement et votre clé a été enregistrée.'
          : 'Connexion impossible. Vérifiez votre clé puis réessayez.'),
      });

      if (result.success) {
        setAiKey('');
        await loadConfig();
        // Rafraîchir immédiatement les modèles disponibles en direct depuis la clé API
        try {
          const fresh = await keysApi.fetchModels(aiProvider);
          if (fresh?.models?.length > 0) {
            const loaded = fresh.models.map(m => ({ value: m.id, label: m.name }));
            setAvailableModels(loaded);
            if (!loaded.some(m => m.value === aiModel)) {
              setAiModel(loaded[0].value);
            }
          }
        } catch {}
      }
    } catch (err) {
      const errorMsg = err.response?.data?.message || err.message;
      setAiTestResult({
        success: false,
        message: errorMsg ? `Connexion impossible : ${errorMsg}` : 'Connexion impossible. Vérifiez votre clé puis réessayez.'
      });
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
      if (success) {
        setFacebookCode('');
        if (result.pageId) setFacebookPageCode(result.pageId);
        if (result.pageName) setFacebookPageName(result.pageName);
        await loadConfig();
      }
      setFacebookTestResult({
        success,
        message: result.message || (success
          ? `La page « ${result.pageName || facebookPageName || 'Facebook'} » est prête et enregistrée avec succès.`
          : 'Connexion impossible. Vérifiez le code d’accès puis réessayez.'),
        suggestedPageId: result.pageId || result.suggestedPageId,
        suggestedPageName: result.pageName || result.suggestedPageName,
      });
    } catch {
      setFacebookTestResult({ success: false, message: 'Connexion impossible. Vérifiez le code d’accès puis réessayez.' });
    } finally {
      setTestingFacebook(false);
    }
  };

  const currentModels = availableModels.length ? availableModels : fallbackModels(aiProvider);

  const isCurrentProviderConfigured = () => {
    if (aiProvider === 'demo') return true;
    if (aiKey.trim()) return true;
    if (aiProvider === 'groq') return Boolean(config.groqKeyConfigured);
    if (aiProvider === 'gemini') return Boolean(config.geminiKeyConfigured);
    return Boolean(config.aiKeyConfigured);
  };

  const getCurrentKeyMasked = () => {
    if (aiProvider === 'groq') return config.groqApiKeyMasked || config.aiApiKeyMasked;
    if (aiProvider === 'gemini') return config.geminiApiKeyMasked || config.aiApiKeyMasked;
    return config.aiApiKeyMasked;
  };

  const aiProviderLabel =
    aiProvider === 'groq' ? 'Groq' :
    aiProvider === 'openai' ? 'ChatGPT' :
    aiProvider === 'demo' ? 'Mode d’essai' :
    'Google Gemini';

  const setupUrl =
    aiProvider === 'groq' ? GROQ_SETUP_URL :
    aiProvider === 'openai' ? 'https://platform.openai.com/api-keys' :
    GOOGLE_SETUP_URL;

  const keyPlaceholder = isCurrentProviderConfigured() && getCurrentKeyMasked()
    ? `Clé enregistrée (${getCurrentKeyMasked()}) — collez pour remplacer`
    : 'Collez votre clé ici';

  return (
    <div className="connections-page">
      <header className="connections-heading">
        <div className="connections-heading-icon"><KeyRound size={22} /></div>
        <div>
          <h1>Connexions</h1>
          <p>Reliez SocialHub à vos outils pour préparer vos réponses et vos publications en toute simplicité.</p>
        </div>
      </header>

      {saveStatus && (
        <div className={`connection-notice ${saveStatus.type}`} role="status">
          {saveStatus.type === 'success' ? <CheckCircle2 size={17} /> : <AlertCircle size={17} />}
          <span>{saveStatus.message}</span>
        </div>
      )}

      {/* SECTION 1: ASSISTANT DE RÉDACTION */}
      <section className="connection-card">
        <div className="connection-card-heading">
          <span className="connection-service-icon assistant">
            {aiProvider === 'groq' ? <Zap size={19} /> : <Sparkles size={19} />}
          </span>
          <div>
            <h2>Assistant de rédaction</h2>
            <p>{isCurrentProviderConfigured() ? `${aiProviderLabel} est prêt.` : 'Choisissez un service pour rédiger vos messages et publications.'}</p>
          </div>
          <span className={`connection-state ${isCurrentProviderConfigured() ? 'connected' : 'needs-setup'}`}>
            {isCurrentProviderConfigured() ? 'Prêt' : 'À relier'}
          </span>
        </div>

        <div className="connection-fields">
          <div className="connection-field">
            <label>Service de rédaction</label>
            <ModernSelect
              value={aiProvider}
              onChange={handleSelectProvider}
              options={[
                { value: 'gemini', label: 'Google Gemini' },
                { value: 'groq', label: 'Groq' },
                { value: 'openai', label: 'ChatGPT' },
                { value: 'demo', label: 'Mode d’essai (sans clé)' },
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
                onChange={handleSelectModel}
                options={modelChoices(currentModels)}
                width="100%"
                ariaLabel="Style de réponse"
              />
            </div>
          )}

          {aiProvider !== 'demo' && (
            <div className="connection-field full-width">
              <div className="field-title-row">
                <label htmlFor="writing-key">
                  Clé d’accès {aiProvider === 'groq' ? 'Groq' : aiProvider === 'gemini' ? 'Google' : 'ChatGPT'}
                </label>
                <a className="setup-link" href={setupUrl} target="_blank" rel="noreferrer">
                  Où la trouver ? <ExternalLink size={13} />
                </a>
              </div>
              <div className="secret-input-wrap">
                <input
                  id="writing-key"
                  type={showAiKey ? 'text' : 'password'}
                  value={aiKey}
                  onChange={event => setAiKey(event.target.value)}
                  placeholder={keyPlaceholder}
                  autoComplete="off"
                />
                <button type="button" className="reveal-button" aria-label={showAiKey ? 'Masquer la clé' : 'Afficher la clé'} onClick={() => setShowAiKey(value => !value)}>
                  {showAiKey ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              <span className="field-hint">
                🔒 Votre clé reste strictement confidentielle et sécurisée.
              </span>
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
              <Play size={15} /> {testingAi ? 'Vérification en cours…' : 'Vérifier la connexion'}
            </button>
          )}
          <span className="field-hint">
            {loading ? 'Chargement…' : (isCurrentProviderConfigured() && getCurrentKeyMasked()) ? `Clé enregistrée (${getCurrentKeyMasked()})` : 'Votre clé est enregistrée automatiquement dès vérification.'}
          </span>
        </div>
      </section>

      {/* SECTION 2: PAGE FACEBOOK */}
      <section className="connection-card">
        <div className="connection-card-heading">
          <span className="connection-service-icon facebook"><Facebook size={19} /></span>
          <div>
            <h2>Page Facebook</h2>
            <p>{config.metaTokenConfigured ? (config.metaPageName || 'Votre Page Facebook est reliée.') : 'Reliez votre Page pour répondre aux clients et publier.'}</p>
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
            <span className="field-hint">🔒 Cet accès reste strictement confidentiel et sécurisé.</span>
          </div>
        </div>

        <details className="connection-advanced">
          <summary>Ajouter les détails de la Page (facultatif)</summary>
          <div className="connection-fields advanced-fields">
            <div className="connection-field">
              <label htmlFor="facebook-page-code">Numéro de la Page</label>
              <input
                id="facebook-page-code"
                value={facebookPageCode}
                onChange={event => setFacebookPageCode(event.target.value)}
                onBlur={handleSavePageDetails}
                placeholder="Laissez vide si la Page est détectée"
              />
            </div>
            <div className="connection-field">
              <label htmlFor="facebook-page-name">Nom de la Page</label>
              <input
                id="facebook-page-name"
                value={facebookPageName}
                onChange={event => setFacebookPageName(event.target.value)}
                onBlur={handleSavePageDetails}
                placeholder="Nom de votre Page"
              />
            </div>
          </div>
        </details>

        {facebookTestResult && (
          <div className={`connection-notice ${facebookTestResult.success ? 'success' : 'error'}`} role="status">
            {facebookTestResult.success ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{facebookTestResult.message}</span>
            {facebookTestResult.suggestedPageId && !facebookPageCode && (
              <button className="inline-action" type="button" onClick={() => {
                setFacebookPageCode(facebookTestResult.suggestedPageId);
                if (facebookTestResult.suggestedPageName) setFacebookPageName(facebookTestResult.suggestedPageName);
                handleSavePageDetails();
              }}>
                Utiliser la Page détectée
              </button>
            )}
          </div>
        )}

        <div className="connection-card-actions">
          <button className="secondary-action" type="button" onClick={handleTestFacebook} disabled={testingFacebook || loading}>
            <Play size={15} /> {testingFacebook ? 'Vérification…' : 'Vérifier la connexion'}
          </button>
          <span className="field-hint">{config.metaTokenConfigured ? `Page reliée : ${config.metaPageName || config.metaTokenMasked}` : 'Votre Page est enregistrée automatiquement dès vérification.'}</span>
        </div>
      </section>

      {/* SECTION 3: GUIDES PAS À PAS */}
      <section className="setup-guides" aria-labelledby="setup-guides-title">
        <div className="setup-guides-heading">
          <h2 id="setup-guides-title">Guides pas à pas</h2>
          <p>Retrouvez les instructions illustrées pour relier vos comptes en toute simplicité.</p>
        </div>
        <SetupGuide guide={GEMINI_GUIDE} />
        <SetupGuide guide={GROQ_GUIDE} />
        <SetupGuide guide={FACEBOOK_GUIDE} />
      </section>
    </div>
  );
}
