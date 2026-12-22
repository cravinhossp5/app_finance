"use client";

import { useState, useEffect, useMemo } from 'react';
import { 
  TrendingUp, LayoutDashboard, Receipt, Users, Landmark, X, CheckCircle, 
  ChevronLeft, ChevronRight, CreditCard, HandCoins, Loader2, AlertCircle, RefreshCw, 
  Building2, Wallet, Coins, Briefcase, CalendarClock, Banknote, PieChart,
  ArrowLeft, Edit, Trash2, RotateCcw, FastForward, Info, History, Activity, EyeOff, Eye,
  MessageCircle, Bookmark, CheckCheck, Bell, Lock, Unlock, Search, Copy, Target,
  ArrowUpRight, ArrowDownRight, Plus, Send, ShieldCheck, Calendar, Settings, Sun, Moon,
  Zap, Camera, Database, Sparkles
} from 'lucide-react';
import SettingsModal, { detectarCategoriaAuto, aplicarRegraLugarNoTexto, RegraLugarRapidaModal, DividaFuturaModal } from './SettingsModal';
import AmortizacaoModal from './AmortizacaoModal';
import ComprovanteModal from './ComprovanteModal';
import OrcamentoView, { DEFAULT_ORCAMENTO_DIVISAO, calcularResumoOrcamento } from './OrcamentoView';

// ==========================================
// UTILITÁRIOS FINANCEIROS E DATAS
// ==========================================
const safeString = (val) => String(val || '').trim();

const parseCurrency = (val) => {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  let s = String(val).toUpperCase().replace(/[R$\s]/g, '').trim();
  if (s === 'NAN' || s.includes('INFINITY') || s === '') return 0;
  s = s.replace(/[^0-9,-.]/g, ''); 
  if (s.includes('.') && s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (s.includes(',')) s = s.replace(',', '.');
  const num = parseFloat(s);
  return isNaN(num) ? 0 : num;
};

const formatMoney = (val, hide = false) => {
  if (hide) return '•••••';
  return Number(val || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

function parseDataBR(dataStr) {
  const str = safeString(dataStr).replace(/\s*\[AUTO\]/gi, '').trim();
  if (!str) return null;
  if (str.includes('-')) {
    const parts = str.split('T')[0].split('-');
    if (parts.length === 3) return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }
  if (str.includes('/')) {
    const parts = str.split(' ')[0].split('/');
    if (parts.length === 3) return new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0]));
  }
  return null;
}

const isAutoSync = (item) => safeString(item?.dados?.[12]).toUpperCase().includes('[AUTO]');
const cleanDateStr = (val) => safeString(val).replace(/\s*\[AUTO\]/gi, '').trim();

function formatDateToBR(dateObj) {
  if (!dateObj || isNaN(dateObj.getTime())) return '--/--/----';
  return `${String(dateObj.getDate()).padStart(2, '0')}/${String(dateObj.getMonth() + 1).padStart(2, '0')}/${dateObj.getFullYear()}`;
}

function formatDateToISO(dateObj) {
  if (!dateObj || isNaN(dateObj.getTime())) return '';
  return `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;
}

// Classificadores de Dívidas à Parte (bdDevedores)
const isDividaAparte = (item) => safeString(item?.dados?.[11]).toUpperCase().startsWith('[APARTE');
const isAparteComCaixa = (item) => safeString(item?.dados?.[11]).toUpperCase().startsWith('[APARTE_CAIXA]');
const getDescricaoAparte = (item) => {
  const obs = safeString(item?.dados?.[11]);
  return obs.replace(/^\[APARTE(?:_CAIXA)?\]\s*/i, '').trim() || 'Empréstimo sem juros';
};

// Classificadores de Contas Fixas, Imóvel (Juros de Obra / Parcela) e Pix vs. Cartão de Crédito (bdLancamentos)
const TIPOS_CONTA_DIRETA = [
  'CONTA FIXA', 'JUROS DE OBRA', 'PARCELA IMÓVEL', 'PARCELA IMOVEL',
  'CONDOMÍNIO / TAXA', 'CONDOMINIO / TAXA', 'PIX / DÉBITO', 'PIX / DEBITO', 'BOLETO',
  'AMORTIZAÇÃO', 'AMORTIZACAO'
];

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

const isContaOuImovel = (item) => {
  const tipo = safeString(item?.dados?.[6]).toUpperCase();
  const meio = safeString(item?.dados?.[10]).toUpperCase();
  return TIPOS_CONTA_DIRETA.includes(tipo) ||
    meio.startsWith('BOLETO') ||
    meio.startsWith('PIX') ||
    meio.startsWith('DÉBITO') ||
    meio.startsWith('DEBITO') ||
    meio.startsWith('CONSTRUTORA') ||
    meio.startsWith('FINANCIAMENTO');
};

const isItemImovel = (item) => {
  const tipo = safeString(item?.dados?.[6]).toUpperCase();
  const desc = safeString(item?.dados?.[8]).toUpperCase();
  const cat = safeString(item?.dados?.[9]).toUpperCase();
  return tipo.includes('OBRA') || tipo.includes('IMÓVEL') || tipo.includes('IMOVEL') ||
    cat.includes('IMÓVEL') || cat.includes('IMOVEL') || cat.includes('OBRA') || cat.includes('APARTAMENTO') ||
    desc.includes('JUROS DE OBRA') || desc.includes('APARTAMENTO') || desc.includes('CONSTRUTORA');
};

const isJurosDeObra = (item) => {
  const tipo = safeString(item?.dados?.[6]).toUpperCase();
  const desc = safeString(item?.dados?.[8]).toUpperCase();
  return tipo.includes('JUROS DE OBRA') || desc.includes('JUROS DE OBRA') || desc.includes('EVOLUÇÃO DE OBRA') || desc.includes('EVOLUCAO DE OBRA');
};

// Cálculo de Renda Fixa com suporte a isenção de LCI/LCA e CDI dinâmico
const calcFixa = (vA, taxInput, dataApp, subTipo = 'CDB', baseCDI = 0.0115) => {
  if (!vA || !dataApp) return { bruto: vA || 0, liquido: vA || 0, ir: 0, lucro: 0, irRate: 0 };
  const hoje = new Date();
  const diffTime = Math.max(0, hoje - dataApp);
  const m = diffTime / (1000 * 60 * 60 * 24 * 30.416); 
  const diasCorridos = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  
  const monthlyRate = taxInput > 20 ? (taxInput / 100) * baseCDI : (taxInput / 100);
  const montanteBruto = vA * Math.pow(1 + monthlyRate, m);
  const lucroBruto = Math.max(0, montanteBruto - vA);
  
  const subUpper = safeString(subTipo).toUpperCase();
  const isIsento = subUpper.includes('LCI') || subUpper.includes('LCA') || subUpper.includes('ISENTO') || subUpper.includes('POUPAN');

  let irRate = 0;
  if (!isIsento && taxInput > 0) { 
    if (diasCorridos <= 180) irRate = 0.225;
    else if (diasCorridos <= 360) irRate = 0.20;
    else if (diasCorridos <= 720) irRate = 0.175;
    else irRate = 0.15;
  }
  
  const descontoIR = lucroBruto * irRate;
  return { bruto: montanteBruto, liquido: montanteBruto - descontoIR, ir: descontoIR, lucro: lucroBruto, irRate };
};

function calcularDataFaturaSugerida(dataCompraISO, nomeBanco, infoBancos) {
  const info = infoBancos?.[nomeBanco];
  const dCompra = parseDataBR(dataCompraISO) || new Date();
  if (!info) return formatDateToISO(dCompra);

  const diaCompra = dCompra.getDate();
  let mesFatura = dCompra.getMonth();
  let anoFatura = dCompra.getFullYear();

  const diaFechamento = info.fechamento || 31;
  const diaVencimento = info.vencimento || 10;

  if (diaCompra >= diaFechamento) mesFatura += 1;
  if (diaVencimento < diaFechamento) mesFatura += 1;

  const dataVenc = new Date(anoFatura, mesFatura, diaVencimento);
  return formatDateToISO(dataVenc);
}

function consolidarCriptos(hist, liveCrypto) {
  const criptoMap = {};
  hist.forEach(h => {
    if (safeString(h.dados[10]).toUpperCase() === 'CRIPTO') {
      const t = safeString(h.dados[6]).toUpperCase();
      const op = safeString(h.dados[7]).toUpperCase();
      const qtd = parseCurrency(h.dados[8]);
      const valCol9 = parseCurrency(h.dados[9]);
      if (!t || qtd <= 0) return;

      if (!criptoMap[t]) criptoMap[t] = { ticker: t, qtd: 0, custo: 0 };

      if (op === 'COMPRA') {
        criptoMap[t].qtd += qtd;
        criptoMap[t].custo += valCol9;
      } else if (op === 'VENDA' || op === 'RESGATE') {
        const pmAtual = criptoMap[t].qtd > 0 ? (criptoMap[t].custo / criptoMap[t].qtd) : 0;
        criptoMap[t].qtd = Math.max(0, criptoMap[t].qtd - qtd);
        criptoMap[t].custo = criptoMap[t].qtd > 0 ? Math.max(0, criptoMap[t].custo - (qtd * pmAtual)) : 0;
      }
    }
  });

  return Object.values(criptoMap).filter(c => c.qtd > 0.00000001).map(c => {
    const pm = c.custo / c.qtd;
    const precoAtual = liveCrypto[c.ticker] || pm;
    const valorMercado = c.qtd * precoAtual;
    const r = [];
    r[0] = c.ticker; r[2] = c.qtd; r[3] = pm; r[4] = c.custo;
    r[6] = valorMercado; r[7] = valorMercado - c.custo; r[11] = 0; r[12] = "";
    return { dados: r, isHist: true };
  });
}

function cobrarWhatsApp(nome, valor, vencimentoStr, descricao = '') {
  let pixExtra = '';
  try {
    const raw = localStorage.getItem('appfinance_settings');
    if (raw) {
      const cfg = JSON.parse(raw);
      if (cfg.incluirPixWhatsApp !== false && cfg.chavePix) {
        pixExtra = `\n\n💳 *Chave Pix para pagamento:* ${cfg.chavePix}`;
      }
    }
  } catch (_) {}
  const msg = `Olá *${nome}*, tudo bem? Passando para lembrar do valor de *R$ ${Number(valor).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}*${descricao ? ` referente a _${descricao}_` : ''}${vencimentoStr && vencimentoStr !== '--/--/----' ? ` (vencimento em *${vencimentoStr}*)` : ''}.${pixExtra}\n\nQualquer dúvida estou à disposição!`;
  window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
}

// ==========================================
// COMPONENTE PRINCIPAL (PRIVATE BANKING)
// ==========================================
export default function Dashboard() {
  const [isGlobalLoading, setIsGlobalLoading] = useState(true);
  const [showSplash, setShowSplash] = useState(true);
  const [activeTab, setActiveTab] = useState('dashboard'); 
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalType, setModalType] = useState(''); 
  const [editItem, setEditItem] = useState(null); 
  const [editAtivoVar, setEditAtivoVar] = useState(null);
  const [editOrdemItem, setEditOrdemItem] = useState(null);
  const [resgateAtivoTipo, setResgateAtivoTipo] = useState('');
  const [devedorPreSelecionado, setDevedorPreSelecionado] = useState('');
  const [subtipoContaPre, setSubtipoContaPre] = useState('Conta Fixa');
  const [syncStatus, setSyncStatus] = useState('synced'); 
  const [notification, setNotification] = useState(null);
  const [pushBanner, setPushBanner] = useState(null);
  const [customDialog, setCustomDialog] = useState(null);
  const [hideValues, setHideValues] = useState(false);
  const [cdiMensal, setCdiMensal] = useState(0.0115);

  // Estados de Notificações, Configurações, Tema, Meta e Segurança por PIN
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsTabInicial, setSettingsTabInicial] = useState('geral');
  const [theme, setTheme] = useState('dark');
  const [savedPin, setSavedPin] = useState('');
  const [isLocked, setIsLocked] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [metaPatrimonio, setMetaPatrimonio] = useState(100000);
  const [isMetaModalOpen, setIsMetaModalOpen] = useState(false);
  const [appSettings, setAppSettings] = useState({
    titular: 'Private',
    chavePix: '',
    incluirPixWhatsApp: true,
    metaPatrimonio: 100000,
    tetoCartao: 0,
    iniciarOculto: false,
    abaInicial: 'dashboard'
  });

  // Estados de Lugares Pré-Definidos (Regras Automáticas), Dívidas Futuras, Amortização, Push & Comprovantes
  const [regrasLugares, setRegrasLugares] = useState([]);
  const [dividasFuturas, setDividasFuturas] = useState([]);
  const [bancosContas, setBancosContas] = useState([]);
  const [amortizacoesHistorico, setAmortizacoesHistorico] = useState([]);
  const [notificacoesLog, setNotificacoesLog] = useState([]);
  const [pushStatus, setPushStatus] = useState({});
  const [orcamentoDivisao, setOrcamentoDivisao] = useState(DEFAULT_ORCAMENTO_DIVISAO);
  const [dbEngine, setDbEngine] = useState('supabase');
  const [regraModalItem, setRegraModalItem] = useState(null);
  const [dividaModalItem, setDividaModalItem] = useState(null);
  const [isDividaModalOpen, setIsDividaModalOpen] = useState(false);
  const [amortizarContrato, setAmortizarContrato] = useState(null);
  const [isComprovanteOpen, setIsComprovanteOpen] = useState(false);
  const [comprovanteTextoInicial, setComprovanteTextoInicial] = useState('');

  const meses = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
  const mesesCurtos = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  const [mesAtual, setMesAtual] = useState(new Date().getMonth()); 
  const [anoAtual, setAnoAtual] = useState(new Date().getFullYear());

  const [ativosVariaveis, setAtivosVariaveis] = useState([]);
  const [ativosFixos, setAtivosFixos] = useState([]);
  const [gastosCartao, setGastosCartao] = useState([]);
  const [devedores, setDevedores] = useState([]);
  const [salarios, setSalarios] = useState([]);
  const [historicoOrdens, setHistoricoOrdens] = useState([]);
  const [meusBancos, setMeusBancos] = useState(['Dinheiro']);
  const [bancosRows, setBancosRows] = useState([]);
  const [infoBancos, setInfoBancos] = useState({});
  const [cryptoLivePrices, setCryptoLivePrices] = useState({});
  
  const [clienteAtivo, setClienteAtivo] = useState(null);
  const [carteiraDetalhe, setCarteiraDetalhe] = useState(null);

  const aplicarSnapshotDados = (d, engine = 'supabase') => {
    if (!d) return;
    setDbEngine(engine);
    setAtivosVariaveis(d.DB_Investimentos_Variaveis || []);
    setAtivosFixos(d.DB_Investimentos_Fixos || []);
    setGastosCartao(d.bdLancamentos || []);
    setDevedores(d.bdDevedores || []);
    setSalarios(d.bdRendas || []);
    setHistoricoOrdens(d.DB_Historico_Ordens || []);
    processarBancos(d.meus_bancos || []);
    if (Array.isArray(d.bancos_contas)) setBancosContas(d.bancos_contas);
    if (Array.isArray(d.amortizacoes_historico)) setAmortizacoesHistorico(d.amortizacoes_historico);
    if (Array.isArray(d.notificacoes_log)) setNotificacoesLog(d.notificacoes_log);
    if (d.push_status && typeof d.push_status === 'object') setPushStatus(d.push_status);
    if (d.app_settings && typeof d.app_settings === 'object') {
      setAppSettings(prev => ({ ...prev, ...d.app_settings }));
      if (d.app_settings.metaPatrimonio) setMetaPatrimonio(Number(d.app_settings.metaPatrimonio));
      try { localStorage.setItem('appfinance_settings', JSON.stringify(d.app_settings)); } catch (_) {}
    }
    if (Array.isArray(d.regras_lugares)) {
      const limpas = d.regras_lugares.filter(r => !['default_opea', 'default_nelson', 'regra_opea', 'regra_nelson'].includes(r?.id));
      setRegrasLugares(limpas);
      try { localStorage.setItem('appfinance_regras_lugares', JSON.stringify(limpas)); } catch (_) {}
    }
    if (Array.isArray(d.dividas_futuras)) {
      setDividasFuturas(d.dividas_futuras);
      try { localStorage.setItem('appfinance_dividas_futuras', JSON.stringify(d.dividas_futuras)); } catch (_) {}
    }
    if (d.orcamento_divisao && Array.isArray(d.orcamento_divisao.potes) && d.orcamento_divisao.potes.length > 0) {
      setOrcamentoDivisao(d.orcamento_divisao);
      try { localStorage.setItem('appfinance_orcamento_divisao', JSON.stringify(d.orcamento_divisao)); } catch (_) {}
    }
  };

  const exibirBannerPush = (bannerData) => {
    setPushBanner({
      id: Date.now(),
      title: bannerData?.title || 'AppFinance Banking',
      body: bannerData?.body || '',
      url: bannerData?.url || '/',
      hora: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    });
  };

  useEffect(() => {
    if (!pushBanner) return;
    const t = setTimeout(() => setPushBanner(null), 4600);
    return () => clearTimeout(t);
  }, [pushBanner]);

  useEffect(() => {
    let hadCache = false;
    try {
      const pin = localStorage.getItem('appfinance_pin');
      if (pin) {
        setSavedPin(pin);
        setIsLocked(true);
      }
      const savedTheme = localStorage.getItem('appfinance_theme');
      if (savedTheme === 'light' || savedTheme === 'dark') {
        setTheme(savedTheme);
        if (savedTheme === 'light') document.documentElement.classList.add('theme-light');
      }
      const rawCfg = localStorage.getItem('appfinance_settings');
      if (rawCfg) {
        const parsed = JSON.parse(rawCfg);
        setAppSettings(prev => ({ ...prev, ...parsed }));
        if (parsed.metaPatrimonio) setMetaPatrimonio(Number(parsed.metaPatrimonio));
        if (parsed.iniciarOculto) setHideValues(true);
        if (parsed.abaInicial) setActiveTab(parsed.abaInicial);
      } else {
        const meta = localStorage.getItem('appfinance_meta');
        if (meta && !isNaN(Number(meta))) setMetaPatrimonio(Number(meta));
      }
      // Hidratação instantânea (0ms) via cache local (Stale-While-Revalidate)
      const rawCache = localStorage.getItem('appfinance_cache_v3');
      if (rawCache) {
        const parsedCache = JSON.parse(rawCache);
        if (parsedCache && parsedCache.data) {
          aplicarSnapshotDados(parsedCache.data, parsedCache.db_engine || 'supabase');
          setIsGlobalLoading(false);
          hadCache = true;
        }
      }
      const rawRegras = localStorage.getItem('appfinance_regras_lugares');
      if (rawRegras && !hadCache) {
        const parsedRegras = JSON.parse(rawRegras);
        if (Array.isArray(parsedRegras)) {
          const limpas = parsedRegras.filter(r => !['default_opea', 'default_nelson', 'regra_opea', 'regra_nelson'].includes(r?.id));
          setRegrasLugares(limpas);
        }
      }
      const rawDividas = localStorage.getItem('appfinance_dividas_futuras');
      if (rawDividas && !hadCache) {
        const parsedDividas = JSON.parse(rawDividas);
        if (Array.isArray(parsedDividas)) setDividasFuturas(parsedDividas);
      }
      const rawOrc = localStorage.getItem('appfinance_orcamento_divisao');
      if (rawOrc && !hadCache) {
        const parsedOrc = JSON.parse(rawOrc);
        if (parsedOrc && Array.isArray(parsedOrc.potes) && parsedOrc.potes.length > 0) {
          setOrcamentoDivisao(parsedOrc);
        }
      }
      // Deep-link de Web Push (?tab=contas ou ?tab=orcamento) e Share Target (?share=comprovante)
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      if (tabParam && ['dashboard', 'orcamento', 'contas', 'cartoes', 'patrimonio', 'devedores'].includes(tabParam)) {
        setActiveTab(tabParam);
      }
      if (params.get('share') === 'comprovante') {
        const txtShare = [params.get('title'), params.get('text'), params.get('url')].filter(Boolean).join('\n');
        if (txtShare) setComprovanteTextoInicial(txtShare);
        setIsComprovanteOpen(true);
      }
      // Registra Service Worker do PWA (sem cache HTTP) + força atualização silenciosa + ouve banners heads-up
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker
          .register('/sw.js', { updateViaCache: 'none' })
          .then((reg) => {
            reg.update().catch(() => {});
          })
          .catch(() => {});
        const onSwMsg = (ev) => {
          if (ev.data?.type === 'APPFINANCE_PUSH_BANNER' && ev.data?.payload) {
            exibirBannerPush(ev.data.payload);
          }
        };
        navigator.serviceWorker.addEventListener('message', onSwMsg);
      }
    } catch (_) {}

    const splashTimer = setTimeout(() => setShowSplash(false), hadCache ? 520 : 950);
    return () => clearTimeout(splashTimer);
  }, []);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    try {
      localStorage.setItem('appfinance_theme', next);
      if (next === 'light') document.documentElement.classList.add('theme-light');
      else document.documentElement.classList.remove('theme-light');
    } catch (_) {}
  };

  const showToast = (message, type = 'success') => {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 3200);
  };

  const processarBancos = (listaBancos) => {
    if (!Array.isArray(listaBancos)) return;
    const bl = [];
    const rowsValidas = [];
    const dadosBancos = {};
    listaBancos.forEach(b => {
      const nome = safeString(b.dados?.[0]);
      if (nome && nome.toLowerCase() !== "banco") {
        bl.push(nome);
        rowsValidas.push(b);
        dadosBancos[nome] = {
          fechamento: parseInt(b.dados[1]) || 31,
          vencimento: parseInt(b.dados[2]) || 10
        };
      }
    });
    setBancosRows(rowsValidas);
    setMeusBancos(bl.length > 0 ? bl : ['Dinheiro']);
    setInfoBancos(dadosBancos);
  };

  const fetchDados = async (silent = false, forceQuotes = false) => {
    if (!silent) setSyncStatus('syncing');
    try {
      fetch('https://api.binance.com/api/v3/ticker/price')
        .then(r => r.json())
        .then(data => {
          if (!Array.isArray(data)) return;
          const prices = {};
          data.forEach(i => {
            if (i.symbol && i.symbol.endsWith('BRL')) {
              prices[i.symbol.replace('BRL', '')] = parseFloat(i.price);
            }
          });
          setCryptoLivePrices(prices);
        }).catch(() => {});

      fetch('https://api.bcb.gov.br/dados/serie/bcdata.sgs.4391/dados/ultimos/2?formato=json')
        .then(r => r.json())
        .then(arr => {
          if (Array.isArray(arr) && arr.length > 0) {
            const ultimoFechado = arr.length > 1 ? parseFloat(arr[0].valor) : parseFloat(arr[arr.length - 1].valor);
            if (!isNaN(ultimoFechado) && ultimoFechado > 0.3 && ultimoFechado < 3.0) {
              setCdiMensal(ultimoFechado / 100);
            }
          }
        }).catch(() => {});

      const resUnificada = await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'listar_tudo', forceQuotes })
      }).then(r => r.json()).catch(() => null);

      if (resUnificada?.success && resUnificada.data) {
        aplicarSnapshotDados(resUnificada.data, resUnificada.db_engine || 'supabase');
        try {
          localStorage.setItem('appfinance_cache_v3', JSON.stringify({
            ts: Date.now(),
            db_engine: resUnificada.db_engine || 'supabase',
            data: resUnificada.data
          }));
        } catch (_) {}
      }

      setSyncStatus('synced');
      return true;
    } catch (error) {
      setSyncStatus('error');
      return false;
    } finally {
      setIsGlobalLoading(false);
    }
  };

  const handleRefreshManual = async () => {
    if (syncStatus === 'syncing') return;
    const ok = await fetchDados(false, true);
    if (ok) showToast('Dados e cotações atualizados!');
    else showToast('Não foi possível atualizar agora.', 'error');
  };

  useEffect(() => { 
    fetchDados(); 
    const autoSync = setInterval(() => { fetchDados(true); }, 60000);
    return () => clearInterval(autoSync);
  }, []);

  // ==========================================
  // MOTOR DE NOTIFICAÇÕES (CONTAS, OBRA, CARTÕES, DEVEDORES, INVESTIMENTOS)
  // ==========================================
  const listaNotificacoes = useMemo(() => {
    const alertas = [];
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);

    // 1. Contas Fixas, Juros de Obra, Parcela de Imóvel e Faturas de Cartão
    const faturasAgrupadas = {};

    gastosCartao.forEach(item => {
      const status = safeString(item.dados[11]).toUpperCase();
      if (status === 'PAGO' || status === 'ADIANTADO') return;
      const venc = parseDataBR(item.dados[5]);
      const valor = parseCurrency(item.dados[7]);
      if (!venc || valor <= 0) return;

      const v = new Date(venc);
      v.setHours(0, 0, 0, 0);
      const diffDias = Math.round((v.getTime() - hoje.getTime()) / (1000 * 3600 * 24));
      const desc = safeString(item.dados[8]) || 'Compromisso';
      const banco = safeString(item.dados[10]) || 'Cartão';

      if (isContaOuImovel(item)) {
        if (diffDias <= 5) {
          alertas.push({
            id: `conta_${item.linha}`,
            categoria: isItemImovel(item) ? 'Imóvel & Obra' : 'Conta Fixa',
            titulo: desc,
            subtitulo: `Vencimento: ${formatDateToBR(venc)}`,
            valor,
            diffDias,
            urgencia: diffDias < 0 ? 'atrasado' : (diffDias === 0 ? 'hoje' : 'proximo'),
            acaoTab: 'contas',
            dataRef: venc
          });
        }
      } else {
        const chave = `${banco}__${formatDateToBR(venc)}`;
        if (!faturasAgrupadas[chave]) {
          faturasAgrupadas[chave] = { banco, venc, diffDias, valor: 0, qtd: 0 };
        }
        faturasAgrupadas[chave].valor += valor;
        faturasAgrupadas[chave].qtd += 1;
      }
    });

    Object.entries(faturasAgrupadas).forEach(([chave, f]) => {
      if (f.diffDias <= 5 && f.diffDias >= -20) {
        alertas.push({
          id: `fatura_${chave}`,
          categoria: 'Fatura de Cartão',
          titulo: `Fatura ${f.banco}`,
          subtitulo: `${f.qtd} lançamentos • Venc. ${formatDateToBR(f.venc)}`,
          valor: f.valor,
          diffDias: f.diffDias,
          urgencia: f.diffDias < 0 ? 'atrasado' : (f.diffDias === 0 ? 'hoje' : 'proximo'),
          acaoTab: 'cartoes',
          dataRef: f.venc
        });
      }
    });

    // 2. Devedores (Acordos c/ Juros e Dívidas à Parte)
    devedores.forEach(item => {
      const status = safeString(item.dados[9]);
      if (status === 'Concluído') return;
      const venc = parseDataBR(item.dados[8]);
      if (!venc) return;

      const v = new Date(venc);
      v.setHours(0, 0, 0, 0);
      const diffDias = Math.round((v.getTime() - hoje.getTime()) / (1000 * 3600 * 24));
      if (diffDias <= 3) {
        const nome = safeString(item.dados[6]) || 'Cliente';
        const vO = parseCurrency(item.dados[7]);
        const juros = parseCurrency(item.dados[10]);
        const total = vO + (vO * (juros / 100));
        const aparte = isDividaAparte(item);

        alertas.push({
          id: `dev_${item.linha}`,
          categoria: aparte ? 'Dívida à Parte (0%)' : 'Recebível c/ Juros',
          titulo: `Receber de ${nome}`,
          subtitulo: aparte ? `${getDescricaoAparte(item)} • ${formatDateToBR(venc)}` : `Vencimento: ${formatDateToBR(venc)}`,
          valor: total,
          diffDias,
          urgencia: diffDias < 0 ? 'atrasado' : (diffDias === 0 ? 'hoje' : 'proximo'),
          acaoTab: 'devedores',
          cliente: aparte ? null : nome,
          dataRef: venc
        });
      }
    });

    // 3. Vencimento de Títulos de Renda Fixa
    ativosFixos.forEach(item => {
      const venc = parseDataBR(item.dados[6]);
      if (!venc) return;
      const v = new Date(venc);
      v.setHours(0, 0, 0, 0);
      const diffDias = Math.round((v.getTime() - hoje.getTime()) / (1000 * 3600 * 24));
      if (diffDias >= 0 && diffDias <= 5) {
        const nome = safeString(item.dados[7]) || 'Título Renda Fixa';
        const vA = parseCurrency(item.dados[8]);
        const calc = calcFixa(vA, parseCurrency(item.dados[9]), parseDataBR(item.dados[5]), item.dados[10] || 'CDB', cdiMensal);
        alertas.push({
          id: `rf_${item.linha}`,
          categoria: 'Vencimento Investimento',
          titulo: `Resgate ${nome}`,
          subtitulo: `Vence em ${formatDateToBR(venc)}`,
          valor: calc.liquido,
          diffDias,
          urgencia: diffDias === 0 ? 'hoje' : 'proximo',
          acaoTab: 'patrimonio',
          dataRef: venc
        });
      }
    });

    return alertas.sort((a, b) => a.diffDias - b.diffDias);
  }, [gastosCartao, devedores, ativosFixos, cdiMensal]);

  const applyOptimisticUpdate = (aba, linha, payload, action) => {
    if (aba === 'meus_bancos') {
      if (action === 'adicionar') {
        const tempId = Date.now();
        const novos = [...bancosRows, { linha: tempId, dados: payload }];
        processarBancos(novos);
        setBancosContas(prev => [...prev, {
          id: tempId,
          nome: payload[0],
          dia_fechamento: Number(payload[1]) || 25,
          dia_vencimento: Number(payload[2]) || 10,
          saldo_atual: Number(payload[3]) || 0,
          limite_cartao: Number(payload[5]) || 0,
          cor: payload[6] || '#10b981'
        }]);
      } else if (action === 'excluir') {
        const novos = bancosRows.filter(i => i.linha !== linha);
        processarBancos(novos);
        setBancosContas(prev => prev.filter(b => b.id !== linha));
      }
      return;
    }
    if (aba === 'DB_Investimentos_Variaveis') {
      if (action === 'excluir') {
        setAtivosVariaveis(prev => prev.filter(i => i.linha !== linha));
      } else if (action === 'atualizar' && Array.isArray(payload)) {
        const qtd = parseCurrency(payload[2]);
        const pm = parseCurrency(payload[3]);
        const custo = parseCurrency(payload[4]) || Number((qtd * pm).toFixed(2));
        const cot = parseCurrency(payload[5]) || pm;
        const valMerc = Number((qtd * cot).toFixed(2));
        const lucro = Number((valMerc - custo).toFixed(2));
        setAtivosVariaveis(prev => prev.map(i => i.linha === linha ? {
          ...i,
          dados: [
            String(payload[0] || '').toUpperCase(),
            String(payload[1] || 'Ação'),
            String(qtd),
            String(pm),
            String(custo),
            String(cot),
            String(valMerc),
            String(lucro),
            custo > 0 ? `${((lucro / custo) * 100).toFixed(2)}%` : '0%',
            '', '',
            String(payload[6] || 0),
            String(payload[7] || '')
          ]
        } : i));
      }
      return;
    }
    const map = {
      'bdRendas': [salarios, setSalarios],
      'bdLancamentos': [gastosCartao, setGastosCartao],
      'bdDevedores': [devedores, setDevedores],
      'DB_Investimentos_Fixos': [ativosFixos, setAtivosFixos],
      'DB_Historico_Ordens': [historicoOrdens, setHistoricoOrdens]
    };
    if (!map[aba]) return;
    const [, setter] = map[aba];

    if (action === 'adicionar') {
      const fullRow = ["", "", "", "", "", ...payload];
      setter(prev => [{ linha: Date.now() + Math.random(), dados: fullRow }, ...prev]);
    } else if (action === 'adicionar_lote') {
      const novasLinhas = payload.map((p, idx) => ({
        linha: Date.now() + idx + Math.random(),
        dados: ["", "", "", "", "", ...p]
      }));
      setter(prev => [...novasLinhas, ...prev]);
    } else if (action === 'atualizar') {
      setter(prev => prev.map(i => {
        if (i.linha === linha) {
          const n = [...i.dados];
          payload.forEach((v, idx) => { n[5 + idx] = String(v); });
          return { ...i, dados: n };
        }
        return i;
      }));
    } else if (action === 'excluir') {
      setter(prev => prev.filter(i => i.linha !== linha));
    }
  };

  const handleGravarDados = async (payload, aba, linha = null, silent = false, extraBody = {}) => {
    setIsModalOpen(false);
    setEditItem(null);
    setEditAtivoVar(null);
    setEditOrdemItem(null);
    setDevedorPreSelecionado('');
    setCustomDialog(null);
    const action = linha ? 'atualizar' : 'adicionar';
    applyOptimisticUpdate(aba, linha, payload, action);
    
    if (!silent) {
      setSyncStatus('syncing');
      showToast(linha ? "Alteração salva!" : "Lançamento registrado!");
    }
    try {
      const res = await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, aba, linha, payload, ...extraBody })
      });
      const json = await res.json();
      if (json.success) {
        if (!silent) {
          setSyncStatus('synced');
          fetchDados(true);
        }
      } else throw new Error(json.message || json.error);
    } catch (error) {
      if (!silent) {
        setSyncStatus('error');
        showToast("Falha ao sincronizar com o servidor.", "error");
        fetchDados(true);
      }
    }
  };

  const handleGravarLote = async (payloads, aba, msgSucesso = '', extraBody = {}) => {
    setIsModalOpen(false);
    setEditItem(null);
    setCustomDialog(null);
    applyOptimisticUpdate(aba, null, payloads, 'adicionar_lote');
    setSyncStatus('syncing');

    try {
      const res = await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'adicionar_lote', aba, payloads, ...extraBody })
      });
      const json = await res.json();
      if (!json.success) {
        for (const p of payloads) {
          await fetch('/api/proxy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'adicionar', aba, payload: p })
          });
        }
      }
      setSyncStatus('synced');
      fetchDados(true);
      showToast(msgSucesso || `${payloads.length} lançamentos registrados.`);
    } catch (e) {
      setSyncStatus('error');
      showToast("Erro ao processar lote.", "error");
      fetchDados(true);
    }
  };

  const handlePagarFaturaBanco = async (itensBanco, nomeBanco) => {
    const pendentes = itensBanco.filter(i => safeString(i.dados[11]).toUpperCase() !== 'PAGO');
    if (pendentes.length === 0) return;

    const itensParaAtualizar = pendentes.map(i => {
      const payload = [i.dados[5], i.dados[6], i.dados[7], i.dados[8], i.dados[9], i.dados[10], 'Pago', i.dados[12]];
      applyOptimisticUpdate('bdLancamentos', i.linha, payload, 'atualizar');
      return { linha: i.linha, payload };
    });

    setSyncStatus('syncing');
    try {
      const res = await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'atualizar_lote', aba: 'bdLancamentos', itens: itensParaAtualizar })
      });
      const json = await res.json();
      if (!json.success) {
        for (const item of itensParaAtualizar) {
          await fetch('/api/proxy', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'atualizar', aba: 'bdLancamentos', linha: item.linha, payload: item.payload })
          });
        }
      }
      setSyncStatus('synced');
      fetchDados(true);
      showToast(`Fatura ${nomeBanco} quitada.`);
    } catch (e) {
      setSyncStatus('error');
      showToast("Erro ao quitar fatura.", "error");
      fetchDados(true);
    }
  };

  // Replicar Contas Fixas ou Assinaturas Fixas do Mês Anterior em 1 Clique
  const handleReplicarFixosMesAnterior = async (apenasContasDiretas = true) => {
    const mesAnt = mesAtual === 0 ? 11 : mesAtual - 1;
    const anoAnt = mesAtual === 0 ? anoAtual - 1 : anoAtual;

    const candidatosMesAnt = gastosCartao.filter(g => {
      const d = parseDataBR(g.dados[5]);
      if (!d || d.getMonth() !== mesAnt || d.getFullYear() !== anoAnt) return false;
      if (apenasContasDiretas) {
        const tipo = safeString(g.dados[6]).toUpperCase();
        return isContaOuImovel(g) && tipo !== 'PIX / DÉBITO' && tipo !== 'PIX / DEBITO';
      } else {
        return !isContaOuImovel(g) && safeString(g.dados[6]).toUpperCase() === 'FIXO';
      }
    });

    if (candidatosMesAnt.length === 0) {
      showToast("Nenhum compromisso fixo encontrado no mês anterior.", "error");
      return;
    }

    const jaNoMesAtual = new Set(
      gastosCartao
        .filter(g => {
          const d = parseDataBR(g.dados[5]);
          return d && d.getMonth() === mesAtual && d.getFullYear() === anoAtual;
        })
        .map(g => `${safeString(g.dados[8]).toUpperCase()}__${safeString(g.dados[6]).toUpperCase()}`)
    );

    const novosLotes = [];
    candidatosMesAnt.forEach(g => {
      const chave = `${safeString(g.dados[8]).toUpperCase()}__${safeString(g.dados[6]).toUpperCase()}`;
      if (jaNoMesAtual.has(chave)) return;
      const dAnt = parseDataBR(g.dados[5]);
      const dia = Math.min(dAnt ? dAnt.getDate() : 10, 28);
      const novaData = formatDateToBR(new Date(anoAtual, mesAtual, dia));
      novosLotes.push([
        novaData,
        g.dados[6],
        parseCurrency(g.dados[7]),
        g.dados[8],
        g.dados[9],
        g.dados[10],
        "Pendente",
        novaData
      ]);
    });

    if (novosLotes.length === 0) {
      showToast("Todos os compromissos fixos já estão lançados neste mês.");
      return;
    }

    await handleGravarLote(novosLotes, 'bdLancamentos', `${novosLotes.length} compromissos fixos importados para ${meses[mesAtual]}.`);
  };

  const handleExcluir = async (linha, aba) => {
    applyOptimisticUpdate(aba, linha, null, 'excluir');
    setCustomDialog(null);
    setSyncStatus('syncing');
    try {
      const res = await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'excluir', aba, linha })
      });
      if ((await res.json()).success) {
        setSyncStatus('synced');
        fetchDados(true);
        showToast("Registro removido.");
      } else throw new Error();
    } catch (e) {
      setSyncStatus('error');
      showToast("Erro ao remover registro.", "error");
      fetchDados(true);
    }
  };

  const abrirEdicao = (item, tipoStr) => {
    setEditItem(item);
    if (tipoStr === 'devedor' && isDividaAparte(item)) {
      setModalType('divida_aparte');
    } else if (tipoStr === 'cartao' && isContaOuImovel(item)) {
      setModalType('conta_fixa');
    } else {
      setModalType(tipoStr);
    }
    setIsModalOpen(true);
  };

  const abrirNovaDividaAparte = (nomeCliente = '') => {
    setEditItem(null);
    setDevedorPreSelecionado(nomeCliente);
    setModalType('divida_aparte');
    setIsModalOpen(true);
  };

  const abrirNovaContaFixa = (subtipo = 'Conta Fixa') => {
    setEditItem(null);
    setSubtipoContaPre(subtipo);
    setModalType('conta_fixa');
    setIsModalOpen(true);
  };

  // Separação dos lançamentos do mês entre Contas Fixas/Imóvel/Pix e Cartões de Crédito (Memoizado p/ resposta instantânea)
  const { lancamentosDoMes, contasFixasDoMes, cartoesCreditoDoMes } = useMemo(() => {
    const doMes = gastosCartao.filter(g => {
      const dFatura = parseDataBR(g.dados[5]);
      return dFatura && dFatura.getMonth() === mesAtual && dFatura.getFullYear() === anoAtual;
    });
    return {
      lancamentosDoMes: doMes,
      contasFixasDoMes: doMes.filter(g => isContaOuImovel(g)),
      cartoesCreditoDoMes: doMes.filter(g => !isContaOuImovel(g))
    };
  }, [gastosCartao, mesAtual, anoAtual]);

  // Cálculos Globais de Patrimônio e Caixa (Memoizados p/ zero travamentos)
  const { totalInvestido, totalRecebiveisRua } = useMemo(() => {
    const acoesL = ativosVariaveis.filter(a => safeString(a.dados[1]).toUpperCase().includes('AÇÃO') || safeString(a.dados[1]).toUpperCase().includes('ACAO'));
    const fiisL = ativosVariaveis.filter(a => safeString(a.dados[1]).toUpperCase().includes('FII'));
    const criptoL = consolidarCriptos(historicoOrdens, cryptoLivePrices);
    const cVal = (lista) => lista.reduce((acc, i) => acc + parseCurrency(i.dados[6]), 0);
    const totFix = ativosFixos.reduce((acc, i) => {
      const vA = parseCurrency(i.dados[8]);
      const rf = calcFixa(vA, parseCurrency(i.dados[9]), parseDataBR(i.dados[5]), i.dados[10] || 'CDB', cdiMensal);
      return acc + rf.liquido;
    }, 0);
    const totInv = cVal(acoesL) + cVal(fiisL) + cVal(criptoL) + totFix;
    const totRec = devedores.reduce((acc, d) => {
      if (safeString(d.dados[9]) === 'Concluído') return acc;
      return acc + parseCurrency(d.dados[7]);
    }, 0);
    return { totalInvestido: totInv, totalRecebiveisRua: totRec };
  }, [ativosVariaveis, ativosFixos, historicoOrdens, cryptoLivePrices, cdiMensal, devedores]);

  const dadosCaixa = useMemo(() => {
    let renda = 0;
    let saidaCartoes = 0;
    let saidaContas = 0;
    let saidaOutros = 0;
    let lucroCobranca = 0;
    let proventosMes = 0;
    
    salarios.forEach(s => {
      const d = parseDataBR(s.dados[5]);
      if (d && d.getMonth() === mesAtual && d.getFullYear() === anoAtual) {
        renda += parseCurrency(s.dados[11]);
      }
    });
    
    cartoesCreditoDoMes.forEach(g => { saidaCartoes += parseCurrency(g.dados[7]); });
    contasFixasDoMes.forEach(g => { saidaContas += parseCurrency(g.dados[7]); });
    
    devedores.forEach(dev => {
      if (isDividaAparte(dev) && !isAparteComCaixa(dev)) return;
      const dAcordo = parseDataBR(dev.dados[5]);
      const vOriginal = parseCurrency(dev.dados[7]);
      const juros = parseCurrency(dev.dados[10]);
      const status = safeString(dev.dados[9]);
      const montanteFinal = vOriginal + (vOriginal * (juros / 100));

      if (dAcordo && dAcordo.getMonth() === mesAtual && dAcordo.getFullYear() === anoAtual && status !== 'Concluído') {
        saidaOutros += vOriginal;
      }
      if (status === 'Concluído' && dAcordo && dAcordo.getMonth() === mesAtual && dAcordo.getFullYear() === anoAtual) {
        renda += montanteFinal;
        lucroCobranca += (montanteFinal - vOriginal);
      }
    });
    
    historicoOrdens.forEach(o => {
      const d = parseDataBR(o.dados[5]); 
      if (!d || d.getMonth() !== mesAtual || d.getFullYear() !== anoAtual) return;

      const tipoOp = safeString(o.dados[7]).toUpperCase();
      const qtd = parseCurrency(o.dados[8]);
      const col9 = parseCurrency(o.dados[9]);

      if (tipoOp.includes('COMPRA')) {
        saidaOutros += col9;
      } else if (tipoOp.includes('VENDA') || tipoOp.includes('RESGATE') || tipoOp.includes('PROVENTO')) {
        const val = qtd * col9;
        renda += val;
        if (tipoOp.includes('PROVENTO')) proventosMes += val;
      }
    });

    const saidaTotal = saidaCartoes + saidaContas + saidaOutros;

    return { 
      renda: Number(renda.toFixed(2)), 
      saida: Number(saidaTotal.toFixed(2)),
      saidaCartoes: Number(saidaCartoes.toFixed(2)),
      saidaContas: Number(saidaContas.toFixed(2)),
      livre: Number((renda - saidaTotal).toFixed(2)), 
      lucroCobranca: Number(lucroCobranca.toFixed(2)),
      proventosMes: Number(proventosMes.toFixed(2))
    };
  }, [salarios, cartoesCreditoDoMes, contasFixasDoMes, devedores, historicoOrdens, mesAtual, anoAtual]);

  const patrimonioGlobal = totalInvestido + totalRecebiveisRua + Math.max(0, dadosCaixa.livre);
  const nomesClientesExistentes = useMemo(
    () => Array.from(new Set(devedores.map(d => safeString(d.dados[6])).filter(Boolean))),
    [devedores]
  );

  // Resumo da Divisão da Renda / Orçamento do Mês (usado no Início, na Aba Orçamento e nos Alertas)
  const resumoOrcamento = useMemo(
    () =>
      calcularResumoOrcamento({
        orcamento: orcamentoDivisao,
        rendaMes: dadosCaixa.renda,
        lancamentosMes: lancamentosDoMes,
        ativosFixos,
        historicoOrdens,
        mesAtual,
        anoAtual
      }),
    [orcamentoDivisao, dadosCaixa.renda, lancamentosDoMes, ativosFixos, historicoOrdens, mesAtual, anoAtual]
  );

  const listaNotificacoesComOrcamento = useMemo(() => {
    const alertasOrc = [];
    (resumoOrcamento?.potes || []).forEach((p) => {
      if (p.tipo !== 'investimento' && (p.status === 'estourado' || p.status === 'atencao')) {
        alertasOrc.push({
          id: `orc_${p.id}`,
          categoria: 'Orçamento Mensal',
          titulo: p.status === 'estourado' ? `Teto excedido: ${p.nome}` : `Atenção no pote: ${p.nome}`,
          subtitulo: `${p.usoPct}% do planejado (Meta: R$ ${formatMoney(p.metaValor)})`,
          valor: p.realizado,
          diffDias: p.status === 'estourado' ? -1 : 0,
          urgencia: p.status === 'estourado' ? 'atrasado' : 'hoje',
          acaoTab: 'orcamento'
        });
      }
    });
    return [...alertasOrc, ...listaNotificacoes];
  }, [resumoOrcamento, listaNotificacoes]);

  // Projeção dos próximos 4 meses (Compromissos já lançados vs. Recebíveis agendados)
  const projecaoFutura = useMemo(() => {
    const lista = [];
    for (let offset = 1; offset <= 4; offset++) {
      const dRef = new Date(anoAtual, mesAtual + offset, 1);
      const m = dRef.getMonth();
      const a = dRef.getFullYear();

      let compromissos = 0;
      gastosCartao.forEach(g => {
        const d = parseDataBR(g.dados[5]);
        const st = safeString(g.dados[11]).toUpperCase();
        if (d && d.getMonth() === m && d.getFullYear() === a && st !== 'PAGO' && st !== 'ADIANTADO') {
          compromissos += parseCurrency(g.dados[7]);
        }
      });

      let recebiveis = 0;
      devedores.forEach(dev => {
        const d = parseDataBR(dev.dados[8]);
        if (d && d.getMonth() === m && d.getFullYear() === a && safeString(dev.dados[9]) !== 'Concluído') {
          const v = parseCurrency(dev.dados[7]);
          const j = parseCurrency(dev.dados[10]);
          recebiveis += v + (v * (j / 100));
        }
      });

      lista.push({
        label: `${mesesCurtos[m]}/${String(a).slice(2)}`,
        mes: m,
        ano: a,
        compromissos,
        recebiveis
      });
    }
    return lista;
  }, [gastosCartao, devedores, mesAtual, anoAtual]);

  // Histórico dos Últimos 6 Meses + Resumo Acumulado do Ano (Sugestão 4)
  const { historico6Meses, resumoAnoAcumulado } = useMemo(() => {
    const hist6 = [];
    for (let offset = -5; offset <= 0; offset++) {
      const dRef = new Date(anoAtual, mesAtual + offset, 1);
      const m = dRef.getMonth();
      const a = dRef.getFullYear();

      let entradas = 0;
      let saidas = 0;
      let lucroPassivo = 0;

      salarios.forEach(s => {
        const d = parseDataBR(s.dados[5]);
        if (d && d.getMonth() === m && d.getFullYear() === a) {
          entradas += parseCurrency(s.dados[11]);
        }
      });

      gastosCartao.forEach(g => {
        const d = parseDataBR(g.dados[5]);
        if (d && d.getMonth() === m && d.getFullYear() === a) {
          saidas += parseCurrency(g.dados[7]);
        }
      });

      devedores.forEach(dev => {
        if (isDividaAparte(dev)) return;
        const d = parseDataBR(dev.dados[5]);
        if (d && d.getMonth() === m && d.getFullYear() === a && safeString(dev.dados[9]) === 'Concluído') {
          const v = parseCurrency(dev.dados[7]);
          const j = parseCurrency(dev.dados[10]);
          const luc = v * (j / 100);
          entradas += luc;
          lucroPassivo += luc;
        }
      });

      historicoOrdens.forEach(o => {
        const d = parseDataBR(o.dados[5]);
        if (d && d.getMonth() === m && d.getFullYear() === a && safeString(o.dados[7]).toUpperCase().includes('PROVENTO')) {
          const val = parseCurrency(o.dados[8]) * parseCurrency(o.dados[9]);
          entradas += val;
          lucroPassivo += val;
        }
      });

      hist6.push({
        label: mesesCurtos[m],
        entradas: Number(entradas.toFixed(2)),
        saidas: Number(saidas.toFixed(2)),
        lucroPassivo: Number(lucroPassivo.toFixed(2))
      });
    }

    let salariosAno = 0;
    let rendaPassivaAno = 0;
    let gastosAno = 0;

    salarios.forEach(s => {
      const d = parseDataBR(s.dados[5]);
      if (d && d.getFullYear() === anoAtual) salariosAno += parseCurrency(s.dados[11]);
    });

    gastosCartao.forEach(g => {
      const d = parseDataBR(g.dados[5]);
      if (d && d.getFullYear() === anoAtual) gastosAno += parseCurrency(g.dados[7]);
    });

    devedores.forEach(dev => {
      if (isDividaAparte(dev)) return;
      const d = parseDataBR(dev.dados[5]);
      if (d && d.getFullYear() === anoAtual && safeString(dev.dados[9]) === 'Concluído') {
        const v = parseCurrency(dev.dados[7]);
        const j = parseCurrency(dev.dados[10]);
        rendaPassivaAno += v * (j / 100);
      }
    });

    historicoOrdens.forEach(o => {
      const d = parseDataBR(o.dados[5]);
      if (d && d.getFullYear() === anoAtual && safeString(o.dados[7]).toUpperCase().includes('PROVENTO')) {
        rendaPassivaAno += parseCurrency(o.dados[8]) * parseCurrency(o.dados[9]);
      }
    });

    return {
      historico6Meses: hist6,
      resumoAnoAcumulado: {
        salariosAno: Number(salariosAno.toFixed(2)),
        rendaPassivaAno: Number(rendaPassivaAno.toFixed(2)),
        gastosAno: Number(gastosAno.toFixed(2))
      }
    };
  }, [salarios, gastosCartao, devedores, historicoOrdens, mesAtual, anoAtual]);

  // Tela de Abertura (Splash Screen Private Banking)
  if (isGlobalLoading || showSplash) {
    return (
      <div className="min-h-screen bg-[#06070a] text-zinc-100 flex flex-col items-center justify-center relative overflow-hidden select-none">
        <div className="w-64 h-64 rounded-full bg-emerald-500/15 blur-3xl absolute animate-splash-glow pointer-events-none" />
        <div className="relative flex flex-col items-center animate-splash-logo">
          <div className="w-24 h-24 rounded-[26px] overflow-hidden border border-emerald-400/30 shadow-[0_20px_50px_-12px_rgba(16,185,129,0.45)] mb-5 bg-[#06090a]">
            <img src="/icon-192.png" alt="AppFinance" className="w-full h-full object-cover" />
          </div>
          <h1 className="text-lg font-bold tracking-tight text-white">AppFinance</h1>
          <span className="text-[10px] font-semibold uppercase tracking-[0.26em] text-emerald-400/90 mt-1">
            Private Banking
          </span>
          <div className="w-36 h-[3px] bg-zinc-900 rounded-full overflow-hidden mt-7 border border-white/5">
            <div className="w-1/2 h-full bg-gradient-to-r from-transparent via-emerald-400 to-transparent animate-shimmer-bar" />
          </div>
        </div>
      </div>
    );
  }

  // Tela de Bloqueio por PIN Bancário (4 dígitos)
  if (isLocked && savedPin) {
    return (
      <div className="min-h-screen bg-[#06070a] text-zinc-100 flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-xs card-private rounded-3xl p-6 text-center shadow-2xl animate-modal-in">
          <div className="w-14 h-14 rounded-2xl overflow-hidden border border-emerald-400/30 mx-auto mb-4 shadow-lg">
            <img src="/icon-192.png" alt="AppFinance" className="w-full h-full object-cover" />
          </div>
          <h2 className="text-base font-semibold text-zinc-100">Acesso Protegido</h2>
          <p className="text-xs text-zinc-400 mt-1 mb-6">Digite seu PIN bancário de 4 dígitos</p>
          
          <div className="flex justify-center gap-3 mb-6">
            {[0, 1, 2, 3].map(idx => (
              <div key={idx} className={`w-3.5 h-3.5 rounded-full border transition-all ${pinInput.length > idx ? 'bg-emerald-500 border-emerald-500' : 'border-zinc-700 bg-zinc-900'}`} />
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(num => (
              <button
                key={num}
                onClick={() => {
                  const next = (pinInput + num).slice(0, 4);
                  setPinInput(next);
                  if (next.length === 4) {
                    if (next === savedPin) {
                      setIsLocked(false);
                      setPinInput('');
                    } else {
                      setTimeout(() => setPinInput(''), 300);
                    }
                  }
                }}
                className="py-3.5 rounded-xl bg-[#181a20] hover:bg-zinc-800 text-zinc-100 font-semibold text-base active:scale-95 transition-all"
              >
                {num}
              </button>
            ))}
            <div />
            <button
              onClick={() => {
                const next = (pinInput + '0').slice(0, 4);
                setPinInput(next);
                if (next.length === 4) {
                  if (next === savedPin) {
                    setIsLocked(false);
                    setPinInput('');
                  } else {
                    setTimeout(() => setPinInput(''), 300);
                  }
                }
              }}
              className="py-3.5 rounded-xl bg-[#181a20] hover:bg-zinc-800 text-zinc-100 font-semibold text-base active:scale-95 transition-all"
            >
              0
            </button>
            <button
              onClick={() => setPinInput(p => p.slice(0, -1))}
              className="py-3.5 rounded-xl bg-[#181a20] hover:bg-zinc-800 text-zinc-400 font-medium text-xs active:scale-95 transition-all"
            >
              Apagar
            </button>
          </div>
        </div>
      </div>
    );
  }

  const qtdUrgentes = listaNotificacoesComOrcamento.filter(n => n.urgencia === 'atrasado' || n.urgencia === 'hoje').length;

  const handleExportBackup = () => {
    const backup = {
      exportadoEm: new Date().toISOString(),
      configuracoes: appSettings,
      orcamentoDivisao,
      bancos: bancosContas,
      rendas: salarios,
      lancamentos: gastosCartao,
      devedores,
      rendaFixa: ativosFixos,
      rendaVariavel: ativosVariaveis,
      historicoOrdens,
      dividasFuturas,
      regrasLugares
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `appfinance_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Backup completo exportado!");
  };

  const handleProcessarNotificacaoAuto = async (textoLivre) => {
    try {
      const res = await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'auto_notificacao', texto: textoLivre })
      });
      const json = await res.json();
      if (json.success) {
        showToast(json.resumo || "Lançamento registrado!");
        exibirBannerPush({
          title: 'AppFinance • Novo Lançamento',
          body: json.resumo || textoLivre,
          url: '/?tab=contas'
        });
        fetchDados(true);
      } else {
        showToast(json.message || json.error || "Não foi possível interpretar o texto informado.", "error");
      }
    } catch (_) {
      showToast("Falha ao processar texto bancário.", "error");
    }
  };

  const handleSalvarConfigAutomacao = async (novasRegras, novasDividas, msgToast = '') => {
    const regrasFinal = Array.isArray(novasRegras) ? novasRegras : regrasLugares;
    const dividasFinal = Array.isArray(novasDividas) ? novasDividas : dividasFuturas;
    setRegrasLugares(regrasFinal);
    setDividasFuturas(dividasFinal);
    try {
      localStorage.setItem('appfinance_regras_lugares', JSON.stringify(regrasFinal));
      localStorage.setItem('appfinance_dividas_futuras', JSON.stringify(dividasFinal));
    } catch (_) {}
    try {
      await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'salvar_config_automacao',
          regras_lugares: regrasFinal,
          dividas_futuras: dividasFinal
        })
      });
      if (msgToast) showToast(msgToast);
    } catch (_) {
      if (msgToast) showToast(msgToast);
    }
  };

  const handleSalvarOrcamento = async (novoOrc, msgToast = 'Divisão de orçamento salva!') => {
    setOrcamentoDivisao(novoOrc);
    try {
      localStorage.setItem('appfinance_orcamento_divisao', JSON.stringify(novoOrc));
      const rawCache = localStorage.getItem('appfinance_cache_v3');
      if (rawCache) {
        const parsed = JSON.parse(rawCache);
        if (parsed?.data) {
          parsed.data.orcamento_divisao = novoOrc;
          localStorage.setItem('appfinance_cache_v3', JSON.stringify(parsed));
        }
      }
    } catch (_) {}
    if (msgToast) showToast(msgToast);
    setSyncStatus('syncing');
    try {
      const res = await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'salvar_orcamento_divisao', orcamento: novoOrc })
      });
      const json = await res.json();
      setSyncStatus(json.success ? 'synced' : 'error');
    } catch (_) {
      setSyncStatus('error');
    }
  };

  // ==========================================
  // HANDLERS SUPABASE: WEB PUSH, AMORTIZAÇÃO, SALDO REAL, GMAIL & OPEN FINANCE
  // ==========================================
  const handleAtivarWebPush = async (forcarRenovacao = false) => {
    if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      showToast('Este navegador não suporta Web Push. Instale o App na Tela Inicial (Chrome/Safari).', 'error');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        showToast('Permissão de notificação negada no aparelho.', 'error');
        return;
      }
      const vapidKey = pushStatus?.vapid_public_key;
      if (!vapidKey) {
        showToast('Chave VAPID ainda não carregada. Atualize a página e tente novamente.', 'error');
        return;
      }
      const regInit = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
      await regInit.update().catch(() => {});
      if (regInit.waiting) {
        regInit.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      let replaceEndpoint = '';
      if (forcarRenovacao && sub) {
        replaceEndpoint = sub.endpoint;
        await sub.unsubscribe().catch(() => {});
        sub = null;
      }
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidKey)
        });
      }
      const ua = navigator.userAgent || '';
      const deviceLabel = /Android/i.test(ua)
        ? 'Android • PWA'
        : /iPhone|iPad/i.test(ua)
          ? 'iPhone • PWA'
          : /Windows/i.test(ua)
            ? 'Windows • Navegador'
            : 'Dispositivo Web';

      const res = await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'push_subscribe',
          subscription: sub.toJSON(),
          deviceLabel,
          replaceEndpoint
        })
      });
      const json = await res.json();
      if (json.success) {
        showToast(forcarRenovacao ? 'Inscrição Push renovada com motor v4!' : 'Notificações Push nativas ativadas neste aparelho!');
        fetchDados(true);
      } else {
        showToast(json.error || 'Erro ao registrar Push no servidor.', 'error');
      }
    } catch (err) {
      showToast(`Erro ao ativar Push: ${err?.message || 'verifique permissões'}`, 'error');
    }
  };

  const handleTestarPushSegundoPlano = async () => {
    try {
      const res = await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({ action: 'push_test_delay', delaySec: 10 })
      });
      const json = await res.json();
      if (json.success) {
        showToast('Agendado! Feche o app ou bloqueie a tela agora — o alerta chegará em 10s.');
        return true;
      }
      showToast(json.error || 'Falha ao agendar teste em segundo plano.', 'error');
      return false;
    } catch (_) {
      showToast('Falha ao agendar teste em segundo plano.', 'error');
      return false;
    }
  };

  const handleTestarWebPush = async () => {
    exibirBannerPush({
      title: 'AppFinance Banking',
      body: 'Notificação heads-up ativa! Seus vencimentos e movimentações aparecem assim no topo da tela.',
      url: '/?tab=dashboard'
    });
    try {
      const res = await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'push_test' })
      });
      const json = await res.json();
      if (json.success && json.sent > 0) {
        showToast(`Push entregue para ${json.sent} aparelho(s)!`);
        fetchDados(true);
      } else {
        showToast('Ative as notificações neste aparelho para receber também com o app fechado.', 'error');
      }
    } catch (_) {
      showToast('Falha ao enviar Push de teste.', 'error');
    }
  };

  const handleDispararAlertasPush = async () => {
    showToast('Verificando vencimentos no servidor...');
    try {
      const res = await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'push_disparar_alertas' })
      });
      const json = await res.json();
      if (json.success) {
        if (json.alertas?.length > 0) {
          exibirBannerPush({
            title: `AppFinance • ${json.alertas.length} Alerta(s)`,
            body: json.alertas.slice(0, 2).join(' • '),
            url: '/?tab=contas'
          });
        }
        showToast(json.sent > 0 ? `Alerta enviado (${json.alertas?.length || 1} pendências)!` : (json.message || 'Sem vencimentos hoje!'));
        fetchDados(true);
      } else {
        showToast(json.error || 'Erro ao disparar alertas.', 'error');
      }
    } catch (_) {
      showToast('Falha ao disparar alertas no servidor.', 'error');
    }
  };

  const handleAtualizarBancoConta = async (bancoObj) => {
    // Atualização otimista instantânea (0ms)
    setBancosContas(prev => {
      const existe = prev.some(b => (bancoObj.id && b.id === bancoObj.id) || b.nome.toLowerCase() === String(bancoObj.nome || '').toLowerCase());
      if (existe) {
        return prev.map(b => ((bancoObj.id && b.id === bancoObj.id) || b.nome.toLowerCase() === String(bancoObj.nome || '').toLowerCase()) ? { ...b, ...bancoObj } : b);
      }
      return [...prev, { id: Date.now(), cor: '#10b981', incluir_no_saldo_total: true, ...bancoObj }];
    });
    if (bancoObj.nome && !meusBancos.includes(bancoObj.nome)) {
      setMeusBancos(prev => [...prev, bancoObj.nome]);
    }
    showToast(`Conta ${bancoObj.nome} atualizada!`);
    setSyncStatus('syncing');
    try {
      const res = await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'atualizar_banco_conta', banco: bancoObj })
      });
      const json = await res.json();
      if (json.success) {
        setSyncStatus('synced');
        fetchDados(true);
      } else {
        throw new Error(json.error || 'Falha ao salvar conta');
      }
    } catch (_) {
      setSyncStatus('error');
      showToast('Erro ao sincronizar conta no servidor.', 'error');
      fetchDados(true);
    }
  };

  const handleConfirmarAmortizacao = async (amortizacaoPayload) => {
    setAmortizarContrato(null);
    setSyncStatus('syncing');
    showToast(`Adiantamento registrado! Economia de R$ ${Number(amortizacaoPayload.jurosEconomizados || 0).toFixed(2)}`);
    try {
      const res = await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'registrar_amortizacao', amortizacao: amortizacaoPayload })
      });
      const json = await res.json();
      if (json.success) {
        setSyncStatus('synced');
        fetchDados(true);
      } else {
        throw new Error(json.error || 'Erro ao registrar amortização');
      }
    } catch (err) {
      setSyncStatus('error');
      showToast(err?.message || 'Erro ao registrar adiantamento.', 'error');
      fetchDados(true);
    }
  };

  const handleExcluirAmortizacao = async (idAmort) => {
    setAmortizacoesHistorico(prev => prev.filter(h => h.id !== idAmort));
    showToast('Registro de amortização removido.');
    setSyncStatus('syncing');
    try {
      const res = await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'excluir_amortizacao', id: idAmort })
      });
      const json = await res.json();
      if (json.success) {
        setSyncStatus('synced');
        fetchDados(true);
      } else throw new Error();
    } catch (_) {
      setSyncStatus('error');
      showToast('Erro ao remover amortização.', 'error');
      fetchDados(true);
    }
  };

  const handleSyncGmailManual = async () => {
    showToast('Buscando e-mails bancários no Gmail...');
    try {
      const res = await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'sync_gmail_now' })
      });
      const json = await res.json();
      if (json.success) {
        showToast(json.resumo || `${json.capturados || 0} lançamento(s) capturado(s) do Gmail!`);
        fetchDados(true);
      } else {
        showToast(json.message || 'Configure o gatilho GmailSync.gs para sincronizar e-mails.', 'error');
      }
    } catch (_) {
      showToast('Erro ao sincronizar Gmail.', 'error');
    }
  };

  const handleSyncOpenFinance = async ({ clientId, clientSecret, itemId }) => {
    showToast('Sincronizando contas via Open Finance...');
    try {
      const res = await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'open_finance_sync', clientId, clientSecret, itemId })
      });
      const json = await res.json();
      if (json.success) {
        showToast(json.resumo || 'Contas e extratos sincronizados!');
        fetchDados(true);
      } else {
        showToast(json.error || 'Credenciais Open Finance inválidas.', 'error');
      }
    } catch (_) {
      showToast('Erro na conexão Open Finance.', 'error');
    }
  };

  return (
    <main className={`min-h-screen bg-[#06070a] text-zinc-100 pb-24 font-sans relative ${theme === 'light' ? 'theme-light' : ''}`}>
      {/* Banner Flutuante Heads-Up (Estilo WhatsApp — aparece por alguns segundos no topo e fica na Central) */}
      {pushBanner && (
        <div
          onClick={() => {
            const url = pushBanner.url || '';
            setPushBanner(null);
            if (url.includes('tab=orcamento')) setActiveTab('orcamento');
            else if (url.includes('tab=contas')) setActiveTab('contas');
            else if (url.includes('tab=cartoes')) setActiveTab('cartoes');
            else if (url.includes('tab=patrimonio')) setActiveTab('patrimonio');
            else if (url.includes('tab=devedores')) setActiveTab('devedores');
            else setIsNotifOpen(true);
          }}
          className="fixed top-3 left-1/2 z-[350] w-[94%] max-w-md cursor-pointer animate-push-banner"
        >
          <div className="bg-[#11141c]/95 backdrop-blur-xl border border-emerald-500/35 rounded-2xl p-3.5 shadow-[0_18px_45px_-10px_rgba(0,0,0,0.85)] flex items-start gap-3">
            <img src="/icon-192.png" alt="AF" className="w-10 h-10 rounded-xl shrink-0 border border-emerald-400/25 shadow-md" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white truncate">{pushBanner.title}</span>
                <span className="text-[10px] text-emerald-400 font-medium shrink-0">agora</span>
              </div>
              <p className="text-[11px] text-zinc-300 mt-0.5 line-clamp-2 leading-snug">{pushBanner.body}</p>
            </div>
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setPushBanner(null); }}
              className="text-zinc-500 hover:text-white p-1 -mr-1 -mt-1"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Toast Notification Bancário */}
      {notification && !pushBanner && (
        <div className={`fixed top-4 left-1/2 -translate-x-1/2 z-[340] px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-2.5 border w-[92%] max-w-sm backdrop-blur-xl animate-push-banner ${notification.type === 'success' ? 'bg-[#11141c]/95 border-emerald-500/40 text-emerald-400' : 'bg-[#11141c]/95 border-rose-500/40 text-rose-400'}`}>
          {notification.type === 'success' ? <CheckCircle size={17}/> : <AlertCircle size={17}/>}
          <span className="font-medium text-xs text-zinc-100">{notification.message}</span>
        </div>
      )}

      {/* Diálogos de Confirmação, Rolagem e Abatimento */}
      {customDialog && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[300] flex justify-center items-center p-4">
          <div className="bg-[#121318] border border-[#1f2128] rounded-2xl p-6 w-full max-w-sm shadow-2xl">
            {customDialog.type === 'delete' && (
              <>
                <div className="w-12 h-12 rounded-xl bg-rose-500/10 text-rose-400 flex items-center justify-center mx-auto mb-4"><Trash2 size={24}/></div>
                <h3 className="text-center text-base font-semibold text-white mb-1">Confirmar exclusão</h3>
                <p className="text-center text-xs text-zinc-400 mb-6">{customDialog.message}</p>
                <div className="flex gap-2.5">
                  <button onClick={() => setCustomDialog(null)} className="flex-1 py-3 rounded-xl bg-[#181a20] text-zinc-300 font-medium text-xs active:scale-95">Cancelar</button>
                  <button onClick={() => handleExcluir(customDialog.linha, customDialog.aba)} className="flex-1 py-3 rounded-xl bg-rose-600 text-white font-semibold text-xs active:scale-95">Confirmar</button>
                </div>
              </>
            )}
            {customDialog.type === 'rolar' && (
              <RolagemModal item={customDialog.item} totalAtual={customDialog.totalAtual} onClose={() => setCustomDialog(null)} onSave={handleGravarDados} />
            )}
            {customDialog.type === 'abater_aparte' && (
              <AbaterAparteModal item={customDialog.item} onClose={() => setCustomDialog(null)} onSave={handleGravarDados} />
            )}
          </div>
        </div>
      )}

      {/* Modal Completo de Configurações & Automação 100% */}
      {isSettingsOpen && (
        <SettingsModal
          onClose={() => { setIsSettingsOpen(false); setSettingsTabInicial('geral'); }}
          abaInicialModal={settingsTabInicial}
          theme={theme}
          onToggleTheme={toggleTheme}
          settings={{ ...appSettings, metaPatrimonio }}
          onSaveSettings={(novasCfg) => {
            const normalizado = {
              ...novasCfg,
              metaPatrimonio: parseCurrency(novasCfg.metaPatrimonio) || 100000,
              tetoCartao: parseCurrency(novasCfg.tetoCartao) || 0
            };
            setAppSettings(normalizado);
            setMetaPatrimonio(normalizado.metaPatrimonio);
            try {
              localStorage.setItem('appfinance_settings', JSON.stringify(normalizado));
              localStorage.setItem('appfinance_meta', String(normalizado.metaPatrimonio));
            } catch (_) {}
            setIsSettingsOpen(false);
            showToast("Configurações salvas na nuvem!");
            fetch('/api/proxy', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'salvar_app_settings', settings: normalizado })
            }).catch(() => {});
          }}
          savedPin={savedPin}
          onSavePin={(novoPin) => {
            if (novoPin) {
              localStorage.setItem('appfinance_pin', novoPin);
              setSavedPin(novoPin);
              showToast("PIN bancário ativado.");
            } else {
              localStorage.removeItem('appfinance_pin');
              setSavedPin('');
              showToast("Bloqueio por PIN removido.");
            }
          }}
          onLockNow={() => {
            setIsSettingsOpen(false);
            setIsLocked(true);
          }}
          bancosRows={bancosRows}
          bancosContas={bancosContas}
          meusBancos={meusBancos}
          onAddBanco={async (payloadBanco) => {
            await handleGravarDados(payloadBanco, 'meus_bancos');
          }}
          onAtualizarBancoConta={handleAtualizarBancoConta}
          onDeleteBanco={async (linhaBanco) => {
            await handleExcluir(linhaBanco, 'meus_bancos');
          }}
          onImportarLoteCartao={async (lotes) => {
            setIsSettingsOpen(false);
            await handleGravarLote(lotes, 'bdLancamentos', `${lotes.length} compras importadas com sucesso!`);
          }}
          onProcessarNotificacaoAuto={handleProcessarNotificacaoAuto}
          onExportBackup={handleExportBackup}
          regrasLugares={regrasLugares}
          dividasFuturas={dividasFuturas}
          pushStatus={pushStatus}
          notificacoesLog={notificacoesLog}
          onAtivarWebPush={handleAtivarWebPush}
          onTestarWebPush={handleTestarWebPush}
          onTestarPushSegundoPlano={handleTestarPushSegundoPlano}
          onDispararAlertasPush={handleDispararAlertasPush}
          onAbrirComprovante={() => {
            setIsSettingsOpen(false);
            setIsComprovanteOpen(true);
          }}
          onSaveRegrasLugares={(novasRegras) => handleSalvarConfigAutomacao(novasRegras, dividasFuturas)}
          showToast={showToast}
        />
      )}

      {/* Modal: Adiantamento de Parcelas & Amortização Extraordinária */}
      {amortizarContrato && (
        <AmortizacaoModal
          contrato={amortizarContrato.contrato}
          parcelasPendentes={amortizarContrato.parcelasPendentes}
          cdiMensal={cdiMensal}
          bancos={bancosContas.length > 0 ? bancosContas : meusBancos}
          onClose={() => setAmortizarContrato(null)}
          onConfirmarAmortizacao={handleConfirmarAmortizacao}
        />
      )}

      {/* Modal: Captura Inteligente (Comprovante Print/PDF, Gmail Sync & Open Finance) */}
      {isComprovanteOpen && (
        <ComprovanteModal
          onClose={() => { setIsComprovanteOpen(false); setComprovanteTextoInicial(''); }}
          bancos={bancosContas.length > 0 ? bancosContas : meusBancos}
          regrasLugares={regrasLugares}
          textoInicial={comprovanteTextoInicial}
          onConfirmarLancamento={async (payload) => {
            await handleGravarDados(payload, 'bdLancamentos');
          }}
          onSaveRegraRapida={async (novaRegra) => {
            const listaSemDuplicata = regrasLugares.filter(
              r => String(r.termo || '').toLowerCase() !== novaRegra.termo.toLowerCase()
            );
            await handleSalvarConfigAutomacao([novaRegra, ...listaSemDuplicata], dividasFuturas, `Regra "${novaRegra.termo}" salva!`);
          }}
          onSyncGmailManual={handleSyncGmailManual}
          onSyncOpenFinance={handleSyncOpenFinance}
          showToast={showToast}
        />
      )}

      {/* Modal Rápido: Pré-definir Lugar / Razão Social a partir de um gasto */}
      {regraModalItem && (
        <RegraLugarRapidaModal
          itemInicial={regraModalItem}
          dividasFuturas={dividasFuturas}
          onClose={() => setRegraModalItem(null)}
          onSaveRegra={async (novaRegra) => {
            const listaSemDuplicata = regrasLugares.filter(
              r => String(r.termo || '').toLowerCase() !== novaRegra.termo.toLowerCase()
            );
            const novasRegras = [novaRegra, ...listaSemDuplicata];
            await handleSalvarConfigAutomacao(novasRegras, dividasFuturas, `Regra "${novaRegra.termo}" pré-definida para ${novaRegra.categoria}!`);
            if (regraModalItem.linha && regraModalItem.dados) {
              const d = regraModalItem.dados;
              const novoTipo = novaRegra.tipoLancamento === 'Padrao' ? d[6] : novaRegra.tipoLancamento;
              await handleGravarDados(
                [d[5], novoTipo, d[7], novaRegra.nomeExibicao || d[8], novaRegra.categoria, d[10], d[11], d[12]],
                'bdLancamentos',
                regraModalItem.linha
              );
            }
            setRegraModalItem(null);
          }}
        />
      )}

      {/* Modal: Cadastrar / Editar Contrato do Apartamento ou Dívida Futura */}
      {isDividaModalOpen && (
        <DividaFuturaModal
          itemInicial={dividaModalItem}
          onClose={() => { setIsDividaModalOpen(false); setDividaModalItem(null); }}
          onSaveDivida={async (payloadDivida, qtdMesesAgendar = 0) => {
            const existe = dividasFuturas.some(d => d.id === payloadDivida.id);
            const novasDividas = existe
              ? dividasFuturas.map(d => (d.id === payloadDivida.id ? payloadDivida : d))
              : [...dividasFuturas, payloadDivida];

            let novasRegras = [...regrasLugares];
            if (payloadDivida.razaoSocial) {
              const termoLimpo = payloadDivida.razaoSocial.toLowerCase().trim();
              const regraAuto = {
                id: `div_${payloadDivida.id}`,
                termo: termoLimpo,
                nomeExibicao: payloadDivida.ehImovel ? `Parcela ${payloadDivida.nome}` : payloadDivida.nome,
                categoria: payloadDivida.ehImovel ? 'Imóvel / Obra' : 'Contas Fixas',
                tipoLancamento: payloadDivida.ehImovel ? 'Parcela Imóvel' : 'Conta Fixa'
              };
              novasRegras = [regraAuto, ...novasRegras.filter(r => String(r.termo || '').toLowerCase() !== termoLimpo)];
            }

            setIsDividaModalOpen(false);
            setDividaModalItem(null);
            await handleSalvarConfigAutomacao(novasRegras, novasDividas, `Contrato "${payloadDivida.nome}" salvo com sucesso!`);

            const qtdMeses = parseInt(qtdMesesAgendar, 10) || 0;
            if (qtdMeses > 0) {
              const hoje = new Date();
              const diaVenc = parseInt(payloadDivida.diaVencimento, 10) || 15;
              const valParc = parseCurrency(payloadDivida.valorParcelaPadrao) ||
                Number((Math.max(0, parseCurrency(payloadDivida.valorTotal) - parseCurrency(payloadDivida.valorJaPagoAntes)) / Math.max(1, parseInt(payloadDivida.qtdParcelasTotal, 10) || qtdMeses)).toFixed(2));
              const tipoLanc = payloadDivida.ehImovel ? 'Parcela Imóvel' : 'Conta Fixa';
              const catLanc = payloadDivida.ehImovel ? 'Imóvel / Obra' : 'Contas Fixas';
              const lotes = [];

              for (let idx = 0; idx < qtdMeses; idx++) {
                const dMes = new Date(hoje.getFullYear(), hoje.getMonth() + idx, diaVenc);
                const vMesBR = formatDateToBR(dMes);
                lotes.push([
                  vMesBR,
                  tipoLanc,
                  valParc,
                  `${payloadDivida.nome} (${idx + 1}/${qtdMeses})`,
                  catLanc,
                  'Boleto / Construtora',
                  'Pendente',
                  vMesBR
                ]);
              }
              await handleGravarLote(
                lotes,
                'bdLancamentos',
                `${lotes.length} parcelas futuras agendadas no Supabase!`,
                { divida_id: payloadDivida.id }
              );
            }
          }}
        />
      )}

      {/* Modal de Central de Notificações */}
      {isNotifOpen && (
        <NotificationsDrawer
          notificacoes={listaNotificacoesComOrcamento}
          notificacoesLog={notificacoesLog}
          pushStatus={pushStatus}
          hideValues={hideValues}
          onClose={() => setIsNotifOpen(false)}
          onNavigate={(notif) => {
            setIsNotifOpen(false);
            if (notif.dataRef) {
              setMesAtual(notif.dataRef.getMonth());
              setAnoAtual(notif.dataRef.getFullYear());
            }
            setActiveTab(notif.acaoTab);
            if (notif.cliente) setClienteAtivo(notif.cliente);
          }}
          onAtivarWebPush={handleAtivarWebPush}
          onTestarWebPush={handleTestarWebPush}
          onTestarPushSegundoPlano={handleTestarPushSegundoPlano}
          onDispararAlertasPush={handleDispararAlertasPush}
          showToast={showToast}
        />
      )}

      {/* Modal de Configuração de PIN */}
      {isPinModalOpen && (
        <PinConfigModal
          savedPin={savedPin}
          onClose={() => setIsPinModalOpen(false)}
          onSavePin={(novoPin) => {
            if (novoPin) {
              localStorage.setItem('appfinance_pin', novoPin);
              setSavedPin(novoPin);
              showToast("PIN bancário ativado.");
            } else {
              localStorage.removeItem('appfinance_pin');
              setSavedPin('');
              showToast("Bloqueio por PIN removido.");
            }
            setIsPinModalOpen(false);
          }}
          onLockNow={() => {
            setIsPinModalOpen(false);
            setIsLocked(true);
          }}
        />
      )}

      {/* Modal de Meta Patrimonial */}
      {isMetaModalOpen && (
        <MetaPatrimonioModal
          metaAtual={metaPatrimonio}
          onClose={() => setIsMetaModalOpen(false)}
          onSaveMeta={(novaMeta) => {
            setMetaPatrimonio(novaMeta);
            localStorage.setItem('appfinance_meta', String(novaMeta));
            setIsMetaModalOpen(false);
            showToast("Meta patrimonial atualizada.");
          }}
        />
      )}

      {/* Modal: Editar Ativo de Renda Variável (Ações / FIIs) */}
      {editAtivoVar && (
        <EditarAtivoVariavelModal
          item={editAtivoVar}
          onClose={() => setEditAtivoVar(null)}
          onSave={async (payload) => {
            await handleGravarDados(payload, 'DB_Investimentos_Variaveis', editAtivoVar.linha);
          }}
        />
      )}

      {/* Modal: Editar Ordem do Histórico (Compra / Venda / Provento / Resgate) */}
      {editOrdemItem && (
        <EditarOrdemModal
          item={editOrdemItem}
          onClose={() => setEditOrdemItem(null)}
          onSave={async (payload) => {
            await handleGravarDados(payload, 'DB_Historico_Ordens', editOrdemItem.linha);
          }}
        />
      )}

      {/* TOP BAR BANCÁRIA PREMIUM */}
      <header className="sticky top-0 z-40 bg-[#06070a]/90 backdrop-blur-xl border-b border-white/[0.06] px-4 py-3">
        <div className="max-w-2xl mx-auto flex justify-between items-center">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl overflow-hidden border border-emerald-400/30 shadow-[0_6px_18px_-4px_rgba(16,185,129,0.4)] shrink-0">
              <img src="/icon-192.png" alt="AF" className="w-full h-full object-cover" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-zinc-100 tracking-tight">AppFinance</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-semibold">{appSettings.titular || 'Private'}</span>
              </div>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className={`w-1.5 h-1.5 rounded-full ${syncStatus === 'syncing' ? 'bg-amber-400 animate-ping' : (syncStatus === 'error' ? 'bg-rose-500' : 'bg-emerald-500')}`} />
                <span className="text-[10px] text-zinc-400">
                  {syncStatus === 'syncing' ? 'Atualizando...' : 'Nuvem sincronizada'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Sino de Notificações */}
            <button
              onClick={() => setIsNotifOpen(true)}
              className="relative p-2 rounded-xl bg-[#11131a] border border-white/[0.07] text-zinc-300 hover:text-white hover:border-emerald-500/30"
              title="Notificações e Vencimentos"
            >
              <Bell size={17} />
              {listaNotificacoesComOrcamento.length > 0 && (
                <span className={`absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-bold flex items-center justify-center text-white shadow ${qtdUrgentes > 0 ? 'bg-rose-500' : 'bg-amber-500'}`}>
                  {listaNotificacoesComOrcamento.length}
                </span>
              )}
            </button>

            {/* Alternar Tema Claro / Escuro */}
            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl bg-[#11131a] border border-white/[0.07] text-zinc-300 hover:text-white hover:border-emerald-500/30"
              title={theme === 'dark' ? "Mudar para Tema Claro" : "Mudar para Tema Escuro"}
            >
              {theme === 'dark' ? <Sun size={17}/> : <Moon size={17}/>}
            </button>

            {/* Modo Privacidade */}
            <button
              onClick={() => setHideValues(!hideValues)}
              className="p-2 rounded-xl bg-[#11131a] border border-white/[0.07] text-zinc-300 hover:text-white hover:border-emerald-500/30"
              title={hideValues ? "Mostrar saldos" : "Ocultar saldos"}
            >
              {hideValues ? <EyeOff size={17}/> : <Eye size={17}/>}
            </button>

            {/* Configurações e Automação */}
            <button
              onClick={() => { setSettingsTabInicial('geral'); setIsSettingsOpen(true); }}
              className="p-2 rounded-xl bg-[#11131a] border border-white/[0.07] text-zinc-300 hover:text-white hover:border-emerald-500/30"
              title="Configurações"
            >
              <Settings size={17} />
            </button>

            {/* Atualizar Dados & Cotações */}
            <button
              onClick={handleRefreshManual}
              disabled={syncStatus === 'syncing'}
              className={`p-2 rounded-xl bg-[#11131a] border text-zinc-300 hover:text-white ${syncStatus === 'syncing' ? 'border-emerald-500/50 text-emerald-400' : 'border-white/[0.07] hover:border-emerald-500/30'}`}
              title="Atualizar dados e cotações"
            >
              <RefreshCw size={17} className={syncStatus === 'syncing' ? 'animate-spin text-emerald-400' : ''} />
            </button>
          </div>
        </div>

        {/* Seletor de Competência (Mês / Ano) */}
        <div className="max-w-2xl mx-auto mt-2.5 flex items-center justify-between bg-[#11131a] border border-white/[0.06] rounded-xl px-2 py-1">
          <button
            onClick={() => { setMesAtual(p => p === 0 ? 11 : p - 1); if (mesAtual === 0) setAnoAtual(a => a - 1); }}
            className="p-1.5 text-zinc-400 hover:text-white rounded-lg"
          >
            <ChevronLeft size={16}/>
          </button>
          <div className="flex items-center gap-2">
            <Calendar size={13} className="text-emerald-400" />
            <span className="text-xs font-semibold text-zinc-100">{meses[mesAtual]} de {anoAtual}</span>
          </div>
          <button
            onClick={() => { setMesAtual(p => p === 11 ? 0 : p + 1); if (mesAtual === 11) setAnoAtual(a => a + 1); }}
            className="p-1.5 text-zinc-400 hover:text-white rounded-lg"
          >
            <ChevronRight size={16}/>
          </button>
        </div>
      </header>

      {/* CONTEÚDO PRINCIPAL */}
      <div key={`${activeTab}-${carteiraDetalhe || ''}-${clienteAtivo || ''}`} className="p-4 max-w-2xl mx-auto space-y-5 animate-view-in">
        {activeTab === 'dashboard' && (
          <ResumoView
            dadosCaixa={dadosCaixa}
            bancosContas={bancosContas}
            onAtualizarBancoConta={handleAtualizarBancoConta}
            onAbrirGerenciarBancos={() => {
              setSettingsTabInicial('bancos');
              setIsSettingsOpen(true);
            }}
            patrimonioGlobal={patrimonioGlobal}
            totalInvestido={totalInvestido}
            totalRecebiveisRua={totalRecebiveisRua}
            metaPatrimonio={metaPatrimonio}
            onEditarMeta={() => setIsMetaModalOpen(true)}
            projecaoFutura={projecaoFutura}
            historico6Meses={historico6Meses}
            resumoAnoAcumulado={resumoAnoAcumulado}
            resumoOrcamento={resumoOrcamento}
            onAbrirOrcamento={() => setActiveTab('orcamento')}
            notificacoesUrgentes={listaNotificacoesComOrcamento.slice(0, 3)}
            onAbrirNotificacoes={() => setIsNotifOpen(true)}
            onAtalho={(acao) => {
              if (acao === 'comprovante') setIsComprovanteOpen(true);
              else if (acao === 'conta_fixa') abrirNovaContaFixa('Conta Fixa');
              else if (acao === 'juros_obra') abrirNovaContaFixa('Juros de Obra');
              else if (acao === 'divida_aparte') abrirNovaDividaAparte('');
              else {
                setEditItem(null);
                setModalType(acao);
                setIsModalOpen(true);
              }
            }}
            salarios={salarios}
            hist={historicoOrdens}
            mes={mesAtual}
            ano={anoAtual}
            hideValues={hideValues}
            onEdit={i => abrirEdicao(i, 'salario')}
            onDelete={l => setCustomDialog({ type: 'delete', aba: 'bdRendas', linha: l, message: 'Este lançamento de receita será excluído.' })}
          />
        )}

        {activeTab === 'orcamento' && (
          <OrcamentoView
            orcamento={orcamentoDivisao}
            onSalvarOrcamento={handleSalvarOrcamento}
            rendaMes={dadosCaixa.renda}
            lancamentosMes={lancamentosDoMes}
            todosLancamentos={gastosCartao}
            ativosFixos={ativosFixos}
            historicoOrdens={historicoOrdens}
            regrasLugares={regrasLugares}
            mesAtual={mesAtual}
            anoAtual={anoAtual}
            mesNome={meses[mesAtual]}
            hideValues={hideValues}
          />
        )}

        {activeTab === 'contas' && (
          <ContasFixasView
            todosLancamentos={gastosCartao}
            contasDoMes={contasFixasDoMes}
            amortizacoesHistorico={amortizacoesHistorico}
            mesNome={meses[mesAtual]}
            hideValues={hideValues}
            onNovaConta={(subtipo) => abrirNovaContaFixa(subtipo)}
            onAbrirComprovante={() => setIsComprovanteOpen(true)}
            onReplicarMesAnterior={() => handleReplicarFixosMesAnterior(true)}
            onEdit={i => abrirEdicao(i, 'conta_fixa')}
            onDelete={l => setCustomDialog({ type: 'delete', aba: 'bdLancamentos', linha: l, message: 'Esta conta será removida permanentemente.' })}
            onStatusChange={(i, s) => handleGravarDados([i.dados[5], i.dados[6], i.dados[7], i.dados[8], i.dados[9], i.dados[10], s, i.dados[12]], 'bdLancamentos', i.linha)}
            dividasFuturas={dividasFuturas}
            regrasLugares={regrasLugares}
            onAbrirAmortizacao={(contrato, parcelasPendentes) => {
              setAmortizarContrato({ contrato, parcelasPendentes });
            }}
            onExcluirAmortizacao={handleExcluirAmortizacao}
            onNovaDividaFutura={(presetImovel = false) => {
              setDividaModalItem(
                presetImovel
                  ? {
                      nome: '',
                      ehImovel: true,
                      razaoSocial: '',
                      valorTotal: '',
                      valorJaPagoAntes: '',
                      qtdParcelasTotal: 36,
                      previsaoTermino: ''
                    }
                  : null
              );
              setIsDividaModalOpen(true);
            }}
            onEditarDividaFutura={(divida) => {
              setDividaModalItem(divida);
              setIsDividaModalOpen(true);
            }}
            onExcluirDividaFutura={async (idDivida) => {
              const novas = dividasFuturas.filter(d => d.id !== idDivida);
              await handleSalvarConfigAutomacao(regrasLugares, novas, "Contrato removido do acompanhamento.");
            }}
            onPredefinirLugar={(item) => setRegraModalItem(item)}
            onAbrirRegrasLugares={() => {
              setSettingsTabInicial('lugares');
              setIsSettingsOpen(true);
            }}
          />
        )}
        
        {activeTab === 'patrimonio' && !carteiraDetalhe && (
          <CarteiraView
            ativosVar={ativosVariaveis}
            hist={historicoOrdens}
            ativosFixos={ativosFixos}
            liveCrypto={cryptoLivePrices}
            cdiMensal={cdiMensal}
            caixaLivreMes={dadosCaixa.livre}
            hideValues={hideValues}
            onAbrirDetalhe={setCarteiraDetalhe}
            onNovoInvestimento={() => { setEditItem(null); setModalType('ativo'); setIsModalOpen(true); }}
          />
        )}
        {activeTab === 'patrimonio' && carteiraDetalhe && (
          <CarteiraDetalheView
            tipo={carteiraDetalhe}
            ativosVar={ativosVariaveis}
            hist={historicoOrdens}
            ativosFixos={ativosFixos}
            liveCrypto={cryptoLivePrices}
            cdiMensal={cdiMensal}
            hideValues={hideValues}
            onVoltar={() => setCarteiraDetalhe(null)}
            onDelete={(l, a) => setCustomDialog({ type: 'delete', aba: a, linha: l, message: 'A operação será removida da carteira.' })}
            onEditVariavel={(item) => setEditAtivoVar(item)}
            onEditOrdem={(item) => setEditOrdemItem(item)}
            onEdit={(i, action, extra) => {
              if (action === 'resgate') {
                setEditItem(i);
                setResgateAtivoTipo(extra || '');
                setModalType('resgate');
                setIsModalOpen(true);
              } else {
                abrirEdicao(i, 'ativo');
              }
            }}
          />
        )}
        
        {activeTab === 'devedores' && !clienteAtivo && (
          <DevedoresView
            items={devedores}
            hideValues={hideValues}
            onAbrirCliente={setClienteAtivo}
            onNovoEmprestimo={() => { setEditItem(null); setModalType('devedor'); setIsModalOpen(true); }}
            onNovaDividaAparte={() => abrirNovaDividaAparte('')}
            onEdit={i => abrirEdicao(i, 'devedor')}
            onDelete={l => setCustomDialog({ type: 'delete', aba: 'bdDevedores', linha: l, message: 'O registro será removido permanentemente.' })}
            onStatusChange={(i, s) => handleGravarDados([i.dados[5], i.dados[6], i.dados[7], i.dados[8], s, i.dados[10], i.dados[11]], 'bdDevedores', i.linha)}
            onAbaterAparte={item => setCustomDialog({ type: 'abater_aparte', item })}
          />
        )}
        {activeTab === 'devedores' && clienteAtivo && (
          <ClienteDossieView
            nome={clienteAtivo}
            items={devedores}
            hideValues={hideValues}
            onVoltar={() => setClienteAtivo(null)}
            onStatusChange={(i, s) => handleGravarDados([i.dados[5], i.dados[6], i.dados[7], i.dados[8], s, i.dados[10], i.dados[11]], 'bdDevedores', i.linha)}
            onEdit={i => abrirEdicao(i, 'devedor')}
            onDelete={l => setCustomDialog({ type: 'delete', aba: 'bdDevedores', linha: l, message: 'O contrato será removido permanentemente.' })}
            onRolar={(item, totalAtual) => setCustomDialog({ type: 'rolar', item, totalAtual })}
            onAbaterAparte={item => setCustomDialog({ type: 'abater_aparte', item })}
            onNovaDividaAparte={() => abrirNovaDividaAparte(clienteAtivo)}
          />
        )}
        
        {activeTab === 'cartoes' && (
          <CartoesView
            items={cartoesCreditoDoMes}
            todosLancamentos={gastosCartao}
            mesAtual={mesAtual}
            anoAtual={anoAtual}
            rendaMes={dadosCaixa.renda}
            tetoCartao={appSettings.tetoCartao}
            hideValues={hideValues}
            onNovoGastoCartao={() => { setEditItem(null); setModalType('cartao'); setIsModalOpen(true); }}
            onAbrirComprovante={() => setIsComprovanteOpen(true)}
            onAbrirImportador={() => {
              setSettingsTabInicial('importar');
              setIsSettingsOpen(true);
            }}
            onReplicarFixosCartao={() => handleReplicarFixosMesAnterior(false)}
            onEdit={i => abrirEdicao(i, 'cartao')}
            onDelete={l => setCustomDialog({ type: 'delete', aba: 'bdLancamentos', linha: l, message: 'A despesa será removida da fatura.' })}
            onStatusChange={(i, s) => handleGravarDados([i.dados[5], i.dados[6], i.dados[7], i.dados[8], i.dados[9], i.dados[10], s, i.dados[12]], 'bdLancamentos', i.linha)}
            onPagarFaturaBanco={handlePagarFaturaBanco}
            onPredefinirLugar={(item) => setRegraModalItem(item)}
            onAbrirRegrasLugares={() => {
              setSettingsTabInicial('lugares');
              setIsSettingsOpen(true);
            }}
          />
        )}
      </div>

      {/* BARRA DE NAVEGAÇÃO INFERIOR (ESTILO PRIVATE BANKING) */}
      <nav className="fixed bottom-0 w-full bg-[#090b10]/95 backdrop-blur-2xl border-t border-white/[0.06] flex justify-around items-center py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] px-0.5 z-50">
        <NavButton active={activeTab === 'dashboard'} onClick={() => { setActiveTab('dashboard'); setCarteiraDetalhe(null); setClienteAtivo(null); }} icon={<LayoutDashboard size={19} />} label="Início" />
        <NavButton active={activeTab === 'orcamento'} onClick={() => { setActiveTab('orcamento'); setCarteiraDetalhe(null); setClienteAtivo(null); }} icon={<PieChart size={19} />} label="Orçamento" />
        <NavButton active={activeTab === 'contas'} onClick={() => { setActiveTab('contas'); setCarteiraDetalhe(null); setClienteAtivo(null); }} icon={<Building2 size={19} />} label="Contas" />
        <NavButton active={activeTab === 'cartoes'} onClick={() => { setActiveTab('cartoes'); setCarteiraDetalhe(null); setClienteAtivo(null); }} icon={<CreditCard size={19} />} label="Cartões" />
        <NavButton active={activeTab === 'patrimonio'} onClick={() => { setActiveTab('patrimonio'); setCarteiraDetalhe(null); setClienteAtivo(null); }} icon={<TrendingUp size={19} />} label="Investir" />
        <NavButton active={activeTab === 'devedores'} onClick={() => { setActiveTab('devedores'); setCarteiraDetalhe(null); setClienteAtivo(null); }} icon={<Users size={19} />} label="Cobranças" />
      </nav>

      {/* Botão Flutuante Premium de Transação Rápida */}
      <button
        onClick={() => { setEditItem(null); setDevedorPreSelecionado(''); setModalType('escolha'); setIsModalOpen(true); }}
        className="fixed bottom-20 right-4 z-40 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white px-4 py-3 rounded-2xl shadow-[0_12px_30px_-6px_rgba(16,185,129,0.55)] flex items-center gap-2 font-semibold text-xs border border-emerald-300/25"
      >
        <Plus size={16} /> Transação
      </button>

      {isModalOpen && (
        <LancamentoModal
          tipo={modalType}
          setTipo={setModalType}
          editItem={editItem}
          resgateAtivoTipo={resgateAtivoTipo}
          devedorPreSelecionado={devedorPreSelecionado}
          subtipoContaPre={subtipoContaPre}
          nomesClientes={nomesClientesExistentes}
          onClose={() => { setIsModalOpen(false); setEditItem(null); setDevedorPreSelecionado(''); }}
          onSave={handleGravarDados}
          onSaveLote={handleGravarLote}
          meusBancos={meusBancos}
          infoBancos={infoBancos}
          cdiMensal={cdiMensal}
          setCustomDialog={setCustomDialog}
          regrasLugares={regrasLugares}
          dividasFuturas={dividasFuturas}
          onAbrirComprovante={() => {
            setIsModalOpen(false);
            setIsComprovanteOpen(true);
          }}
          onSaveRegraRapida={async (novaRegra) => {
            const listaSemDuplicata = regrasLugares.filter(
              r => String(r.termo || '').toLowerCase() !== novaRegra.termo.toLowerCase()
            );
            await handleSalvarConfigAutomacao([novaRegra, ...listaSemDuplicata], dividasFuturas, `Lugar "${novaRegra.termo}" pré-salvo!`);
          }}
        />
      )}
    </main>
  );
}

// ==========================================
// 1. ABA INÍCIO (RESUMO & PATRIMÔNIO GLOBAL)
// ==========================================
function ResumoView({
  dadosCaixa, bancosContas = [], onAtualizarBancoConta, onAbrirGerenciarBancos,
  patrimonioGlobal, totalInvestido, totalRecebiveisRua,
  metaPatrimonio, onEditarMeta, projecaoFutura, historico6Meses = [], resumoAnoAcumulado,
  resumoOrcamento, onAbrirOrcamento,
  notificacoesUrgentes, onAbrirNotificacoes, onAtalho, salarios, hist, mes, ano, hideValues, onEdit, onDelete
}) {
  const [editSaldoId, setEditSaldoId] = useState(null);
  const [editSaldoVal, setEditSaldoVal] = useState('');

  const saldoTotalBancos = useMemo(() => {
    return (bancosContas || [])
      .filter(b => b.incluir_no_saldo_total !== false)
      .reduce((acc, b) => acc + Number(b.saldo_atual || 0), 0);
  }, [bancosContas]);

  const filtrados = salarios.filter(s => {
    const d = parseDataBR(s.dados[5]);
    return d && d.getMonth() === mes && d.getFullYear() === ano;
  });
  const proventosMes = hist.filter(o => {
    const d = parseDataBR(o.dados[5]);
    return safeString(o.dados[7]).toUpperCase() === 'PROVENTO' && d && d.getMonth() === mes && d.getFullYear() === ano;
  });

  const percMeta = metaPatrimonio > 0 ? Math.min(100, Math.round((patrimonioGlobal / metaPatrimonio) * 100)) : 0;
  const percRendaComprometida = dadosCaixa.renda > 0 ? Math.round((dadosCaixa.saida / dadosCaixa.renda) * 100) : 0;
  const maxHist6 = Math.max(1, ...historico6Meses.map(h => Math.max(h.entradas || 0, h.saidas || 0)));

  return (
    <div className="space-y-4">
      {/* Banner de Alertas de Vencimento (se houver) */}
      {notificacoesUrgentes.length > 0 && (
        <div
          onClick={onAbrirNotificacoes}
          className="bg-[#121318] border border-amber-500/30 rounded-2xl p-3.5 flex items-center justify-between cursor-pointer hover:bg-[#161820] transition-all"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-400 flex items-center justify-center shrink-0">
              <Bell size={18} />
            </div>
            <div>
              <p className="text-xs font-semibold text-zinc-100">
                {notificacoesUrgentes[0].titulo} ({notificacoesUrgentes[0].diffDias < 0 ? 'Em atraso' : (notificacoesUrgentes[0].diffDias === 0 ? 'Vence hoje' : `Em ${notificacoesUrgentes[0].diffDias}d`)})
              </p>
              <p className="text-[11px] text-zinc-400">
                R$ {formatMoney(notificacoesUrgentes[0].valor, hideValues)} • Toque para ver todos os alertas
              </p>
            </div>
          </div>
          <ChevronRight size={16} className="text-zinc-500" />
        </div>
      )}

      {/* Card Principal: Conta & Fluxo de Caixa do Mês */}
      <div className="card-hero-private rounded-2xl p-5">
        <div className="flex justify-between items-center mb-1">
          <span className="text-xs font-medium text-zinc-400">Saldo livre do mês</span>
          <span className="text-[11px] font-medium text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-md">Conta Principal</span>
        </div>
        <p className={`text-3xl font-bold tracking-tight tabular-nums ${dadosCaixa.livre >= 0 ? 'text-zinc-100' : 'text-rose-400'}`}>
          R$ {formatMoney(dadosCaixa.livre, hideValues)}
        </p>

        <div className="grid grid-cols-2 gap-3 mt-5 pt-4 border-t border-[#1f2128]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
              <ArrowUpRight size={16} />
            </div>
            <div>
              <p className="text-[11px] text-zinc-400">Entradas no mês</p>
              <p className="text-sm font-semibold text-zinc-100 tabular-nums">R$ {formatMoney(dadosCaixa.renda, hideValues)}</p>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-rose-500/10 text-rose-400 flex items-center justify-center">
              <ArrowDownRight size={16} />
            </div>
            <div>
              <p className="text-[11px] text-zinc-400">Saídas & Contas</p>
              <p className="text-sm font-semibold text-zinc-100 tabular-nums">R$ {formatMoney(dadosCaixa.saida, hideValues)}</p>
            </div>
          </div>
        </div>

        {/* Termômetro de Comprometimento da Renda */}
        {dadosCaixa.renda > 0 && (
          <div className="mt-4 pt-3 border-t border-[#1f2128]">
            <div className="flex justify-between text-[11px] mb-1.5">
              <span className="text-zinc-400">Comprometimento da renda</span>
              <span className={`font-semibold ${percRendaComprometida > 85 ? 'text-rose-400' : (percRendaComprometida > 65 ? 'text-amber-400' : 'text-emerald-400')}`}>
                {percRendaComprometida}% utilizado
              </span>
            </div>
            <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
              <div
                style={{ width: `${Math.min(100, percRendaComprometida)}%` }}
                className={`h-full transition-all ${percRendaComprometida > 85 ? 'bg-rose-500' : (percRendaComprometida > 65 ? 'bg-amber-500' : 'bg-emerald-500')}`}
              />
            </div>
            <div className="flex justify-between text-[10px] text-zinc-500 mt-1.5">
              <span>Contas Fixas/Imóvel: R$ {formatMoney(dadosCaixa.saidaContas, hideValues)}</span>
              <span>Cartões: R$ {formatMoney(dadosCaixa.saidaCartoes, hideValues)}</span>
            </div>
          </div>
        )}
      </div>

      {/* Carrossel Horizontal de Ações Rápidas (Estilo Banco Digital) */}
      <div className="flex gap-2.5 overflow-x-auto no-scrollbar py-1">
        <QuickBankAction icon={<Camera size={18} className="text-emerald-400"/>} label="Comprovante" onClick={() => onAtalho('comprovante')} />
        <QuickBankAction icon={<Building2 size={18}/>} label="Conta Fixa" onClick={() => onAtalho('conta_fixa')} />
        <QuickBankAction icon={<Landmark size={18}/>} label="Juros Obra" onClick={() => onAtalho('juros_obra')} />
        <QuickBankAction icon={<CreditCard size={18}/>} label="Cartão" onClick={() => onAtalho('cartao')} />
        <QuickBankAction icon={<Banknote size={18}/>} label="Receita" onClick={() => onAtalho('salario')} />
        <QuickBankAction icon={<TrendingUp size={18}/>} label="Investir" onClick={() => onAtalho('ativo')} />
        <QuickBankAction icon={<Users size={18}/>} label="Emprestar" onClick={() => onAtalho('devedor')} />
        <QuickBankAction icon={<Bookmark size={18}/>} label="Dívida 0%" onClick={() => onAtalho('divida_aparte')} />
      </div>

      {/* Card Saldos Reais em Conta Bancária (Conciliação) */}
      {bancosContas.length > 0 && (
        <div className="bg-[#121318] border border-[#1f2128] rounded-2xl p-4 space-y-3">
          <div className="flex justify-between items-center">
            <div>
              <span className="text-[11px] font-medium text-zinc-400 flex items-center gap-1.5">
                <Wallet size={13} className="text-emerald-400" /> Saldos Reais em Conta
              </span>
              <p className="text-lg font-bold text-zinc-100 tabular-nums mt-0.5">
                R$ {formatMoney(saldoTotalBancos, hideValues)}
              </p>
            </div>
            <button
              onClick={onAbrirGerenciarBancos}
              className="text-[11px] font-medium text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1.5 rounded-lg"
            >
              Conciliar Contas
            </button>
          </div>
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
            {bancosContas.map(b => {
              const editando = editSaldoId === b.id;
              return (
                <div
                  key={b.id}
                  className="min-w-[138px] bg-[#16181f] border border-[#222530] rounded-xl p-2.5 flex flex-col justify-between gap-1.5 shrink-0"
                >
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: b.cor || '#10b981' }} />
                      <span className="text-[11px] font-semibold text-zinc-200 truncate">{b.nome}</span>
                    </div>
                    {!editando && onAtualizarBancoConta && (
                      <button
                        onClick={() => { setEditSaldoId(b.id); setEditSaldoVal(String(b.saldo_atual || 0)); }}
                        className="text-zinc-500 hover:text-emerald-400 p-0.5"
                        title="Ajustar saldo real"
                      >
                        <Edit size={11} />
                      </button>
                    )}
                  </div>
                  {editando ? (
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        step="any"
                        value={editSaldoVal}
                        onChange={e => setEditSaldoVal(e.target.value)}
                        className="w-full bg-[#121318] border border-emerald-500/40 rounded px-1.5 py-1 text-[11px] font-bold text-white outline-none"
                        autoFocus
                      />
                      <button
                        onClick={async () => {
                          await onAtualizarBancoConta({ ...b, saldo_atual: parseCurrency(editSaldoVal) });
                          setEditSaldoId(null);
                        }}
                        className="p-1 rounded bg-emerald-600 text-white"
                      >
                        <CheckCircle size={12} />
                      </button>
                      <button onClick={() => setEditSaldoId(null)} className="p-1 rounded bg-zinc-800 text-zinc-400">
                        <X size={12} />
                      </button>
                    </div>
                  ) : (
                    <p className={`text-xs font-bold tabular-nums ${Number(b.saldo_atual || 0) < 0 ? 'text-rose-400' : 'text-zinc-100'}`}>
                      R$ {formatMoney(b.saldo_atual || 0, hideValues)}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Card Resumo: Divisão da Renda (Orçamento) */}
      {resumoOrcamento && Array.isArray(resumoOrcamento.potes) && resumoOrcamento.potes.length > 0 && (
        <div
          onClick={onAbrirOrcamento}
          className="card-private rounded-2xl p-4 space-y-3 cursor-pointer hover:border-emerald-500/35 transition-all"
        >
          <div className="flex justify-between items-center">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center">
                <PieChart size={15} />
              </div>
              <div>
                <span className="text-xs font-semibold text-zinc-100 block">Divisão da Renda (Orçamento)</span>
                <span className="text-[10px] text-zinc-400">
                  Base R$ {formatMoney(resumoOrcamento.rendaBase, hideValues)} •{' '}
                  {resumoOrcamento.potesAlerta > 0 ? (
                    <span className="text-amber-400 font-semibold">{resumoOrcamento.potesAlerta} pote(s) em alerta</span>
                  ) : (
                    <span className="text-emerald-400 font-semibold">Todos dentro da meta</span>
                  )}
                </span>
              </div>
            </div>
            <span className="text-[11px] font-semibold text-emerald-400 flex items-center gap-0.5 shrink-0">
              Gerenciar <ChevronRight size={14} />
            </span>
          </div>

          <div className="space-y-2.5 pt-1">
            {[...resumoOrcamento.potes]
              .sort((a, b) => {
                const rank = (p) => (p.status === 'estourado' ? 3 : p.status === 'atencao' ? 2 : p.tipo === 'investimento' ? 1 : 0);
                return rank(b) - rank(a) || b.realizado - a.realizado;
              })
              .slice(0, 3)
              .map((p) => {
                const corBar =
                  p.tipo === 'investimento'
                    ? 'bg-emerald-500'
                    : p.status === 'estourado'
                      ? 'bg-rose-500'
                      : p.status === 'atencao'
                        ? 'bg-amber-500'
                        : 'bg-emerald-500';
                return (
                  <div key={p.id} className="space-y-1">
                    <div className="flex justify-between items-center text-[11px]">
                      <span className="font-medium text-zinc-200 flex items-center gap-1.5 truncate">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: p.cor || '#10b981' }} />
                        {p.nome} <span className="text-zinc-500">({p.percentual}%)</span>
                      </span>
                      <span className={`font-semibold tabular-nums shrink-0 ${p.status === 'estourado' ? 'text-rose-400' : 'text-zinc-300'}`}>
                        R$ {formatMoney(p.realizado, hideValues)} / {formatMoney(p.metaValor, hideValues)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                      <div style={{ width: `${Math.min(100, p.usoPct)}%` }} className={`h-full rounded-full ${corBar}`} />
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Card Patrimônio Global Consolidado + Meta Financeira */}
      <div className="card-private rounded-2xl p-5">
        <div className="flex justify-between items-start mb-1">
          <div>
            <span className="text-xs font-medium text-zinc-400">Patrimônio Global Consolidado</span>
            <p className="text-2xl font-bold text-zinc-100 tabular-nums mt-0.5">R$ {formatMoney(patrimonioGlobal, hideValues)}</p>
          </div>
          <button
            onClick={onEditarMeta}
            className="text-[11px] font-medium text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1 rounded-lg flex items-center gap-1"
          >
            <Target size={13} /> Meta: {percMeta}%
          </button>
        </div>

        <div className="mt-3">
          <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
            <div style={{ width: `${percMeta}%` }} className="h-full bg-emerald-500 transition-all" />
          </div>
          <div className="flex justify-between text-[11px] text-zinc-500 mt-1">
            <span>Objetivo: R$ {formatMoney(metaPatrimonio, hideValues)}</span>
            <span>Renda passiva mês: +R$ {formatMoney(dadosCaixa.lucroCobranca + dadosCaixa.proventosMes, hideValues)}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 mt-4 pt-3 border-t border-[#1f2128] text-xs">
          <div className="bg-[#16181f] p-3 rounded-xl">
            <span className="text-[11px] text-zinc-400 block">Em Investimentos</span>
            <span className="font-semibold text-zinc-100 tabular-nums">R$ {formatMoney(totalInvestido, hideValues)}</span>
          </div>
          <div className="bg-[#16181f] p-3 rounded-xl">
            <span className="text-[11px] text-zinc-400 block">Recebíveis Ativos</span>
            <span className="font-semibold text-zinc-100 tabular-nums">R$ {formatMoney(totalRecebiveisRua, hideValues)}</span>
          </div>
        </div>
      </div>

      {/* Projeção dos Próximos 4 Meses */}
      <div className="bg-[#121318] border border-[#1f2128] rounded-2xl p-5">
        <div className="flex justify-between items-center mb-3">
          <span className="text-xs font-semibold text-zinc-200">Projeção dos próximos meses</span>
          <span className="text-[11px] text-zinc-500">Contas/Parcelas vs. Recebíveis</span>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {projecaoFutura.map((p, idx) => (
            <div key={idx} className="bg-[#16181f] border border-[#1f2128] rounded-xl p-2.5 text-center">
              <span className="text-[11px] font-semibold text-zinc-300 block mb-1.5">{p.label}</span>
              <p className="text-[10px] text-rose-400 tabular-nums font-medium" title="Contas e Parcelas a Pagar">
                -R$ {formatMoney(p.compromissos, hideValues)}
              </p>
              <p className="text-[10px] text-emerald-400 tabular-nums font-medium mt-0.5" title="Cobranças a Receber">
                +R$ {formatMoney(p.recebiveis, hideValues)}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Gráfico Comparativo dos Últimos 6 Meses + Acumulado do Ano (Sugestão 4) */}
      <div className="bg-[#121318] border border-[#1f2128] rounded-2xl p-5 space-y-4">
        <div className="flex justify-between items-center">
          <div>
            <span className="text-xs font-semibold text-zinc-200 block">Evolução dos Últimos 6 Meses</span>
            <span className="text-[11px] text-zinc-500">Comparativo de Entradas vs. Saídas e Acumulado de {ano}</span>
          </div>
          <div className="flex items-center gap-2.5 text-[10px] font-medium">
            <span className="flex items-center gap-1 text-emerald-400"><span className="w-2 h-2 rounded-full bg-emerald-500" /> Entradas</span>
            <span className="flex items-center gap-1 text-rose-400"><span className="w-2 h-2 rounded-full bg-rose-500" /> Saídas</span>
          </div>
        </div>

        {/* Gráfico de Barras Vertical 6 Meses */}
        <div className="grid grid-cols-6 gap-2 pt-2 items-end h-28 bg-[#16181f] border border-[#1f2128] rounded-xl px-3 py-3">
          {historico6Meses.map((h, idx) => {
            const altEnt = Math.max(6, Math.round(((h.entradas || 0) / maxHist6) * 72));
            const altSai = Math.max(6, Math.round(((h.saidas || 0) / maxHist6) * 72));
            return (
              <div key={idx} className="flex flex-col items-center gap-1.5">
                <div className="flex items-end gap-1 h-[74px]">
                  <div
                    style={{ height: `${altEnt}px` }}
                    className="w-2.5 rounded-t bg-emerald-500/85 transition-all"
                    title={`Entradas ${h.label}: R$ ${formatMoney(h.entradas, hideValues)}`}
                  />
                  <div
                    style={{ height: `${altSai}px` }}
                    className="w-2.5 rounded-t bg-rose-500/85 transition-all"
                    title={`Saídas ${h.label}: R$ ${formatMoney(h.saidas, hideValues)}`}
                  />
                </div>
                <span className="text-[10px] font-medium text-zinc-400">{h.label}</span>
              </div>
            );
          })}
        </div>

        {/* Resumo do Ano Acumulado */}
        {resumoAnoAcumulado && (
          <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
            <div className="bg-[#16181f] p-2.5 rounded-xl border border-[#1f2128]">
              <span className="text-[10px] text-zinc-400 block">Salários em {ano}</span>
              <span className="font-semibold text-zinc-100 tabular-nums">
                R$ {formatMoney(resumoAnoAcumulado.salariosAno, hideValues)}
              </span>
            </div>
            <div className="bg-[#16181f] p-2.5 rounded-xl border border-[#1f2128]">
              <span className="text-[10px] text-zinc-400 block">Juros & Div. {ano}</span>
              <span className="font-semibold text-emerald-400 tabular-nums">
                +R$ {formatMoney(resumoAnoAcumulado.rendaPassivaAno, hideValues)}
              </span>
            </div>
            <div className="bg-[#16181f] p-2.5 rounded-xl border border-[#1f2128]">
              <span className="text-[10px] text-zinc-400 block">Gastos em {ano}</span>
              <span className="font-semibold text-rose-400 tabular-nums">
                R$ {formatMoney(resumoAnoAcumulado.gastosAno, hideValues)}
              </span>
            </div>
          </div>
        )}
      </div>
      
      {/* Extrato de Entradas & Salários do Mês */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-semibold text-zinc-400 px-1">Receitas e Salários do Mês</h3>
        {filtrados.length === 0 ? (
          <div className="bg-[#121318] border border-[#1f2128] rounded-2xl p-4 text-xs text-zinc-500 text-center">
            Nenhuma receita registrada neste mês.
          </div>
        ) : filtrados.map((item, idx) => {
          const desc = safeString(item.dados[12]) || 'Crédito de Salário / Receita';
          return (
            <div key={idx} className="p-4 bg-[#121318] border border-[#1f2128] rounded-2xl flex justify-between items-center">
              <div className="flex gap-3 items-center">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center"><Banknote size={17}/></div>
                <div>
                  <p className="text-xs font-semibold text-zinc-100">{desc}</p>
                  <p className="text-[11px] text-zinc-500">{formatDateToBR(parseDataBR(item.dados[5]))}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <p className="text-xs font-semibold text-emerald-400 tabular-nums">+R$ {formatMoney(parseCurrency(item.dados[11]), hideValues)}</p>
                <div className="flex gap-1">
                  <button onClick={() => onEdit(item)} className="p-2 bg-[#181a20] rounded-lg text-zinc-400 hover:text-white"><Edit size={15}/></button>
                  <button onClick={() => onDelete(item.linha)} className="p-2 bg-[#181a20] rounded-lg text-zinc-400 hover:text-rose-400"><Trash2 size={15}/></button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Proventos e Dividendos do Mês */}
      {proventosMes.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold text-zinc-400 px-1">Dividendos e Rendimentos Creditados</h3>
          {proventosMes.map((item, idx) => (
            <div key={idx} className="p-4 bg-[#121318] border border-[#1f2128] rounded-2xl flex justify-between items-center">
              <div className="flex gap-3 items-center">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center"><Coins size={17}/></div>
                <div>
                  <p className="text-xs font-semibold text-zinc-100">Provento {item.dados[6]}</p>
                  <p className="text-[11px] text-zinc-500">{formatDateToBR(parseDataBR(item.dados[5]))}</p>
                </div>
              </div>
              <p className="text-xs font-semibold text-emerald-400 tabular-nums">+R$ {formatMoney(parseCurrency(item.dados[9]), hideValues)}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ==========================================
// 2. NOVA ABA: CONTAS FIXAS & IMÓVEL (JUROS DE OBRA, PARCELA APTO, BOLETOS)
// ==========================================
function ContasFixasView({
  todosLancamentos,
  contasDoMes,
  amortizacoesHistorico = [],
  mesNome,
  hideValues,
  onNovaConta,
  onAbrirComprovante,
  onReplicarMesAnterior,
  onEdit,
  onDelete,
  onStatusChange,
  dividasFuturas = [],
  regrasLugares = [],
  onAbrirAmortizacao,
  onExcluirAmortizacao,
  onNovaDividaFutura,
  onEditarDividaFutura,
  onExcluirDividaFutura,
  onPredefinirLugar,
  onAbrirRegrasLugares
}) {
  const [filtroTipo, setFiltroTipo] = useState('todos'); // 'todos', 'imovel', 'fixas', 'pix'
  const [busca, setBusca] = useState('');
  const [histAmortAberto, setHistAmortAberto] = useState({});

  // Acumulado Histórico do Imóvel / Apartamento (Parcelas vs. Juros de Obra)
  const resumoImovelHistorico = useMemo(() => {
    let totalPagoParcelas = 0;
    let qtdParcelasPagasApp = 0;
    let totalPagoJurosObra = 0;
    let mesAtualImovel = 0;

    todosLancamentos.forEach(item => {
      if (!isItemImovel(item)) return;
      const val = parseCurrency(item.dados[7]);
      const pago = safeString(item.dados[11]).toUpperCase() === 'PAGO';
      if (pago) {
        if (isJurosDeObra(item)) {
          totalPagoJurosObra += val;
        } else {
          totalPagoParcelas += val;
          qtdParcelasPagasApp += 1;
        }
      }
    });

    contasDoMes.forEach(item => {
      if (isItemImovel(item)) mesAtualImovel += parseCurrency(item.dados[7]);
    });

    return {
      totalPagoParcelas,
      qtdParcelasPagasApp,
      totalPagoJurosObra,
      totalGeralImovel: totalPagoParcelas + totalPagoJurosObra,
      mesAtualImovel
    };
  }, [todosLancamentos, contasDoMes]);

  // Cálculo de evolução de cada Contrato / Dívida Futura cadastrada (com suporte a Adiantamento & Amortização)
  const contratosCalculados = useMemo(() => {
    return (dividasFuturas || []).map(div => {
      const valorTotal = parseCurrency(div.valorTotal ?? div.valorTotalContrato);
      const pagoAntes = parseCurrency(div.valorJaPagoAntes);
      const totalAmortizadoExtra = parseCurrency(div.totalAmortizadoExtra);
      const totalJurosEconomizados = parseCurrency(div.totalJurosEconomizados);
      const parcelasEliminadasContrato = parseInt(div.parcelasEliminadas, 10) || 0;
      const termoRazao = safeString(div.razaoSocial).toLowerCase();
      const termoNome = safeString(div.nome).toLowerCase();
      const regrasVinculadas = (regrasLugares || []).filter(r => r.dividaId && r.dividaId === div.id);

      let pagoNoApp = 0;
      let parcelasPagasNoApp = 0;
      let parcelasAdiantadasNoApp = 0;
      const parcelasPendentes = [];

      todosLancamentos.forEach(item => {
        const desc = safeString(item.dados[8]).toLowerCase();
        const tipo = safeString(item.dados[6]).toUpperCase();
        const status = safeString(item.dados[11]).toUpperCase();
        const val = parseCurrency(item.dados[7]);
        const isPago = status === 'PAGO';
        const isAdiantado = status === 'ADIANTADO';
        const isAmortRow = tipo === 'AMORTIZAÇÃO' || tipo === 'AMORTIZACAO' || item.origem === 'amortizacao';

        // Juros de obra do banco NUNCA abatem o saldo devedor da construtora/contrato!
        if (isJurosDeObra(item)) return;

        const bateDividaId = Boolean(item.divida_id && item.divida_id === div.id);
        const bateRegraVinculada = regrasVinculadas.some(r => {
          const t = safeString(r.termo).toLowerCase();
          const n = safeString(r.nomeExibicao).toLowerCase();
          return (t && desc.includes(t)) || (n && desc.includes(n));
        });

        let pertenceAoContrato = bateDividaId || bateRegraVinculada;
        if (!pertenceAoContrato) {
          if (div.ehImovel) {
            pertenceAoContrato =
              tipo === 'PARCELA IMÓVEL' ||
              tipo === 'PARCELA IMOVEL' ||
              (isItemImovel(item) && !isJurosDeObra(item)) ||
              (termoRazao && desc.includes(termoRazao));
          } else {
            pertenceAoContrato =
              (termoRazao && desc.includes(termoRazao)) ||
              (termoNome && desc.includes(termoNome));
          }
        }

        if (pertenceAoContrato) {
          if (isAmortRow) {
            // Valor nominal abatido já é contabilizado em totalAmortizadoExtra (sem dupla contagem)
            return;
          }
          if (isAdiantado) {
            parcelasAdiantadasNoApp += 1;
          } else if (isPago) {
            pagoNoApp += val;
            parcelasPagasNoApp += 1;
          } else {
            parcelasPendentes.push({
              id: item.linha,
              descricao: safeString(item.dados[8]),
              valor: val,
              dataVencimento: item.dados[5],
              timestamp: parseDataBR(item.dados[5])?.getTime() || 0,
              parcelaNumero: item.parcela_numero || 0
            });
          }
        }
      });

      parcelasPendentes.sort((a, b) => (a.timestamp - b.timestamp) || (a.parcelaNumero - b.parcelaNumero));

      const totalQuitado = pagoAntes + pagoNoApp + totalAmortizadoExtra;
      const saldoDevedor = Math.max(0, valorTotal - totalQuitado);
      const percQuitado = valorTotal > 0 ? Math.min(100, (totalQuitado / valorTotal) * 100) : 0;
      const totalParcelas = parseInt(div.qtdParcelasTotal ?? div.totalParcelas, 10) || 0;
      const eliminadasTotal = Math.max(parcelasEliminadasContrato, parcelasAdiantadasNoApp);
      const parcelasRestantes = parcelasPendentes.length > 0
        ? parcelasPendentes.length
        : (totalParcelas > 0 ? Math.max(0, totalParcelas - parcelasPagasNoApp - eliminadasTotal) : 0);
      const previsaoStr = div.previsaoTermino || (div.dataPrevistaFim ? formatDateToBR(parseDataBR(div.dataPrevistaFim)) : '');
      const histAmort = (amortizacoesHistorico || []).filter(h => h.divida_id === div.id);

      return {
        ...div,
        valorTotal,
        pagoAntes,
        pagoNoApp,
        totalAmortizadoExtra,
        totalJurosEconomizados,
        parcelasEliminadas: eliminadasTotal,
        totalQuitado,
        saldoDevedor,
        percQuitado,
        parcelasPagasNoApp,
        parcelasRestantes,
        parcelasPendentes,
        histAmort,
        previsaoStr
      };
    });
  }, [dividasFuturas, todosLancamentos, regrasLugares, amortizacoesHistorico]);

  let totalMes = 0;
  let totalPagoMes = 0;
  let totalPendenteMes = 0;

  contasDoMes.forEach(i => {
    const v = parseCurrency(i.dados[7]);
    const st = safeString(i.dados[11]).toUpperCase();
    const isPago = st === 'PAGO' || st === 'ADIANTADO';
    totalMes += v;
    if (isPago) totalPagoMes += v;
    else totalPendenteMes += v;
  });

  const filtradas = contasDoMes
    .filter(i => {
      if (filtroTipo === 'imovel' && !isItemImovel(i)) return false;
      if (filtroTipo === 'fixas' && (isItemImovel(i) || safeString(i.dados[6]).toUpperCase().includes('PIX'))) return false;
      if (filtroTipo === 'pix' && !safeString(i.dados[6]).toUpperCase().includes('PIX')) return false;
      if (busca.trim()) {
        const termo = busca.toLowerCase();
        return safeString(i.dados[8]).toLowerCase().includes(termo) ||
          safeString(i.dados[9]).toLowerCase().includes(termo) ||
          safeString(i.dados[6]).toLowerCase().includes(termo);
      }
      return true;
    })
    .sort((a, b) => {
      const stA = safeString(a.dados[11]).toUpperCase();
      const stB = safeString(b.dados[11]).toUpperCase();
      const aPago = stA === 'PAGO' || stA === 'ADIANTADO';
      const bPago = stB === 'PAGO' || stB === 'ADIANTADO';
      if (aPago && !bPago) return 1;
      if (!aPago && bPago) return -1;
      return (parseDataBR(a.dados[5])?.getTime() || 0) - (parseDataBR(b.dados[5])?.getTime() || 0);
    });

  return (
    <div className="space-y-4">
      {/* Card Resumo Contas Fixas do Mês */}
      <div className="bg-[#121318] border border-[#1f2128] rounded-2xl p-5">
        <div className="flex justify-between items-start gap-2">
          <div>
            <span className="text-xs font-medium text-zinc-400">Compromissos & Contas Fixas ({mesNome})</span>
            <p className="text-3xl font-bold text-zinc-100 tabular-nums mt-0.5">R$ {formatMoney(totalMes, hideValues)}</p>
          </div>
          <div className="flex gap-1.5 flex-wrap justify-end">
            {onAbrirComprovante && (
              <button
                onClick={onAbrirComprovante}
                className="bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-2 rounded-xl text-[11px] font-semibold flex items-center gap-1 active:scale-95 transition-all"
                title="Ler comprovante Pix, Boleto ou PDF"
              >
                <Camera size={13} /> Comprovante
              </button>
            )}
            <button
              onClick={onAbrirRegrasLugares}
              className="bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/30 text-emerald-400 px-2.5 py-2 rounded-xl text-[11px] font-semibold flex items-center gap-1 active:scale-95 transition-all"
              title="Gerenciar lugares e razões sociais pré-definidas"
            >
              <Bookmark size={13} /> Lugares
            </button>
            <button
              onClick={onReplicarMesAnterior}
              className="bg-[#181a20] hover:bg-zinc-800 border border-[#272a34] text-zinc-200 px-2.5 py-2 rounded-xl text-[11px] font-medium flex items-center gap-1 active:scale-95 transition-all"
              title="Copiar contas fixas do mês anterior para este mês"
            >
              <Copy size={13} className="text-emerald-400" /> Mês Ant.
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-[#1f2128]">
          <div>
            <span className="text-[11px] text-zinc-400 block">Liquidado no mês</span>
            <span className="text-sm font-semibold text-emerald-400 tabular-nums">R$ {formatMoney(totalPagoMes, hideValues)}</span>
          </div>
          <div className="text-right">
            <span className="text-[11px] text-zinc-400 block">Aberto a pagar</span>
            <span className="text-sm font-semibold text-amber-400 tabular-nums">R$ {formatMoney(totalPendenteMes, hideValues)}</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-[#1f2128]">
          <button
            onClick={() => onNovaConta('Juros de Obra')}
            className="bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/30 text-emerald-400 py-2.5 px-2 rounded-xl text-[11px] font-semibold active:scale-95 transition-all"
          >
            + Juros de Obra
          </button>
          <button
            onClick={() => onNovaConta('Parcela Imóvel')}
            className="bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/30 text-emerald-400 py-2.5 px-2 rounded-xl text-[11px] font-semibold active:scale-95 transition-all"
          >
            + Parcela Apto
          </button>
          <button
            onClick={() => onNovaConta('Conta Fixa')}
            className="bg-[#181a20] hover:bg-zinc-800 border border-[#272a34] text-zinc-200 py-2.5 px-2 rounded-xl text-[11px] font-semibold active:scale-95 transition-all"
          >
            + Conta / Pix
          </button>
        </div>
      </div>

      {/* Painel Especial: Evolução do Contrato do Apartamento & Dívidas Futuras */}
      <div className="bg-[#121318] border border-[#1f2128] rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <Building2 size={18} />
            </div>
            <div>
              <h4 className="text-xs font-semibold text-zinc-100">Evolução do Apartamento & Dívidas Futuras</h4>
              <p className="text-[11px] text-zinc-500">Saldo devedor real (sem misturar juros de obra) e contratos futuros</p>
            </div>
          </div>
          <button
            onClick={() => onNovaDividaFutura(false)}
            className="bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-2 rounded-xl text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap active:scale-95 transition-all"
          >
            <Plus size={13} /> Nova Dívida
          </button>
        </div>

        {/* Resumo Histórico de Desembolso com o Imóvel (Parcelas que abatem saldo vs. Juros de Obra do Banco) */}
        <div className="grid grid-cols-3 gap-2 text-xs">
          <div className="bg-[#16181f] p-3 rounded-xl border border-[#1f2128]">
            <span className="text-[10px] text-zinc-400 block">Parcelas Apto (Abatem)</span>
            <span className="font-semibold text-emerald-400 tabular-nums">R$ {formatMoney(resumoImovelHistorico.totalPagoParcelas, hideValues)}</span>
          </div>
          <div className="bg-[#16181f] p-3 rounded-xl border border-[#1f2128]">
            <span className="text-[10px] text-zinc-400 block">Juros Obra (Banco)</span>
            <span className="font-semibold text-amber-400 tabular-nums">R$ {formatMoney(resumoImovelHistorico.totalPagoJurosObra, hideValues)}</span>
          </div>
          <div className="bg-[#16181f] p-3 rounded-xl border border-[#1f2128]">
            <span className="text-[10px] text-zinc-400 block">Imóvel Neste Mês</span>
            <span className="font-semibold text-zinc-100 tabular-nums">R$ {formatMoney(resumoImovelHistorico.mesAtualImovel, hideValues)}</span>
          </div>
        </div>

        {/* Lista de Contratos Cadastrados (Apartamento / Construtora e Outras Dívidas Futuras) */}
        {contratosCalculados.length === 0 ? (
          <div className="bg-[#16181f] border border-dashed border-[#272a34] rounded-xl p-4 text-center space-y-2.5">
            <p className="text-xs font-medium text-zinc-300">
              Configure o valor total do Contrato do Apartamento (Construtora) ou outras dívidas futuras
            </p>
            <p className="text-[11px] text-zinc-500">
              Ao vincular a razão social que aparece na notificação do Pix ou Boleto da construtora/credor, cada pagamento abate o saldo devedor automaticamente!
            </p>
            <div className="flex justify-center gap-2 pt-1">
              <button
                onClick={() => onNovaDividaFutura(true)}
                className="bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-400 px-3.5 py-2 rounded-xl text-xs font-semibold"
              >
                + Configurar Contrato do Apartamento
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {contratosCalculados.map(c => (
              <div key={c.id} className="bg-[#16181f] border border-[#222530] rounded-xl p-4 space-y-3">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-zinc-100">{c.nome}</span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-md font-semibold ${c.ehImovel ? 'bg-emerald-500/15 text-emerald-400' : 'bg-blue-500/15 text-blue-400'}`}>
                        {c.ehImovel ? 'Contrato Imóvel / Construtora' : 'Financiamento / Dívida'}
                      </span>
                      {(c.sistemaAmortizacao || c.taxaJurosMensal > 0) && (
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-zinc-800 text-zinc-300 font-medium">
                          {c.sistemaAmortizacao || 'PRICE'}{c.taxaJurosMensal > 0 ? ` • ${Number(c.taxaJurosMensal).toFixed(2)}% a.m.` : ''}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      Contrato Total: <strong className="text-zinc-200">R$ {formatMoney(c.valorTotal, hideValues)}</strong>
                      {c.previsaoStr ? ` • Chaves/Fim: ${c.previsaoStr}` : ''}
                    </p>
                    {c.razaoSocial && (
                      <p className="text-[10px] text-emerald-400/90 mt-0.5">
                        ⚡ Auto-baixa vinculada à Razão Social: &quot;{c.razaoSocial}&quot;
                      </p>
                    )}
                  </div>
                  <div className="flex gap-1">
                    <button
                      onClick={() => onEditarDividaFutura(c)}
                      className="p-1.5 bg-[#121318] rounded-lg text-zinc-400 hover:text-white"
                      title="Editar contrato"
                    >
                      <Edit size={13} />
                    </button>
                    <button
                      onClick={() => onExcluirDividaFutura(c.id)}
                      className="p-1.5 bg-[#121318] rounded-lg text-zinc-400 hover:text-rose-400"
                      title="Remover contrato"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {/* Barra de Progresso do Contrato */}
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-zinc-400">
                      Progresso quitado ({c.percQuitado.toFixed(1)}%)
                    </span>
                    <span className="text-zinc-300 font-medium">
                      {c.parcelasRestantes > 0 ? `Faltam ${c.parcelasRestantes} parcelas` : `${c.parcelasPagasNoApp} parcelas quitadas no app`}
                    </span>
                  </div>
                  <div className="h-2.5 w-full bg-[#0d0e13] rounded-full overflow-hidden border border-[#252834]">
                    <div
                      style={{ width: `${c.percQuitado}%` }}
                      className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all duration-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                  <div className="bg-[#121318] p-2.5 rounded-lg border border-[#1f2128]">
                    <span className="text-[10px] text-zinc-400 block">Já Quitado (Sinal + Parcelas)</span>
                    <span className="font-semibold text-emerald-400 tabular-nums">
                      R$ {formatMoney(c.totalQuitado, hideValues)}
                    </span>
                  </div>
                  <div className="bg-[#121318] p-2.5 rounded-lg border border-[#1f2128] text-right">
                    <span className="text-[10px] text-zinc-400 block">
                      {c.ehImovel ? 'Falta Pagar p/ Construtora' : 'Saldo Devedor Restante'}
                    </span>
                    <span className="font-semibold text-amber-400 tabular-nums">
                      R$ {formatMoney(c.saldoDevedor, hideValues)}
                    </span>
                  </div>
                </div>

                {/* Banner de Juros Economizados com Adiantamentos */}
                {(c.totalJurosEconomizados > 0 || c.parcelasEliminadas > 0) && (
                  <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-emerald-300 font-semibold flex items-center gap-1.5">
                      <Sparkles size={13} className="text-emerald-400 shrink-0" />
                      Economia em juros: R$ {formatMoney(c.totalJurosEconomizados, hideValues)}
                    </span>
                    {c.parcelasEliminadas > 0 && (
                      <span className="text-[10px] font-bold bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-md">
                        -{c.parcelasEliminadas} parcela(s)
                      </span>
                    )}
                  </div>
                )}

                {/* Botão Principal: Adiantar Parcelas / Amortizar com Desconto de Juros */}
                <div className="flex gap-2 pt-0.5">
                  <button
                    onClick={() => onAbrirAmortizacao && onAbrirAmortizacao(c, c.parcelasPendentes || [])}
                    className="flex-1 bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/35 text-emerald-400 py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 active:scale-95 transition-all"
                  >
                    <Zap size={14} /> Adiantar Parcelas / Amortizar Juros
                  </button>
                  {c.histAmort && c.histAmort.length > 0 && (
                    <button
                      onClick={() => setHistAmortAberto(prev => ({ ...prev, [c.id]: !prev[c.id] }))}
                      className="bg-[#121318] hover:bg-zinc-800 border border-[#252830] text-zinc-300 px-3 py-2.5 rounded-xl text-[11px] font-medium flex items-center gap-1"
                      title="Ver histórico de adiantamentos"
                    >
                      <History size={13} /> {c.histAmort.length}
                    </button>
                  )}
                </div>

                {/* Histórico Colapsável de Amortizações */}
                {histAmortAberto[c.id] && c.histAmort?.length > 0 && (
                  <div className="bg-[#121318] border border-[#1f2128] rounded-xl p-3 space-y-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400 block">
                      Histórico de Adiantamentos & Amortizações
                    </span>
                    {c.histAmort.map((h) => (
                      <div key={h.id} className="flex justify-between items-center gap-2 text-[11px] border-t border-[#1f2128] pt-2 first:border-t-0 first:pt-0">
                        <div className="min-w-0">
                          <p className="text-zinc-200 font-medium">{h.observacao || 'Amortização extraordinária'}</p>
                          <p className="text-[10px] text-zinc-500">
                            {formatDateToBR(parseDataBR(h.data_amortizacao))} • Pago: R$ {formatMoney(h.valor_pago, hideValues)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-bold text-emerald-400 tabular-nums">
                            +R$ {formatMoney(h.juros_economizados, hideValues)}
                          </span>
                          {onExcluirAmortizacao && (
                            <button
                              type="button"
                              onClick={() => onExcluirAmortizacao(h.id)}
                              className="p-1 rounded-md bg-[#181a20] text-zinc-500 hover:text-rose-400"
                              title="Remover registro de amortização"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Busca e Filtros de Contas */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            placeholder="Buscar conta, juros de obra, parcela ou boleto..."
            value={busca}
            onChange={e => setBusca(e.target.value)}
            className="w-full bg-[#121318] border border-[#1f2128] rounded-xl pl-9 pr-4 py-2.5 text-xs text-zinc-100 outline-none focus:border-emerald-500/40"
          />
        </div>

        <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'todos', label: 'Todos' },
            { id: 'imovel', label: 'Imóvel & Obra' },
            { id: 'fixas', label: 'Contas Mensais' },
            { id: 'pix', label: 'Pix & Débito' }
          ].map(f => (
            <button
              key={f.id}
              onClick={() => setFiltroTipo(f.id)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap transition-all ${filtroTipo === f.id ? 'bg-emerald-600 text-white' : 'bg-[#121318] border border-[#1f2128] text-zinc-400'}`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lista de Contas Fixas e Compromissos */}
      {filtradas.length === 0 ? (
        <div className="bg-[#121318] border border-[#1f2128] rounded-2xl p-8 text-center">
          <Building2 size={28} className="mx-auto text-zinc-600 mb-2" />
          <p className="text-xs font-semibold text-zinc-300">Nenhuma conta fixa registrada em {mesNome}</p>
          <p className="text-[11px] text-zinc-500 mt-1 mb-4">Lance parcelas do apartamento, juros de obra, condomínio, energia ou importe do mês anterior.</p>
          <button
            onClick={() => onNovaConta('Juros de Obra')}
            className="bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-xs font-semibold"
          >
            + Lançar Conta ou Juros de Obra
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtradas.map((i, idx) => {
            const stUpper = safeString(i.dados[11]).toUpperCase();
            const isAdiantado = stUpper === 'ADIANTADO';
            const isPago = stUpper === 'PAGO' || isAdiantado;
            const dVenc = parseDataBR(i.dados[5]);
            const tipo = safeString(i.dados[6]) || 'Conta Fixa';
            const valor = parseCurrency(i.dados[7]);
            const valorOriginal = Number(i.valor_original || 0);
            const jurosEcon = Number(i.juros_economizados || 0);
            const desc = safeString(i.dados[8]);
            const categoria = safeString(i.dados[9]);
            const imovel = isItemImovel(i);

            let statusLabel = isAdiantado
              ? (jurosEcon > 0 ? `⚡ Adiantada (-R$ ${formatMoney(jurosEcon, hideValues)} juros)` : '⚡ Adiantada')
              : (isPago ? "Liquidado" : "Em aberto");
            let statusStyle = isAdiantado
              ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
              : (isPago ? "bg-emerald-500/10 text-emerald-400" : "bg-zinc-800 text-zinc-400");

            if (!isPago && dVenc) {
              const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
              const v = new Date(dVenc); v.setHours(0, 0, 0, 0);
              const diff = Math.round((v.getTime() - hoje.getTime()) / (1000 * 3600 * 24));
              if (diff < 0) { statusLabel = `Atrasado (${Math.abs(diff)}d)`; statusStyle = "bg-rose-500/15 text-rose-400"; }
              else if (diff === 0) { statusLabel = "Vence Hoje"; statusStyle = "bg-amber-500/15 text-amber-400"; }
              else if (diff === 1) { statusLabel = "Vence Amanhã"; statusStyle = "bg-amber-500/15 text-amber-400"; }
              else { statusLabel = `Vence em ${diff}d`; statusStyle = "bg-zinc-800 text-zinc-300"; }
            }

            return (
              <div key={idx} className={`p-4 rounded-2xl border transition-all flex justify-between items-center ${isPago ? 'bg-[#121318]/60 border-[#1a1c22] opacity-70' : 'bg-[#121318] border-[#1f2128]'}`}>
                <div className="flex gap-3.5 items-center">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center border ${imovel ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-zinc-800/80 border-zinc-700/50 text-zinc-300'}`}>
                    {imovel ? <Building2 size={18}/> : <Receipt size={18}/>}
                  </div>
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="text-xs font-semibold text-zinc-100">{desc}</p>
                      {isAutoSync(i) && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-violet-500/15 border border-violet-500/30 text-violet-300 font-semibold">
                          Auto
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      {tipo} • Venc. {dVenc ? formatDateToBR(dVenc) : '--/--/----'} {categoria ? `• ${categoria}` : ''}
                    </p>
                    <span className={`text-[10px] px-2 py-0.5 rounded-md mt-1.5 inline-block font-medium ${statusStyle}`}>
                      {statusLabel}
                    </span>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-2">
                  <p className={`text-sm font-semibold tabular-nums ${isPago ? 'text-zinc-500 line-through' : 'text-zinc-100'}`}>
                    R$ {formatMoney(isAdiantado && valorOriginal > 0 ? valorOriginal : valor, hideValues)}
                  </p>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => onPredefinirLugar({
                        linha: i.linha,
                        dados: i.dados,
                        termo: desc,
                        nomeExibicao: desc,
                        categoria: categoria || 'Contas Fixas',
                        tipoLancamento: (tipo === 'Parcela Imóvel' || tipo === 'Juros de Obra' || tipo === 'Conta Fixa') ? tipo : 'Padrao'
                      })}
                      className="p-2 bg-[#181a20] rounded-lg text-emerald-400 hover:bg-emerald-500/15"
                      title="Pré-definir este lugar/razão social para próximos pagamentos"
                    >
                      <Bookmark size={15}/>
                    </button>
                    <button onClick={() => onEdit(i)} className="p-2 bg-[#181a20] rounded-lg text-zinc-400 hover:text-white"><Edit size={15}/></button>
                    <button onClick={() => onDelete(i.linha)} className="p-2 bg-[#181a20] rounded-lg text-zinc-400 hover:text-rose-400"><Trash2 size={15}/></button>
                    <button
                      onClick={() => onStatusChange(i, isPago ? 'Pendente' : 'Pago')}
                      className={`px-2.5 py-1.5 rounded-lg text-[10px] font-semibold flex items-center gap-1 transition-all ${isPago ? 'bg-zinc-800 text-zinc-400' : 'bg-emerald-600/20 border border-emerald-500/30 text-emerald-400'}`}
                    >
                      {isPago ? <><RotateCcw size={13}/> Reabrir</> : <><CheckCircle size={13}/> Pagar</>}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ==========================================
// 3. ABA INVESTIR (CARTEIRA DE PATRIMÔNIO)
// ==========================================
function CarteiraView({ ativosVar, hist, ativosFixos, liveCrypto, cdiMensal, caixaLivreMes = 0, hideValues, onAbrirDetalhe, onNovoInvestimento }) {
  const [editandoMetas, setEditandoMetas] = useState(false);
  const [metasAlocacao, setMetasAlocacao] = useState({ acoes: 30, fiis: 30, fixa: 30, cripto: 10 });

  useEffect(() => {
    try {
      const raw = localStorage.getItem('appfinance_metas_alocacao');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') setMetasAlocacao(prev => ({ ...prev, ...parsed }));
      }
    } catch (_) {}
  }, []);

  const salvarMetasAlocacao = (novas) => {
    setMetasAlocacao(novas);
    try { localStorage.setItem('appfinance_metas_alocacao', JSON.stringify(novas)); } catch (_) {}
  };

  const acoes = ativosVar.filter(a => safeString(a.dados[1]).toUpperCase().includes('AÇÃO') || safeString(a.dados[1]).toUpperCase().includes('ACAO'));
  const fiis = ativosVar.filter(a => safeString(a.dados[1]).toUpperCase().includes('FII'));
  const criptoArr = consolidarCriptos(hist, liveCrypto);

  const cValorMercado = (lista) => lista.reduce((acc, i) => acc + parseCurrency(i.dados[6]), 0);
  const cCustoTotal = (lista) => lista.reduce((acc, i) => acc + parseCurrency(i.dados[4]), 0);

  const valAcoes = cValorMercado(acoes);
  const custoAcoes = cCustoTotal(acoes);
  const rentAcoes = custoAcoes > 0 ? ((valAcoes - custoAcoes) / custoAcoes) * 100 : 0;

  const valFIIs = cValorMercado(fiis);
  const custoFIIs = cCustoTotal(fiis);
  const rentFIIs = custoFIIs > 0 ? ((valFIIs - custoFIIs) / custoFIIs) * 100 : 0;

  const valCripto = cValorMercado(criptoArr);
  const custoCripto = cCustoTotal(criptoArr);
  const rentCripto = custoCripto > 0 ? ((valCripto - custoCripto) / custoCripto) * 100 : 0;

  const provAcoes = acoes.reduce((acc, i) => acc + parseCurrency(i.dados[11]), 0); 
  const provFIIs = fiis.reduce((acc, i) => acc + parseCurrency(i.dados[11]), 0);
  const proventosVariavel = provAcoes + provFIIs;
  
  let rendimentoFixa = 0;
  let custoFixa = 0;
  const totalFixa = ativosFixos.reduce((acc, i) => {
    const vA = parseCurrency(i.dados[8]);
    custoFixa += vA;
    const rf = calcFixa(vA, parseCurrency(i.dados[9]), parseDataBR(i.dados[5]), i.dados[10] || 'CDB', cdiMensal);
    rendimentoFixa += (rf.liquido - vA);
    return acc + rf.liquido;
  }, 0);
  const rentFixa = custoFixa > 0 ? (rendimentoFixa / custoFixa) * 100 : 0;

  const patrimonioTotal = valAcoes + valFIIs + valCripto + totalFixa;
  const custoGlobalCarteira = custoAcoes + custoFIIs + custoCripto + custoFixa;
  const rentGlobalCarteira = custoGlobalCarteira > 0 ? ((patrimonioTotal - custoGlobalCarteira) / custoGlobalCarteira) * 100 : 0;
  const pct = (v) => patrimonioTotal > 0 ? Math.round((v / patrimonioTotal) * 100) : 0;

  // Assistente de Rebalanceamento ("Onde Investir Este Mês?")
  const classesAnalise = [
    { id: 'Ação', nome: 'Ações B3', atualVal: valAcoes, atualPct: pct(valAcoes), metaPct: Number(metasAlocacao.acoes) || 0, cor: 'text-blue-400' },
    { id: 'FII', nome: 'Fundos Imobiliários', atualVal: valFIIs, atualPct: pct(valFIIs), metaPct: Number(metasAlocacao.fiis) || 0, cor: 'text-violet-400' },
    { id: 'Renda Fixa', nome: 'Renda Fixa', atualVal: totalFixa, atualPct: pct(totalFixa), metaPct: Number(metasAlocacao.fixa) || 0, cor: 'text-emerald-400' },
    { id: 'Cripto', nome: 'Criptoativos', atualVal: valCripto, atualPct: pct(valCripto), metaPct: Number(metasAlocacao.cripto) || 0, cor: 'text-amber-400' }
  ].map(c => ({
    ...c,
    gapPct: c.metaPct - c.atualPct,
    faltaReais: Math.max(0, ((c.metaPct / 100) * (patrimonioTotal + Math.max(0, caixaLivreMes))) - c.atualVal)
  })).sort((a, b) => b.gapPct - a.gapPct);

  const recomendada = classesAnalise[0];

  return (
    <div className="space-y-4">
      <div className="bg-[#121318] border border-[#1f2128] p-5 rounded-2xl">
        <div className="flex justify-between items-start mb-1">
          <span className="text-xs font-medium text-zinc-400">Patrimônio Investido</span>
          <div className="flex items-center gap-2">
            {custoGlobalCarteira > 0 && (
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${rentGlobalCarteira >= 0 ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'}`}>
                {rentGlobalCarteira >= 0 ? '+' : ''}{rentGlobalCarteira.toFixed(1)}%
              </span>
            )}
            <span className="text-[11px] font-medium text-zinc-400 bg-zinc-800/80 px-2 py-0.5 rounded-md">CDI: {(cdiMensal * 100).toFixed(2)}% a.m.</span>
            {Object.keys(liveCrypto).length > 0 && <Activity size={14} className="text-emerald-400" title="Cotações em Tempo Real" />}
          </div>
        </div>
        <p className="text-3xl font-bold text-zinc-100 tabular-nums">R$ {formatMoney(patrimonioTotal, hideValues)}</p>

        {patrimonioTotal > 0 && (
          <div className="mt-4">
            <div className="h-2 w-full bg-zinc-800 rounded-full overflow-hidden flex gap-0.5">
              {valAcoes > 0 && <div style={{ width: `${(valAcoes / patrimonioTotal) * 100}%` }} className="bg-blue-500" />}
              {valFIIs > 0 && <div style={{ width: `${(valFIIs / patrimonioTotal) * 100}%` }} className="bg-violet-500" />}
              {valCripto > 0 && <div style={{ width: `${(valCripto / patrimonioTotal) * 100}%` }} className="bg-amber-500" />}
              {totalFixa > 0 && <div style={{ width: `${(totalFixa / patrimonioTotal) * 100}%` }} className="bg-emerald-500" />}
            </div>
            <div className="flex justify-between text-[11px] font-medium text-zinc-400 mt-2">
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-500"/>Ações {pct(valAcoes)}%</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-violet-500"/>FIIs {pct(valFIIs)}%</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-500"/>Cripto {pct(valCripto)}%</span>
              <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500"/>Renda Fixa {pct(totalFixa)}%</span>
            </div>
          </div>
        )}
        
        <div className="grid grid-cols-2 gap-3 mt-5 pt-4 border-t border-[#1f2128]">
          <div>
            <p className="text-[11px] text-zinc-400">Proventos previstos (B3)</p>
            <p className="text-sm font-semibold text-zinc-100 tabular-nums">R$ {formatMoney(proventosVariavel, hideValues)}</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-zinc-400">Rendimento Renda Fixa (Líq.)</p>
            <p className="text-sm font-semibold text-emerald-400 tabular-nums">+R$ {formatMoney(rendimentoFixa, hideValues)}</p>
          </div>
        </div>
      </div>

      {/* Assistente Inteligente de Aporte ("Onde Investir Este Mês?" - Sugestão 3) */}
      <div className="bg-[#121318] border border-[#1f2128] p-5 rounded-2xl space-y-3">
        <div className="flex justify-between items-start gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
              <Target size={17} />
            </div>
            <div>
              <h4 className="text-xs font-semibold text-zinc-100">Onde Investir Este Mês?</h4>
              <p className="text-[11px] text-zinc-500">Assistente de rebalanceamento da carteira por metas</p>
            </div>
          </div>
          <button
            onClick={() => setEditandoMetas(!editandoMetas)}
            className="text-[11px] font-medium text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1 rounded-lg"
          >
            {editandoMetas ? 'Fechar Metas' : 'Ajustar % Alvo'}
          </button>
        </div>

        {editandoMetas && (
          <div className="grid grid-cols-4 gap-2 bg-[#16181f] p-3 rounded-xl border border-[#222530]">
            {[
              { k: 'acoes', label: 'Ações %' },
              { k: 'fiis', label: 'FIIs %' },
              { k: 'fixa', label: 'R. Fixa %' },
              { k: 'cripto', label: 'Cripto %' }
            ].map(item => (
              <div key={item.k}>
                <label className="text-[10px] text-zinc-400 block mb-1">{item.label}</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={metasAlocacao[item.k]}
                  onChange={e => salvarMetasAlocacao({ ...metasAlocacao, [item.k]: Number(e.target.value) || 0 })}
                  className="w-full bg-[#121318] border border-[#272a34] rounded-lg p-1.5 text-xs font-semibold text-zinc-100 text-center"
                />
              </div>
            ))}
          </div>
        )}

        {recomendada && (
          <div className="bg-[#16181f] border border-[#222530] rounded-xl p-3.5 flex items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-400 block">
                🎯 Próximo Aporte Recomendado
              </span>
              <p className="text-xs font-semibold text-zinc-100 mt-0.5">
                Priorizar <span className={recomendada.cor}>{recomendada.nome}</span> ({recomendada.atualPct}% atual vs. {recomendada.metaPct}% meta)
              </p>
              <p className="text-[11px] text-zinc-400 mt-0.5">
                {recomendada.faltaReais > 0
                  ? `Faltam aprox. R$ ${formatMoney(recomendada.faltaReais, hideValues)} para atingir o equilíbrio ideal.`
                  : 'Sua carteira está equilibrada com a meta definida.'}
              </p>
            </div>
            <button
              onClick={() => onAbrirDetalhe(recomendada.id)}
              className="bg-[#121318] hover:bg-zinc-800 border border-[#272a34] text-zinc-200 px-3 py-2 rounded-xl text-[11px] font-semibold shrink-0"
            >
              Ver Classe
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <InfoCard title="Ações B3" qtd={acoes.length} val={valAcoes} rentPct={rentAcoes} hasCost={custoAcoes > 0} hideValues={hideValues} dotColor="bg-blue-500" onClick={() => onAbrirDetalhe('Ação')} />
        <InfoCard title="Fundos Imobiliários" qtd={fiis.length} val={valFIIs} rentPct={rentFIIs} hasCost={custoFIIs > 0} hideValues={hideValues} dotColor="bg-violet-500" onClick={() => onAbrirDetalhe('FII')} />
        <InfoCard title="Criptoativos" qtd={criptoArr.length} val={valCripto} rentPct={rentCripto} hasCost={custoCripto > 0} hideValues={hideValues} dotColor="bg-amber-500" onClick={() => onAbrirDetalhe('Cripto')} />
        <InfoCard title="Renda Fixa" qtd={ativosFixos.length} val={totalFixa} rentPct={rentFixa} hasCost={custoFixa > 0} hideValues={hideValues} dotColor="bg-emerald-500" onClick={() => onAbrirDetalhe('Renda Fixa')} />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <button
          onClick={onNovoInvestimento}
          className="py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center justify-center gap-1.5 shadow-lg"
        >
          <Plus size={15} /> Nova Aplicação
        </button>
        <button
          onClick={() => onAbrirDetalhe('Ordens')}
          className="py-3.5 rounded-2xl card-private hover:border-emerald-500/30 text-xs font-semibold text-zinc-200 flex items-center justify-center gap-1.5"
        >
          <History size={15} className="text-emerald-400" /> Histórico de Ordens ({hist.length})
        </button>
      </div>
    </div>
  );
}

function CarteiraDetalheView({ tipo, ativosVar, hist, ativosFixos, liveCrypto, cdiMensal, hideValues, onVoltar, onEdit, onEditVariavel, onEditOrdem, onDelete }) {
  const isF = tipo === 'Renda Fixa';
  const isOrdens = tipo === 'Ordens';
  let lista = [];
  
  if (isF) lista = ativosFixos;
  else if (isOrdens) lista = hist;
  else if (tipo === 'Cripto') lista = consolidarCriptos(hist, liveCrypto);
  else lista = ativosVar.filter(a => safeString(a.dados[1]).toUpperCase().includes(tipo.toUpperCase()));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <button onClick={onVoltar} className="flex items-center gap-1.5 text-zinc-300 hover:text-white font-medium text-xs"><ArrowLeft size={16}/> Voltar à Carteira</button>
        <span className="text-xs font-semibold text-zinc-400">{isOrdens ? `Histórico de Ordens (${hist.length})` : tipo}</span>
      </div>

      {lista.length === 0 ? (
        <div className="card-private rounded-2xl p-6 text-center text-xs text-zinc-500">
          Nenhum registro encontrado nesta classe.
        </div>
      ) : isOrdens ? (
        <div className="space-y-2.5">
          {hist.map((o, idx) => {
            const dOp = parseDataBR(o.dados[5]);
            const ticker = safeString(o.dados[6]);
            const operacao = safeString(o.dados[7]).toUpperCase();
            const qtd = parseCurrency(o.dados[8]);
            const val = parseCurrency(o.dados[9]);
            const classe = safeString(o.dados[10]) || 'Ação';
            const corOp = operacao === 'COMPRA'
              ? 'bg-blue-500/15 text-blue-400'
              : operacao === 'PROVENTO'
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'bg-amber-500/15 text-amber-400';

            return (
              <div key={o.linha || idx} className="p-4 card-private rounded-2xl flex justify-between items-center gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-zinc-100">{ticker}</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-md font-semibold ${corOp}`}>{operacao}</span>
                    <span className="text-[10px] text-zinc-500">{classe}</span>
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    {dOp ? formatDateToBR(dOp) : '--/--/----'} • Qtd: {qtd} • Total: <strong className="text-zinc-200">R$ {formatMoney(val, hideValues)}</strong>
                  </p>
                </div>
                <div className="flex gap-1 shrink-0">
                  {onEditOrdem && (
                    <button onClick={() => onEditOrdem(o)} className="p-2 rounded-lg bg-[#181a20] text-zinc-400 hover:text-white" title="Editar ordem">
                      <Edit size={14} />
                    </button>
                  )}
                  <button onClick={() => onDelete(o.linha, 'DB_Historico_Ordens')} className="p-2 rounded-lg bg-[#181a20] text-zinc-400 hover:text-rose-400" title="Excluir ordem">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : lista.map((i, idx) => {
        if (isF) {
          const dataApp = parseDataBR(i.dados[5]);
          const dataVenc = parseDataBR(i.dados[6]);
          const nome = i.dados[7]; 
          const vA = parseCurrency(i.dados[8]); 
          const taxa = parseCurrency(i.dados[9]);
          const subTipo = i.dados[10] || 'CDB';
          const calc = calcFixa(vA, taxa, dataApp, subTipo, cdiMensal);
          const rentLiquidaPct = vA > 0 ? ((calc.liquido - vA) / vA) * 100 : 0;
          
          return (
            <div key={idx} className="p-5 bg-[#121318] border border-[#1f2128] rounded-2xl">
              <div className="flex justify-between items-start mb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-sm text-zinc-100">{nome}</p>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400">
                      +{rentLiquidaPct.toFixed(2)}% líq.
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-0.5">
                    {subTipo} • {taxa}{taxa > 20 ? '% do CDI' : '% a.m.'} • {calc.irRate === 0 ? 'Isento de IR' : `Alíquota IR ${(calc.irRate * 100).toFixed(1)}%`}
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <button onClick={() => onEdit(i, 'resgate', 'Renda Fixa')} className="bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1.5 rounded-lg text-emerald-400 text-[11px] font-medium flex items-center gap-1" title="Resgatar"><HandCoins size={14}/> Resgatar</button>
                  <button onClick={() => onEdit(i, 'edit')} className="bg-[#181a20] p-2 rounded-lg text-zinc-400 hover:text-white"><Edit size={15}/></button>
                  <button onClick={() => onDelete(i.linha, 'DB_Investimentos_Fixos')} className="bg-[#181a20] p-2 rounded-lg text-zinc-400 hover:text-rose-400"><Trash2 size={15}/></button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 border-t border-[#1f2128] pt-3 text-xs">
                <div><p className="text-[11px] text-zinc-500">Valor Aplicado ({formatDateToBR(dataApp)})</p><p className="font-semibold text-zinc-200 tabular-nums">R$ {formatMoney(vA, hideValues)}</p></div>
                <div className="text-right"><p className="text-[11px] text-zinc-500">Rendimento Bruto</p><p className="font-semibold text-emerald-400 tabular-nums">+R$ {formatMoney(calc.lucro, hideValues)}</p></div>
                <div><p className="text-[11px] text-zinc-500">Provisão IR</p><p className="font-semibold text-rose-400 tabular-nums">-R$ {formatMoney(calc.ir, hideValues)}</p></div>
                <div className="text-right"><p className="text-[11px] text-zinc-500">Saldo Líquido Atual</p><p className="font-bold text-zinc-100 tabular-nums">R$ {formatMoney(calc.liquido, hideValues)}</p></div>
                {dataVenc && (
                  <div className="col-span-2 pt-2 border-t border-[#1f2128] flex justify-between text-[11px]">
                    <span className="text-zinc-500">Vencimento do título</span>
                    <span className="font-medium text-zinc-300">{formatDateToBR(dataVenc)}</span>
                  </div>
                )}
              </div>
            </div>
          );
        }

        const ticker = i.dados[0];
        const qtd = parseCurrency(i.dados[2]);
        const precoMedio = parseCurrency(i.dados[3]); 
        const custoTotal = parseCurrency(i.dados[4]);
        const valorMercado = parseCurrency(i.dados[6]); 
        const lucroAbs = parseCurrency(i.dados[7]);
        const rentAtivoPct = custoTotal > 0 ? (lucroAbs / custoTotal) * 100 : 0;
        const provento = parseCurrency(i.dados[11]);
        const dataProv = safeString(i.dados[12]); 

        return (
          <div key={idx} className="p-5 bg-[#121318] border border-[#1f2128] rounded-2xl">
            <div className="flex justify-between items-start mb-3">
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-sm text-zinc-100">{ticker}</p>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${rentAtivoPct >= 0 ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'}`}>
                    {rentAtivoPct >= 0 ? '+' : ''}{rentAtivoPct.toFixed(2)}%
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 mt-0.5">Quantidade: {qtd} • Preço Médio: R$ {formatMoney(precoMedio, hideValues)}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <button onClick={() => onEdit(i, 'resgate', tipo)} className="bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1.5 rounded-lg text-emerald-400 text-[11px] font-medium flex items-center gap-1">
                  <HandCoins size={14}/> Vender
                </button>
                {tipo !== 'Cripto' && onEditVariavel && (
                  <button onClick={() => onEditVariavel(i)} className="bg-[#181a20] p-2 rounded-lg text-zinc-400 hover:text-white" title="Editar posição manualmente">
                    <Edit size={14}/>
                  </button>
                )}
                {tipo !== 'Cripto' && (
                  <button onClick={() => onDelete(i.linha, 'DB_Investimentos_Variaveis')} className="bg-[#181a20] p-2 rounded-lg text-zinc-400 hover:text-rose-400" title="Excluir ativo">
                    <Trash2 size={14}/>
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 border-t border-[#1f2128] pt-3 text-xs">
              <div><p className="text-[11px] text-zinc-500">Custo de Aquisição</p><p className="font-semibold text-zinc-300 tabular-nums">R$ {formatMoney(custoTotal, hideValues)}</p></div>
              <div className="text-right"><p className="text-[11px] text-zinc-500">Posição Atual</p><p className="font-bold text-zinc-100 tabular-nums">R$ {formatMoney(valorMercado, hideValues)}</p></div>
              <div>
                <p className="text-[11px] text-zinc-500">Resultado</p>
                <p className={`font-semibold tabular-nums ${lucroAbs >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {lucroAbs >= 0 ? '+' : ''}R$ {formatMoney(lucroAbs, hideValues)} ({rentAtivoPct >= 0 ? '+' : ''}{rentAtivoPct.toFixed(1)}%)
                </p>
              </div>
              {tipo !== 'Cripto' && (
                <div className="text-right"><p className="text-[11px] text-zinc-500">Proventos</p><p className="font-semibold text-zinc-200 tabular-nums">R$ {formatMoney(provento, hideValues)} ({dataProv || '--/--'})</p></div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ==========================================
// 4. ABA COBRANÇAS (CONTRATOS C/ JUROS & DÍVIDAS À PARTE 0%)
// ==========================================
function DevedoresView({ items, hideValues, onAbrirCliente, onNovoEmprestimo, onNovaDividaAparte, onEdit, onDelete, onStatusChange, onAbaterAparte }) {
  const [abaDevedores, setAbaDevedores] = useState('juros');
  const [mostrarConcluidos, setMostrarConcluidos] = useState(false);

  const itensJuros = items.filter(i => !isDividaAparte(i));
  const itensAparte = items.filter(i => isDividaAparte(i));

  const c = {};
  let tE = 0; let tR = 0; let luc = 0;

  itensJuros.forEach(i => {
    const n = safeString(i.dados[6]) || 'Sem Nome';
    if (!c[n]) c[n] = { n, e: 0, p: 0, a: 0, apartePendente: 0 };
    const emp = parseCurrency(i.dados[7]);
    const status = safeString(i.dados[9]);
    const j = parseCurrency(i.dados[10]); 
    const montante = emp + (emp * (j / 100)); 
    
    if (status !== 'Concluído') { c[n].e += emp; c[n].a += 1; tE += emp; } 
    if (status === 'Concluído') { c[n].p += montante; tR += montante; luc += (montante - emp); } 
  });

  let totalApartePendente = 0;
  let totalApartePago = 0;
  let qtdApartePendente = 0;

  itensAparte.forEach(i => {
    const n = safeString(i.dados[6]) || 'Sem Nome';
    const val = parseCurrency(i.dados[7]);
    const status = safeString(i.dados[9]);
    if (status !== 'Concluído') {
      totalApartePendente += val;
      qtdApartePendente += 1;
      if (c[n]) c[n].apartePendente += val;
    } else {
      totalApartePago += val;
    }
  });

  const clientesVisiveis = Object.values(c).filter(cli => mostrarConcluidos || cli.a > 0 || cli.apartePendente > 0);
  clientesVisiveis.sort((a, b) => (b.a - a.a) || (b.e - a.e));

  const listaAparteVisivel = itensAparte
    .filter(i => mostrarConcluidos || safeString(i.dados[9]) !== 'Concluído')
    .sort((a, b) => {
      const aP = safeString(i.dados[9]) !== 'Concluído';
      const bP = safeString(b.dados[9]) !== 'Concluído';
      if (aP && !bP) return -1;
      if (!aP && bP) return 1;
      return (parseDataBR(a.dados[8])?.getTime() || 9999999999999) - (parseDataBR(b.dados[8])?.getTime() || 9999999999999);
    });

  return (
    <div className="space-y-4">
      <div className="flex bg-[#121318] p-1 rounded-xl border border-[#1f2128] gap-1">
        <button
          onClick={() => setAbaDevedores('juros')}
          className={`flex-1 py-2.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-2 ${abaDevedores === 'juros' ? 'bg-[#1f222b] text-zinc-100' : 'text-zinc-400'}`}
        >
          <Users size={15}/> Contratos c/ Juros
        </button>
        <button
          onClick={() => setAbaDevedores('aparte')}
          className={`flex-1 py-2.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-2 ${abaDevedores === 'aparte' ? 'bg-[#1f222b] text-zinc-100' : 'text-zinc-400'}`}
        >
          <Bookmark size={15}/> Dívidas à Parte (0%)
          {qtdApartePendente > 0 && (
            <span className="px-1.5 py-0.5 rounded-md text-[10px] bg-emerald-500/15 text-emerald-400">
              {qtdApartePendente}
            </span>
          )}
        </button>
      </div>

      {abaDevedores === 'juros' ? (
        <>
          <div className="bg-[#121318] border border-[#1f2128] p-5 rounded-2xl">
            <div className="flex justify-between items-start mb-1">
              <span className="text-xs font-medium text-zinc-400">Capital Alocado (Contratos Ativos)</span>
              <button onClick={() => setMostrarConcluidos(!mostrarConcluidos)} className="text-[11px] font-medium text-zinc-400 hover:text-white flex items-center gap-1">
                {mostrarConcluidos ? 'Ocultar quitados' : 'Ver quitados'}
              </button>
            </div>
            <p className="text-3xl font-bold text-zinc-100 tabular-nums">R$ {formatMoney(tE, hideValues)}</p>
            <div className="grid grid-cols-2 gap-3 mt-4 pt-4 border-t border-[#1f2128]">
              <div><p className="text-[11px] text-zinc-400">Total Liquidado</p><p className="text-sm font-semibold text-zinc-200 tabular-nums">R$ {formatMoney(tR, hideValues)}</p></div>
              <div className="text-right"><p className="text-[11px] text-zinc-400">Lucro Realizado</p><p className="text-sm font-semibold text-emerald-400 tabular-nums">+R$ {formatMoney(luc, hideValues)}</p></div>
            </div>
          </div>

          {clientesVisiveis.map((cli, idx) => (
            <div key={idx} onClick={() => onAbrirCliente(cli.n)} className={`p-4 border rounded-2xl flex justify-between items-center cursor-pointer transition-all ${cli.a === 0 ? 'bg-[#121318]/50 border-[#1a1c22] opacity-70' : 'bg-[#121318] border-[#1f2128] hover:border-zinc-700'}`}>
              <div className="flex gap-3.5 items-center">
                <div className="w-10 h-10 rounded-xl bg-[#181a20] border border-[#252830] flex items-center justify-center text-zinc-300 font-semibold text-xs">
                  {cli.n.slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <p className="text-xs font-semibold text-zinc-100">{cli.n}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <p className="text-[11px] text-zinc-500">{cli.a === 0 ? 'Contratos quitados' : `${cli.a} contrato(s) ativo(s)`}</p>
                    {cli.apartePendente > 0 && (
                      <span className="text-[10px] font-medium bg-emerald-500/10 text-emerald-400 px-2 py-0.5 rounded-md">
                        + R$ {formatMoney(cli.apartePendente, hideValues)} à parte
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold text-zinc-100 tabular-nums">R$ {formatMoney(cli.e, hideValues)}</p>
                <ChevronRight size={16} className="text-zinc-600" />
              </div>
            </div>
          ))}
        </>
      ) : (
        <>
          <div className="bg-[#121318] border border-[#1f2128] p-5 rounded-2xl">
            <div className="flex justify-between items-start mb-1">
              <span className="text-xs font-medium text-zinc-400">Dívidas à Parte (Empréstimos Sem Juros)</span>
              <button onClick={() => setMostrarConcluidos(!mostrarConcluidos)} className="text-[11px] font-medium text-zinc-400 hover:text-white">
                {mostrarConcluidos ? 'Ocultar pagos' : 'Ver pagos'}
              </button>
            </div>
            <p className="text-3xl font-bold text-zinc-100 tabular-nums">R$ {formatMoney(totalApartePendente, hideValues)}</p>

            <div className="flex justify-between items-center mt-4 pt-4 border-t border-[#1f2128]">
              <div>
                <p className="text-[11px] text-zinc-400">Total já devolvido</p>
                <p className="text-sm font-semibold text-emerald-400 tabular-nums">R$ {formatMoney(totalApartePago, hideValues)}</p>
              </div>
              <button
                onClick={onNovaDividaAparte}
                className="bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-xl font-semibold text-xs flex items-center gap-1.5 active:scale-95 transition-all"
              >
                <Plus size={15}/> Nova Dívida 0%
              </button>
            </div>
          </div>

          {listaAparteVisivel.length === 0 ? (
            <div className="bg-[#121318] border border-[#1f2128] rounded-2xl p-6 text-center">
              <p className="text-xs font-semibold text-zinc-300">Nenhuma dívida à parte em aberto</p>
              <p className="text-[11px] text-zinc-500 mt-1">Registre valores emprestados sem juros para controle pessoal.</p>
            </div>
          ) : (
            listaAparteVisivel.map((item, idx) => (
              <CardDividaAparte
                key={idx}
                item={item}
                hideValues={hideValues}
                onEdit={() => onEdit(item)}
                onDelete={() => onDelete(item.linha)}
                onStatusChange={onStatusChange}
                onAbater={() => onAbaterAparte(item)}
                onAbrirCliente={() => onAbrirCliente(safeString(item.dados[6]))}
              />
            ))
          )}
        </>
      )}
    </div>
  );
}

function CardDividaAparte({ item, hideValues, onEdit, onDelete, onStatusChange, onAbater, onAbrirCliente, showClientName = true }) {
  const nome = safeString(item.dados[6]) || 'Sem Nome';
  const valor = parseCurrency(item.dados[7]);
  const dEmprestimo = parseDataBR(item.dados[5]);
  const dVenc = parseDataBR(item.dados[8]);
  const isConcluido = safeString(item.dados[9]) === 'Concluído';
  const motivo = getDescricaoAparte(item);
  const afetaCaixa = isAparteComCaixa(item);

  return (
    <div className={`p-4 border rounded-2xl transition-all ${isConcluido ? 'bg-[#121318]/50 border-[#1a1c22] opacity-65' : 'bg-[#121318] border-[#1f2128]'}`}>
      <div className="flex justify-between items-start gap-2 mb-3">
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400">
              {isConcluido ? 'Quitado' : 'Sem Juros (0%)'}
            </span>
            <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-zinc-800 text-zinc-400">
              {afetaCaixa ? 'No Caixa' : 'Apenas Lembrete'}
            </span>
          </div>
          {showClientName && (
            <button onClick={onAbrirCliente} className="text-sm font-semibold text-zinc-100 hover:text-emerald-400 mt-1.5 block text-left">
              {nome}
            </button>
          )}
          <p className="text-xs text-zinc-400 mt-0.5">{motivo}</p>
        </div>

        <div className="flex gap-1 shrink-0">
          {!isConcluido && (
            <button
              onClick={() => cobrarWhatsApp(nome, valor, dVenc ? formatDateToBR(dVenc) : '', motivo)}
              className="bg-[#181a20] p-2 rounded-lg text-emerald-400"
              title="Enviar lembrete via WhatsApp"
            >
              <MessageCircle size={16}/>
            </button>
          )}
          <button onClick={onEdit} className="bg-[#181a20] p-2 rounded-lg text-zinc-400 hover:text-white"><Edit size={16}/></button>
          <button onClick={onDelete} className="bg-[#181a20] p-2 rounded-lg text-zinc-400 hover:text-rose-400"><Trash2 size={16}/></button>
          <button
            onClick={() => onStatusChange(item, isConcluido ? 'Pendente' : 'Concluído')}
            className={`p-2 rounded-lg ${isConcluido ? 'bg-[#181a20] text-amber-400' : 'bg-emerald-500/15 text-emerald-400'}`}
          >
            {isConcluido ? <RotateCcw size={16}/> : <CheckCircle size={16}/>}
          </button>
        </div>
      </div>

      <div className="flex justify-between items-end border-t border-[#1f2128] pt-3 text-xs">
        <div className="text-[11px] text-zinc-500">
          <span>Data: {dEmprestimo ? formatDateToBR(dEmprestimo) : '--/--/----'}</span>
          {dVenc && <span> • Venc.: {formatDateToBR(dVenc)}</span>}
        </div>
        <p className={`text-sm font-bold tabular-nums ${isConcluido ? 'text-zinc-500 line-through' : 'text-zinc-100'}`}>
          R$ {formatMoney(valor, hideValues)}
        </p>
      </div>

      {!isConcluido && (
        <button
          onClick={onAbater}
          className="w-full mt-3 bg-[#181a20] hover:bg-zinc-800 border border-[#252830] text-zinc-200 py-2.5 rounded-xl text-xs font-medium flex justify-center items-center gap-1.5"
        >
          <HandCoins size={14} className="text-emerald-400"/> Registrar Abatimento Parcial
        </button>
      )}
    </div>
  );
}

function ClienteDossieView({ nome, items, hideValues, onVoltar, onStatusChange, onEdit, onDelete, onRolar, onAbaterAparte, onNovaDividaAparte }) {
  const [mostrarConcluidos, setMostrarConcluidos] = useState(false);

  const todosDoCliente = items.filter(i => safeString(i.dados[6]) === nome);
  const filtradosJuros = todosDoCliente.filter(i => !isDividaAparte(i));
  const filtradosAparte = todosDoCliente.filter(i => isDividaAparte(i));

  let tE = 0; let tR = 0; let luc = 0;
  filtradosJuros.forEach(i => {
    const vO = parseCurrency(i.dados[7]);
    const j = parseCurrency(i.dados[10]);
    const isConcluido = safeString(i.dados[9]) === 'Concluído';
    const montante = vO + (vO * (j / 100));
    if (!isConcluido) tE += vO; 
    if (isConcluido) { tR += montante; luc += (montante - vO); }
  });

  const visiveisJuros = mostrarConcluidos ? filtradosJuros : filtradosJuros.filter(i => safeString(i.dados[9]) !== 'Concluído');
  const visiveisAparte = mostrarConcluidos ? filtradosAparte : filtradosAparte.filter(i => safeString(i.dados[9]) !== 'Concluído');

  // Gerador de Extrato Completo do Cliente para WhatsApp (Sugestão 6)
  const enviarExtratoCompletoWhatsApp = () => {
    const linhasMsg = [`📋 *EXTRATO DETALHADO — ${nome.toUpperCase()}*`, ''];
    let totalAbertoGeral = 0;

    const ativosJuros = filtradosJuros.filter(i => safeString(i.dados[9]) !== 'Concluído');
    if (ativosJuros.length > 0) {
      linhasMsg.push('*1. Contratos Ativos (c/ Juros):*');
      ativosJuros.forEach((i, idx) => {
        const vO = parseCurrency(i.dados[7]);
        const j = parseCurrency(i.dados[10]);
        const tot = vO + (vO * (j / 100));
        totalAbertoGeral += tot;
        const dO = parseDataBR(i.dados[5]);
        const dV = parseDataBR(i.dados[8]);
        linhasMsg.push(
          `• #${idx + 1}: Principal R$ ${formatMoney(vO)} (${j}%) → *Total: R$ ${formatMoney(tot)}* (Venc: ${dV ? formatDateToBR(dV) : '--/--/----'}${dO ? ` | Início: ${formatDateToBR(dO)}` : ''})`
        );
      });
      linhasMsg.push('');
    }

    const ativosAparte = filtradosAparte.filter(i => safeString(i.dados[9]) !== 'Concluído');
    if (ativosAparte.length > 0) {
      linhasMsg.push('*2. Valores à Parte (0% Sem Juros):*');
      ativosAparte.forEach((i) => {
        const v = parseCurrency(i.dados[7]);
        totalAbertoGeral += v;
        const mot = getDescricaoAparte(i);
        const dV = parseDataBR(i.dados[8]);
        linhasMsg.push(`• ${mot}: *R$ ${formatMoney(v)}*${dV ? ` (Venc: ${formatDateToBR(dV)})` : ''}`);
      });
      linhasMsg.push('');
    }

    const quitados = todosDoCliente.filter(i => safeString(i.dados[9]) === 'Concluído');
    if (quitados.length > 0) {
      linhasMsg.push(`*Histórico já liquidado:* ${quitados.length} registro(s) concluído(s) (R$ ${formatMoney(tR)})`);
      linhasMsg.push('');
    }

    linhasMsg.push(`💰 *TOTAL EM ABERTO ATUALIZADO: R$ ${formatMoney(totalAbertoGeral)}*`);

    try {
      const raw = localStorage.getItem('appfinance_settings');
      if (raw) {
        const cfg = JSON.parse(raw);
        if (cfg.incluirPixWhatsApp !== false && cfg.chavePix) {
          linhasMsg.push(`\n💳 *Chave Pix:* ${cfg.chavePix}`);
        }
      }
    } catch (_) {}

    window.open(`https://wa.me/?text=${encodeURIComponent(linhasMsg.join('\n'))}`, '_blank');
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <button onClick={onVoltar} className="flex items-center gap-1.5 text-zinc-300 hover:text-white font-medium text-xs"><ArrowLeft size={16}/> Voltar</button>
        <button onClick={() => setMostrarConcluidos(!mostrarConcluidos)} className="text-xs font-medium text-zinc-400 hover:text-white">
          {mostrarConcluidos ? 'Ocultar quitados' : 'Mostrar histórico completo'}
        </button>
      </div>
      
      <div className="bg-[#121318] border border-[#1f2128] p-5 rounded-2xl">
        <div className="flex justify-between items-center mb-4 gap-2 flex-wrap">
          <h3 className="text-lg font-bold text-zinc-100">{nome}</h3>
          <div className="flex gap-1.5">
            <button
              onClick={enviarExtratoCompletoWhatsApp}
              className="bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/30 text-emerald-400 px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5"
              title="Gerar extrato completo do cliente para enviar no WhatsApp"
            >
              <MessageCircle size={14}/> Extrato WhatsApp
            </button>
            <button
              onClick={onNovaDividaAparte}
              className="bg-[#181a20] border border-[#272a34] text-zinc-200 px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1"
            >
              <Plus size={14}/> Dívida 0%
            </button>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 border-t border-[#1f2128] pt-3 text-xs">
          <div><p className="text-[11px] text-zinc-500">Principal Ativo</p><p className="font-semibold text-zinc-100 tabular-nums">R$ {formatMoney(tE, hideValues)}</p></div>
          <div><p className="text-[11px] text-zinc-500">Total Recebido</p><p className="font-semibold text-zinc-200 tabular-nums">R$ {formatMoney(tR, hideValues)}</p></div>
          <div><p className="text-[11px] text-zinc-500">Lucro Juros</p><p className="font-semibold text-emerald-400 tabular-nums">+R$ {formatMoney(luc, hideValues)}</p></div>
        </div>
      </div>

      {visiveisAparte.length > 0 && (
        <div className="space-y-2.5">
          <h4 className="text-xs font-semibold text-zinc-400 px-1">Dívidas à Parte (Sem Juros)</h4>
          {visiveisAparte.map((item, idx) => (
            <CardDividaAparte
              key={idx}
              item={item}
              hideValues={hideValues}
              showClientName={false}
              onEdit={() => onEdit(item)}
              onDelete={() => onDelete(item.linha)}
              onStatusChange={onStatusChange}
              onAbater={() => onAbaterAparte(item)}
            />
          ))}
        </div>
      )}
      
      <h4 className="text-xs font-semibold text-zinc-400 px-1">Contratos com Juros</h4>
      {visiveisJuros.length === 0 ? (
        <div className="bg-[#121318] border border-[#1f2128] rounded-2xl p-5 text-center text-xs text-zinc-500">
          Nenhum contrato ativo com juros para este cliente.
        </div>
      ) : visiveisJuros.map((i, idx) => {
        const vO = parseCurrency(i.dados[7]);
        const j = parseCurrency(i.dados[10]); 
        const dO = parseDataBR(i.dados[5]);
        const dVenc = parseDataBR(i.dados[8]);
        const total = vO + (vO * (j / 100)); 
        const isConcluido = safeString(i.dados[9]) === 'Concluído';

        let diasTexto = "";
        let diasCor = "text-zinc-400";
        if (!isConcluido && dVenc) {
          const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
          const v = new Date(dVenc); v.setHours(0, 0, 0, 0);
          const diffDias = Math.round((v.getTime() - hoje.getTime()) / (1000 * 3600 * 24));
          if (diffDias > 1) { diasTexto = `Vence em ${diffDias} dias`; diasCor = "text-zinc-400"; }
          else if (diffDias === 1) { diasTexto = `Vence amanhã`; diasCor = "text-amber-400"; }
          else if (diffDias === 0) { diasTexto = `Vence Hoje`; diasCor = "text-amber-400 font-semibold"; }
          else { diasTexto = `Em atraso há ${Math.abs(diffDias)} dias`; diasCor = "text-rose-400 font-semibold"; }
        }

        return (
          <div key={idx} className={`p-4 border rounded-2xl transition-all ${isConcluido ? 'bg-[#121318]/50 border-[#1a1c22] opacity-65' : 'bg-[#121318] border-[#1f2128]'}`}>
            <div className="flex justify-between items-start mb-3">
              <div>
                <span className={`text-[10px] font-medium px-2 py-0.5 rounded ${isConcluido ? 'bg-zinc-800 text-zinc-500' : 'bg-amber-500/10 text-amber-400'}`}>{i.dados[9]}</span>
                {!isConcluido && dVenc && <p className={`text-xs mt-1.5 ${diasCor}`}>{diasTexto}</p>}
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  Vencimento: <span className="text-zinc-200">{dVenc ? formatDateToBR(dVenc) : '--/--/----'}</span>
                  {dO ? ` • Contrato: ${formatDateToBR(dO)}` : ''}
                </p>
              </div>
              <div className="flex gap-1">
                {!isConcluido && (
                  <button onClick={() => cobrarWhatsApp(nome, total, dVenc ? formatDateToBR(dVenc) : '')} className="bg-[#181a20] p-2 rounded-lg text-emerald-400" title="Cobrar via WhatsApp"><MessageCircle size={16}/></button>
                )}
                <button onClick={() => onEdit(i)} className="bg-[#181a20] p-2 rounded-lg text-zinc-400 hover:text-white"><Edit size={16}/></button>
                <button onClick={() => onDelete(i.linha)} className="bg-[#181a20] p-2 rounded-lg text-zinc-400 hover:text-rose-400"><Trash2 size={16}/></button>
                <button onClick={() => onStatusChange(i, isConcluido ? 'Pendente' : 'Concluído')} className={`p-2 rounded-lg ${isConcluido ? 'bg-[#181a20] text-amber-400' : 'bg-emerald-500/15 text-emerald-400'}`}>
                  {isConcluido ? <RotateCcw size={16}/> : <CheckCircle size={16}/>}
                </button>
              </div>
            </div>
            <div className="flex justify-between items-end border-t border-[#1f2128] pt-3 text-xs">
              <div className="text-zinc-400">
                Principal: R$ {formatMoney(vO, hideValues)} • Taxa: {j}%
              </div>
              <div className="text-right">
                <span className="text-[10px] text-zinc-500 block">Total Atualizado</span>
                <p className="text-base font-bold text-zinc-100 tabular-nums">R$ {formatMoney(total, hideValues)}</p>
              </div>
            </div>
            {!isConcluido && (
              <button onClick={() => onRolar(i, total)} className="w-full mt-3 bg-[#181a20] hover:bg-zinc-800 border border-[#252830] text-zinc-200 py-2.5 rounded-xl text-xs font-medium flex justify-center items-center gap-1.5">
                <FastForward size={14} className="text-amber-400"/> Renegociar / Rolagem / Abater
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ==========================================
// 5. ABA CARTÕES DE CRÉDITO (BUSCA, ORÇAMENTO POR CATEGORIA E FATURAS)
// ==========================================
function CartoesView({
  items, todosLancamentos = [], mesAtual, anoAtual, rendaMes, tetoCartao, hideValues,
  onNovoGastoCartao, onAbrirComprovante, onAbrirImportador, onReplicarFixosCartao,
  onEdit, onDelete, onStatusChange, onPagarFaturaBanco, onPredefinirLugar, onAbrirRegrasLugares
}) {
  const [busca, setBusca] = useState('');
  const [mesRadarExpandido, setMesRadarExpandido] = useState(null);

  // Radar de "Alívio de Parcelamentos": mostra quando as compras parceladas no cartão terminam e quanto liberam por mês
  const radarAlivio = useMemo(() => {
    const seriesMap = {};
    const inicioMesRef = new Date(anoAtual, mesAtual, 1).getTime();
    const mesesCurtosLocal = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

    (todosLancamentos || []).forEach(g => {
      if (isContaOuImovel(g)) return;
      const st = safeString(g.dados[11]).toUpperCase();
      if (st === 'PAGO' || st === 'ADIANTADO') return;

      const desc = safeString(g.dados[8]);
      const mParc = desc.match(/\((\d+)\/(\d+)\)/);
      const pNum = g.parcela_numero || (mParc ? parseInt(mParc[1], 10) : 0);
      const pTot = g.parcela_total || (mParc ? parseInt(mParc[2], 10) : 0);
      if (pTot <= 1) return;

      const dVenc = parseDataBR(g.dados[5]);
      if (!dVenc || dVenc.getTime() < inicioMesRef) return;

      const baseNome = desc.replace(/\s*\(\d+\/\d+\)\s*$/, '').trim() || desc;
      const banco = safeString(g.dados[10]) || 'Cartão';
      const val = parseCurrency(g.dados[7]);
      const chave = `${baseNome.toLowerCase()}__${banco.toLowerCase()}__${pTot}`;

      if (!seriesMap[chave] || dVenc.getTime() > seriesMap[chave].ultimaData.getTime()) {
        seriesMap[chave] = {
          nome: baseNome,
          banco,
          valorMensal: val,
          ultimaParcelaNum: pNum,
          totalParcelas: pTot,
          ultimaData: dVenc
        };
      }
    });

    const seriesAtivas = Object.values(seriesMap);
    const totalMensalParcelado = seriesAtivas.reduce((acc, s) => acc + s.valorMensal, 0);

    const alivioPorMes = {};
    seriesAtivas.forEach(s => {
      // O alívio efetivo no orçamento acontece no mês seguinte à última parcela
      const dAlivio = new Date(s.ultimaData.getFullYear(), s.ultimaData.getMonth() + 1, 1);
      const key = `${dAlivio.getFullYear()}-${String(dAlivio.getMonth() + 1).padStart(2, '0')}`;
      if (!alivioPorMes[key]) {
        alivioPorMes[key] = {
          key,
          label: `${mesesCurtosLocal[dAlivio.getMonth()]}/${String(dAlivio.getFullYear()).slice(2)}`,
          valorLiberado: 0,
          compras: []
        };
      }
      alivioPorMes[key].valorLiberado += s.valorMensal;
      alivioPorMes[key].compras.push(s);
    });

    const timeline = Object.values(alivioPorMes)
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(0, 6);

    return {
      qtdSeries: seriesAtivas.length,
      totalMensalParcelado,
      timeline
    };
  }, [todosLancamentos, mesAtual, anoAtual]);

  const itensFiltrados = items.filter(i => {
    if (!busca.trim()) return true;
    const t = busca.toLowerCase();
    return safeString(i.dados[8]).toLowerCase().includes(t) ||
      safeString(i.dados[9]).toLowerCase().includes(t) ||
      safeString(i.dados[10]).toLowerCase().includes(t);
  });

  let totalGeral = 0;
  const ordenados = [...itensFiltrados].sort((a, b) => {
    const aPago = safeString(a.dados[11]).toUpperCase() === 'PAGO';
    const bPago = safeString(b.dados[11]).toUpperCase() === 'PAGO';
    if (aPago && !bPago) return 1;
    if (!aPago && bPago) return -1;
    return (parseDataBR(a.dados[5])?.getTime() || 0) - (parseDataBR(b.dados[5])?.getTime() || 0);
  });

  const cartoesPorBanco = {};
  const categorias = {};

  ordenados.forEach(i => {
    const banco = safeString(i.dados[10]) || 'Cartão';
    const cat = safeString(i.dados[9]) || 'Geral';
    const val = parseCurrency(i.dados[7]);
    
    totalGeral += val;
    categorias[cat] = (categorias[cat] || 0) + val;

    if (!cartoesPorBanco[banco]) cartoesPorBanco[banco] = { total: 0, pendente: 0, items: [] };
    cartoesPorBanco[banco].total += val;
    if (safeString(i.dados[11]).toUpperCase() !== 'PAGO') {
      cartoesPorBanco[banco].pendente += val;
    }
    cartoesPorBanco[banco].items.push(i);
  });

  return (
    <div className="space-y-4">
      <div className="bg-[#121318] border border-[#1f2128] p-5 rounded-2xl">
        <div className="flex justify-between items-start">
          <div>
            <span className="text-xs font-medium text-zinc-400">Total em Faturas de Cartão</span>
            <p className="text-3xl font-bold text-zinc-100 tabular-nums mt-0.5">R$ {formatMoney(totalGeral, hideValues)}</p>
          </div>
          <div className="flex gap-1.5 flex-wrap justify-end">
            {onAbrirComprovante && (
              <button
                onClick={onAbrirComprovante}
                className="bg-emerald-600 hover:bg-emerald-500 text-white px-2.5 py-2 rounded-xl text-[11px] font-semibold flex items-center gap-1"
                title="Ler comprovante, foto ou e-mail bancário"
              >
                <Camera size={12} /> Comprovante
              </button>
            )}
            <button
              onClick={onAbrirRegrasLugares}
              className="bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/30 text-emerald-400 px-2.5 py-2 rounded-xl text-[11px] font-semibold flex items-center gap-1"
              title="Gerenciar lugares pré-definidos"
            >
              <Bookmark size={12} /> Lugares
            </button>
            <button
              onClick={onAbrirImportador}
              className="bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/30 text-emerald-400 px-2.5 py-2 rounded-xl text-[11px] font-semibold"
              title="Importar OFX, CSV ou Automação"
            >
              OFX/CSV
            </button>
            <button
              onClick={onReplicarFixosCartao}
              className="bg-[#181a20] hover:bg-zinc-800 border border-[#272a34] text-zinc-300 px-2.5 py-2 rounded-xl text-[11px] font-medium flex items-center gap-1"
            >
              <Copy size={12} className="text-emerald-400"/> Fixos
            </button>
          </div>
        </div>

        {/* Barra de Teto Mensal de Cartão (se configurado nas Configurações) */}
        {tetoCartao > 0 && (
          <div className="mt-4 pt-3 border-t border-[#1f2128]">
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-zinc-400">Limite / Teto mensal definido</span>
              <span className={`font-semibold ${totalGeral > tetoCartao ? 'text-rose-400' : 'text-emerald-400'}`}>
                {Math.round((totalGeral / tetoCartao) * 100)}% de R$ {formatMoney(tetoCartao, hideValues)}
              </span>
            </div>
            <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
              <div
                style={{ width: `${Math.min(100, (totalGeral / tetoCartao) * 100)}%` }}
                className={`h-full transition-all ${totalGeral > tetoCartao ? 'bg-rose-500' : (totalGeral > tetoCartao * 0.8 ? 'bg-amber-500' : 'bg-emerald-500')}`}
              />
            </div>
          </div>
        )}

        {/* Distribuição por Categoria com Barras */}
        {Object.keys(categorias).length > 0 && (
          <div className="mt-4 pt-4 border-t border-[#1f2128] space-y-2">
            <span className="text-[11px] font-medium text-zinc-400 block">Consumo por categoria</span>
            {Object.entries(categorias)
              .sort((a, b) => b[1] - a[1])
              .map(([c, v], idx) => {
                const perc = totalGeral > 0 ? Math.round((v / totalGeral) * 100) : 0;
                return (
                  <div key={idx} className="text-xs">
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-zinc-300">{c}</span>
                      <span className="text-zinc-400 tabular-nums">R$ {formatMoney(v, hideValues)} ({perc}%)</span>
                    </div>
                    <div className="h-1.5 w-full bg-zinc-800 rounded-full overflow-hidden">
                      <div style={{ width: `${perc}%` }} className="h-full bg-emerald-500" />
                    </div>
                  </div>
                );
              })}
          </div>
        )}
      </div>

      {/* Radar de Alívio de Parcelamentos (Quando cada compra parcelada termina) */}
      {radarAlivio.qtdSeries > 0 && (
        <div className="bg-[#121318] border border-[#1f2128] rounded-2xl p-4 space-y-3">
          <div className="flex justify-between items-center gap-2">
            <div>
              <span className="text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
                <Sparkles size={14} className="text-emerald-400" /> Radar de Alívio de Parcelamentos
              </span>
              <p className="text-[11px] text-zinc-400">
                {radarAlivio.qtdSeries} compra(s) parcelada(s) ativa(s) • R$ {formatMoney(radarAlivio.totalMensalParcelado, hideValues)}/mês
              </p>
            </div>
            <span className="text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 px-2 py-0.5 rounded-md">
              Alívio futuro
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {radarAlivio.timeline.map((m) => {
              const aberto = mesRadarExpandido === m.key;
              return (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setMesRadarExpandido(aberto ? null : m.key)}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    aberto
                      ? 'bg-emerald-500/10 border-emerald-500/40'
                      : 'bg-[#16181f] border-[#222530] hover:border-zinc-700'
                  }`}
                >
                  <div className="flex justify-between items-center">
                    <span className="text-[11px] font-semibold text-zinc-300">{m.label}</span>
                    <span className="text-[10px] text-zinc-500">{m.compras.length}x</span>
                  </div>
                  <p className="text-xs font-bold text-emerald-400 tabular-nums mt-0.5">
                    +R$ {formatMoney(m.valorLiberado, hideValues)}/mês
                  </p>
                  <p className="text-[10px] text-zinc-500 truncate mt-0.5">
                    {m.compras.map(c => c.nome).join(', ')}
                  </p>
                </button>
              );
            })}
          </div>

          {mesRadarExpandido && (() => {
            const alvo = radarAlivio.timeline.find(t => t.key === mesRadarExpandido);
            if (!alvo) return null;
            return (
              <div className="bg-[#16181f] border border-[#222530] rounded-xl p-3 space-y-1.5">
                <span className="text-[10px] font-semibold text-emerald-400 block">
                  Parcelamentos que encerram antes de {alvo.label}:
                </span>
                {alvo.compras.map((c, idx) => (
                  <div key={idx} className="flex justify-between text-[11px] text-zinc-300">
                    <span>{c.nome} ({c.banco} • {c.totalParcelas}x)</span>
                    <span className="font-semibold text-emerald-400 tabular-nums">
                      +R$ {formatMoney(c.valorMensal, hideValues)}/mês
                    </span>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      )}

      {/* Barra de Pesquisa de Compras no Cartão */}
      <div className="relative">
        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
        <input
          type="text"
          placeholder="Pesquisar compra, estabelecimento ou categoria..."
          value={busca}
          onChange={e => setBusca(e.target.value)}
          className="w-full bg-[#121318] border border-[#1f2128] rounded-xl pl-9 pr-4 py-2.5 text-xs text-zinc-100 outline-none focus:border-emerald-500/40"
        />
      </div>
      
      {Object.keys(cartoesPorBanco).length === 0 ? (
        <div className="bg-[#121318] border border-[#1f2128] rounded-2xl p-6 text-center">
          <p className="text-xs text-zinc-500">Nenhuma despesa de cartão localizada neste período.</p>
          <button onClick={onNovoGastoCartao} className="mt-3 bg-emerald-600 text-white px-4 py-2 rounded-xl text-xs font-semibold">
            + Lançar Compra no Cartão
          </button>
        </div>
      ) : (
        Object.keys(cartoesPorBanco).map(banco => {
          const primeiraFatura = cartoesPorBanco[banco].items[0] ? parseDataBR(cartoesPorBanco[banco].items[0].dados[5]) : null;
          const vencimentoStr = primeiraFatura ? formatDateToBR(primeiraFatura) : '--/--/----';
          const temPendente = cartoesPorBanco[banco].pendente > 0;
          
          return (
            <div key={banco} className="bg-[#121318] border border-[#1f2128] rounded-2xl overflow-hidden">
              <div className="bg-[#16181f] px-4 py-3.5 border-b border-[#1f2128] flex justify-between items-center">
                <div>
                  <h4 className="font-semibold text-zinc-100 text-sm">{banco}</h4>
                  <p className="text-[11px] text-zinc-500">Vencimento: {vencimentoStr}</p>
                </div>
                <div className="text-right flex items-center gap-3">
                  <div>
                    <p className="text-[10px] text-zinc-500">Total Fatura</p>
                    <p className="font-bold text-zinc-100 text-sm tabular-nums">R$ {formatMoney(cartoesPorBanco[banco].total, hideValues)}</p>
                  </div>
                  {temPendente && (
                    <button
                      onClick={() => onPagarFaturaBanco(cartoesPorBanco[banco].items, banco)}
                      className="bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-400 px-3 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1"
                    >
                      <CheckCheck size={14}/> Pagar
                    </button>
                  )}
                </div>
              </div>

              <div className="divide-y divide-[#1a1c24]">
                {cartoesPorBanco[banco].items.map((i, idx) => {
                  const isPago = safeString(i.dados[11]).toUpperCase() === 'PAGO';
                  const isFixo = safeString(i.dados[6]).toUpperCase() === 'FIXO';
                  const dCompraStr = cleanDateStr(i.dados[12]);
                  const autoSync = isAutoSync(i);

                  return (
                    <div key={idx} className={`p-4 flex justify-between items-center ${isPago ? 'opacity-60' : ''}`}>
                      <div className="flex gap-3 items-center">
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${isPago ? 'bg-emerald-500/10 text-emerald-400' : 'bg-[#181a20] text-zinc-300'}`}>
                          <CreditCard size={16}/>
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-xs font-semibold text-zinc-100">{i.dados[8]}</p>
                            {autoSync && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-violet-500/15 border border-violet-500/30 text-violet-300 font-semibold">
                                Auto
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-zinc-500">
                            {i.dados[9]} {dCompraStr ? `• ${dCompraStr}` : ''} {isFixo ? '• Recorrente' : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <p className={`text-xs font-semibold tabular-nums ${isPago ? 'text-zinc-500 line-through' : 'text-zinc-100'}`}>
                          R$ {formatMoney(parseCurrency(i.dados[7]), hideValues)}
                        </p>
                        <div className="flex gap-1">
                          <button
                            onClick={() => onPredefinirLugar({
                              linha: i.linha,
                              dados: i.dados,
                              termo: safeString(i.dados[8]).replace(/\s*\(\d+\/\d+\)\s*$/, ''),
                              nomeExibicao: safeString(i.dados[8]).replace(/\s*\(\d+\/\d+\)\s*$/, ''),
                              categoria: safeString(i.dados[9]) || 'Fastfood',
                              tipoLancamento: 'Padrao'
                            })}
                            className="p-1.5 bg-[#181a20] rounded-lg text-emerald-400 hover:bg-emerald-500/15"
                            title="Pré-definir este lugar para próximos gastos (Pix e Cartão)"
                          >
                            <Bookmark size={14}/>
                          </button>
                          <button onClick={() => onEdit(i)} className="p-1.5 bg-[#181a20] rounded-lg text-zinc-400 hover:text-white"><Edit size={14}/></button>
                          <button onClick={() => onDelete(i.linha)} className="p-1.5 bg-[#181a20] rounded-lg text-zinc-400 hover:text-rose-400"><Trash2 size={14}/></button>
                          <button onClick={() => onStatusChange(i, isPago ? 'Pendente' : 'Pago')} className={`p-1.5 rounded-lg ${isPago ? 'bg-emerald-500/15 text-emerald-400' : 'bg-[#181a20] text-zinc-400'}`}>
                            {isPago ? <CheckCircle size={14}/> : <RotateCcw size={14}/>}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })
      )}
    </div>
  );
}

// ==========================================
// CENTRAL DE NOTIFICAÇÕES (WEB PUSH NATIVO SUPABASE + ALERTAS)
// ==========================================
function NotificationsDrawer({
  notificacoes,
  notificacoesLog = [],
  pushStatus = {},
  hideValues,
  onClose,
  onNavigate,
  onAtivarWebPush,
  onTestarWebPush,
  onTestarPushSegundoPlano,
  onDispararAlertasPush
}) {
  const [pushBusy, setPushBusy] = useState(false);

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[250] flex justify-end">
      <div className="bg-[#121318] border-l border-[#1f2128] w-full max-w-md h-full flex flex-col p-5">
        <div className="flex justify-between items-center pb-4 border-b border-[#1f2128]">
          <div className="flex items-center gap-2">
            <Bell size={18} className="text-emerald-400" />
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">Central de Alertas & Push Nativo</h3>
              <p className="text-[10px] text-zinc-400">
                Supabase Automático (09h e 18h) • {pushStatus?.dispositivos_ativos || 0} aparelho(s) ativo(s)
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg bg-[#181a20] text-zinc-400"><X size={18}/></button>
        </div>

        <div className="space-y-2 my-3">
          <button
            disabled={pushBusy}
            onClick={async () => {
              setPushBusy(true);
              try { await onAtivarWebPush?.(true); } finally { setPushBusy(false); }
            }}
            className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white py-2.5 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Bell size={14}/> {pushBusy ? 'Sincronizando...' : 'Ativar / Renovar Push Neste Celular'}
          </button>
          {onTestarPushSegundoPlano && (
            <button
              disabled={pushBusy}
              onClick={async () => {
                setPushBusy(true);
                try { await onTestarPushSegundoPlano?.(); } finally { setPushBusy(false); }
              }}
              className="w-full bg-amber-500/15 hover:bg-amber-500/20 border border-amber-500/35 text-amber-300 py-2 px-3 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1.5"
            >
              <CalendarClock size={13}/> Testar Push com App Fechado (10s)
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              disabled={pushBusy}
              onClick={async () => {
                setPushBusy(true);
                try { await onTestarWebPush?.(); } finally { setPushBusy(false); }
              }}
              className="bg-[#181a20] hover:bg-zinc-800 border border-[#252830] text-zinc-200 py-2 px-3 rounded-xl text-[11px] font-medium flex items-center justify-center gap-1.5"
            >
              <Send size={12} className="text-emerald-400"/> Push Imediato
            </button>
            <button
              disabled={pushBusy}
              onClick={async () => {
                setPushBusy(true);
                try { await onDispararAlertasPush?.(); } finally { setPushBusy(false); }
              }}
              className="bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/30 text-emerald-400 py-2 px-3 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1.5"
            >
              <Zap size={12}/> Alertas Agora
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
          {notificacoes.length === 0 ? (
            <div className="text-center py-8 text-xs text-zinc-500">
              Nenhum vencimento próximo ou pendência em atraso.
            </div>
          ) : notificacoes.map(n => {
            const badge = n.diffDias < 0
              ? { txt: `Atrasado (${Math.abs(n.diffDias)}d)`, cls: 'bg-rose-500/15 text-rose-400 border-rose-500/30' }
              : (n.diffDias === 0
                ? { txt: 'Vence Hoje', cls: 'bg-amber-500/15 text-amber-400 border-amber-500/30' }
                : { txt: `Em ${n.diffDias} dia(s)`, cls: 'bg-zinc-800 text-zinc-300 border-zinc-700' });

            return (
              <div
                key={n.id}
                onClick={() => onNavigate(n)}
                className="p-3.5 rounded-xl bg-[#16181f] border border-[#222530] hover:border-zinc-600 cursor-pointer transition-all flex justify-between items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-medium text-zinc-400">{n.categoria}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded border font-semibold ${badge.cls}`}>{badge.txt}</span>
                  </div>
                  <p className="text-xs font-semibold text-zinc-100 mt-1">{n.titulo}</p>
                  <p className="text-[11px] text-zinc-500">{n.subtitulo}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold text-zinc-100 tabular-nums">R$ {formatMoney(n.valor, hideValues)}</p>
                  <span className="text-[10px] text-emerald-400">Abrir →</span>
                </div>
              </div>
            );
          })}

          {notificacoesLog.length > 0 && (
            <div className="pt-3 border-t border-[#1f2128] space-y-2">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500 block">
                Últimos Eventos do Servidor (Push / Gmail / Open Finance)
              </span>
              {notificacoesLog.slice(0, 6).map((log) => (
                <div key={log.id} className="p-2.5 rounded-xl bg-[#16181f] border border-[#1f2128] text-[11px]">
                  <div className="flex justify-between items-center">
                    <span className="font-semibold text-zinc-200">{log.titulo}</span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400 uppercase">{log.canal}</span>
                  </div>
                  <p className="text-[10px] text-zinc-400 mt-0.5 line-clamp-2">{log.mensagem}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ==========================================
// MODAIS DE APOIO (PIN, META, ABATIMENTO, ROLAGEM E LANÇAMENTOS)
// ==========================================
function PinConfigModal({ savedPin, onClose, onSavePin, onLockNow }) {
  const [novoPin, setNovoPin] = useState(savedPin || '');
  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[260] flex items-center justify-center p-4">
      <div className="bg-[#121318] border border-[#1f2128] rounded-2xl p-6 w-full max-w-xs">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-sm font-semibold text-zinc-100 flex items-center gap-2"><ShieldCheck size={17} className="text-emerald-400"/> Segurança por PIN</h3>
          <button onClick={onClose} className="text-zinc-500"><X size={18}/></button>
        </div>
        <p className="text-xs text-zinc-400 mb-4">Configure uma senha numérica de 4 dígitos para solicitar ao abrir o aplicativo.</p>
        <input
          type="password"
          maxLength={4}
          placeholder="PIN de 4 dígitos"
          value={novoPin}
          onChange={e => setNovoPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
          className="w-full bg-[#181a20] border border-[#272a34] rounded-xl p-3 text-center text-lg tracking-widest font-bold text-white mb-4 outline-none"
        />
        <div className="space-y-2">
          <button
            onClick={() => { if (novoPin.length === 4) onSavePin(novoPin); }}
            disabled={novoPin.length !== 4}
            className="w-full py-3 rounded-xl bg-emerald-600 disabled:opacity-40 text-white text-xs font-semibold"
          >
            Salvar PIN de 4 dígitos
          </button>
          {savedPin && (
            <div className="flex gap-2">
              <button onClick={onLockNow} className="flex-1 py-2.5 rounded-xl bg-[#181a20] text-zinc-200 text-xs font-medium">Bloquear Agora</button>
              <button onClick={() => onSavePin('')} className="flex-1 py-2.5 rounded-xl bg-rose-500/15 text-rose-400 text-xs font-medium">Remover PIN</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function MetaPatrimonioModal({ metaAtual, onClose, onSaveMeta }) {
  const [val, setVal] = useState(metaAtual);
  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-[260] flex items-center justify-center p-4">
      <div className="bg-[#121318] border border-[#1f2128] rounded-2xl p-6 w-full max-w-xs">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-sm font-semibold text-zinc-100">Meta de Patrimônio Global</h3>
          <button onClick={onClose} className="text-zinc-500"><X size={18}/></button>
        </div>
        <input
          type="number"
          step="any"
          value={val}
          onChange={e => setVal(e.target.value)}
          className="w-full bg-[#181a20] border border-[#272a34] rounded-xl p-3 text-sm font-semibold text-white mb-4 outline-none"
        />
        <button onClick={() => onSaveMeta(parseCurrency(val) || 100000)} className="w-full py-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold">
          Atualizar Meta
        </button>
      </div>
    </div>
  );
}

function AbaterAparteModal({ item, onClose, onSave }) {
  const valorAtual = parseCurrency(item.dados[7]);
  const [valorPago, setValorPago] = useState('');
  const motivo = getDescricaoAparte(item);

  const confirmar = (e) => {
    e.preventDefault();
    const pago = parseCurrency(valorPago);
    if (pago <= 0) return;

    const restante = Math.max(0, Number((valorAtual - pago).toFixed(2)));
    const novoStatus = restante <= 0 ? 'Concluído' : 'Pendente';
    const novoValor = restante <= 0 ? valorAtual : restante;

    const payload = [item.dados[5], item.dados[6], novoValor, item.dados[8], novoStatus, 0, item.dados[11]];
    onSave(payload, 'bdDevedores', item.linha);
  };

  return (
    <form onSubmit={confirmar}>
      <h3 className="text-center text-base font-semibold text-white mb-1">Abatimento Parcial (Dívida 0%)</h3>
      <p className="text-center text-xs text-zinc-400 mb-4">{item.dados[6]} • {motivo}</p>
      <div className="bg-[#181a20] p-3 rounded-xl border border-[#252830] mb-4 text-center">
        <span className="text-[10px] text-zinc-400 block">Saldo Devedor Atual</span>
        <span className="text-base font-bold text-zinc-100 tabular-nums">R$ {valorAtual.toFixed(2)}</span>
      </div>
      <input
        type="number"
        step="any"
        placeholder="Valor recebido agora (R$)"
        value={valorPago}
        onChange={e => setValorPago(e.target.value)}
        className="w-full bg-[#181a20] border border-[#272a34] rounded-xl p-3.5 text-white mb-4 font-semibold text-xs outline-none"
        required
      />
      <div className="flex gap-2.5">
        <button type="button" onClick={onClose} className="flex-1 py-3 rounded-xl bg-[#181a20] text-zinc-300 font-medium text-xs">Cancelar</button>
        <button type="submit" className="flex-1 py-3 rounded-xl bg-emerald-600 text-white font-semibold text-xs">Confirmar</button>
      </div>
    </form>
  );
}

function RolagemModal({ item, totalAtual, onClose, onSave }) {
  const hoje = new Date().toISOString().split('T')[0];
  const [dataNovaVenc, setDataNovaVenc] = useState(hoje);
  const [valorParcial, setValorParcial] = useState('');
  const vO = parseCurrency(item.dados[7]);
  const jurosAcumulados = Math.max(0, totalAtual - vO);
  const jurosM = parseCurrency(item.dados[10]);
  
  const executar = async (tipo) => {
    const dHojeBR = hoje.split('-').reverse().join('/');
    const vencNovoBR = dataNovaVenc.split('-').reverse().join('/');

    if (tipo === 'capitalizar') {
      const payload = [dHojeBR, item.dados[6], Number(totalAtual.toFixed(2)), vencNovoBR, "Pendente", jurosM, "Capitalizado"];
      await onSave(payload, 'bdDevedores', item.linha);
    } else if (tipo === 'juros') {
      const pDivida = [dHojeBR, item.dados[6], vO, vencNovoBR, "Pendente", jurosM, "Juros Pagos"];
      await onSave(pDivida, 'bdDevedores', item.linha);
      const pRenda = [dHojeBR, 0, 0, 0, 0, 0, Number(jurosAcumulados.toFixed(2)), `Lucro (Juros) rec. de ${item.dados[6]}`];
      await onSave(pRenda, 'bdRendas', null, true); 
    } else if (tipo === 'parcial') {
      const pago = parseCurrency(valorParcial);
      if (pago <= 0) return;
      const novoPrincipal = Math.max(0, Number((totalAtual - pago).toFixed(2)));
      const statusNovo = novoPrincipal <= 0 ? "Concluído" : "Pendente";
      const pDivida = [dHojeBR, item.dados[6], novoPrincipal, vencNovoBR, statusNovo, jurosM, "Abatimento Parcial"];
      await onSave(pDivida, 'bdDevedores', item.linha);

      const lucroRealizado = Math.min(pago, jurosAcumulados);
      if (lucroRealizado > 0) {
        const pRenda = [dHojeBR, 0, 0, 0, 0, 0, Number(lucroRealizado.toFixed(2)), `Juros parcial rec. de ${item.dados[6]}`];
        await onSave(pRenda, 'bdRendas', null, true);
      }
    }
  };

  return (
    <>
      <h3 className="text-center text-base font-semibold text-white mb-1">Renegociação de Contrato</h3>
      <p className="text-center text-xs text-zinc-400 mb-3">Defina o novo vencimento e a modalidade:</p>
      <input type="date" value={dataNovaVenc} onChange={e => setDataNovaVenc(e.target.value)} className="w-full bg-[#181a20] border border-[#272a34] rounded-xl p-3 text-white mb-4 font-medium text-xs" />
      <div className="flex flex-col gap-2">
        <button onClick={() => executar('juros')} className="w-full p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-semibold text-xs flex flex-col items-center">
          <span>Receber R$ {jurosAcumulados.toFixed(2)} (Apenas Juros)</span>
          <span className="text-[10px] text-zinc-400 font-normal mt-0.5">Lança lucro no caixa e mantém principal de R$ {vO.toFixed(2)}</span>
        </button>
        <button onClick={() => executar('capitalizar')} className="w-full p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 font-semibold text-xs flex flex-col items-center">
          <span>Capitalizar Tudo para R$ {totalAtual.toFixed(2)}</span>
          <span className="text-[10px] text-zinc-400 font-normal mt-0.5">Incorpora os juros ao valor principal</span>
        </button>

        <div className="border-t border-[#1f2128] pt-3 mt-1">
          <p className="text-[11px] text-zinc-400 mb-2">Abater valor parcial específico:</p>
          <div className="flex gap-2">
            <input
              type="number"
              step="any"
              placeholder="Valor pago R$"
              value={valorParcial}
              onChange={e => setValorParcial(e.target.value)}
              className="flex-1 bg-[#181a20] border border-[#272a34] rounded-xl px-3 py-2 text-white text-xs"
            />
            <button type="button" onClick={() => executar('parcial')} className="bg-emerald-600 text-white px-4 py-2 rounded-xl text-xs font-semibold">
              Abater
            </button>
          </div>
        </div>

        <button onClick={onClose} className="w-full py-2 text-zinc-500 font-medium text-xs mt-1">Cancelar</button>
      </div>
    </>
  );
}

// ==========================================
// MODAL DE LANÇAMENTOS (TRANSAÇÕES BANCÁRIAS)
// ==========================================
function LancamentoModal({
  tipo, setTipo, onClose, onSave, onSaveLote, meusBancos, infoBancos, cdiMensal,
  editItem, resgateAtivoTipo, devedorPreSelecionado, subtipoContaPre, nomesClientes, setCustomDialog,
  regrasLugares = [], dividasFuturas = [], onSaveRegraRapida, onAbrirComprovante
}) {
  const hojeISO = new Date().toISOString().split('T')[0];
  const bancoInicial = meusBancos[0] || 'Dinheiro';

  const [formData, setFormData] = useState({
    data: hojeISO,
    dataVenc: calcularDataFaturaSugerida(hojeISO, bancoInicial, infoBancos),
    banco: bancoInicial,
    contaDestino: bancoInicial,
    statusConta: 'Pendente',
    dividaId: '',
    ativoTipo: resgateAtivoTipo || 'Ação',
    subTipo: 'CDB',
    subTipoConta: subtipoContaPre || 'Conta Fixa',
    nome: devedorPreSelecionado || '',
    motivoAparte: '',
    afetaCaixaAparte: false,
    temVencimentoAparte: false,
    valor: '',
    juros: '',
    he50: '',
    he100: '',
    dsr: '',
    adNoturno: '',
    outros: '',
    descontos: '',
    isFixo: false,
    parcelas: 1,
    mesesRepetirConta: 1,
    categoria: '',
    salvarRegraLugar: false
  });
  
  useEffect(() => {
    if (devedorPreSelecionado && !editItem) {
      setFormData(p => ({ ...p, nome: devedorPreSelecionado }));
    }
  }, [devedorPreSelecionado, editItem]);

  useEffect(() => {
    if (subtipoContaPre && !editItem && tipo === 'conta_fixa') {
      const catSugerida = (subtipoContaPre === 'Juros de Obra' || subtipoContaPre === 'Parcela Imóvel') ? 'Imóvel / Obra' : 'Contas Fixas';
      const descSugerida = subtipoContaPre === 'Juros de Obra' ? 'Juros de Obra Apartamento' : (subtipoContaPre === 'Parcela Imóvel' ? 'Parcela Apartamento' : '');
      setFormData(p => ({ ...p, subTipoConta: subtipoContaPre, categoria: catSugerida, nome: p.nome || descSugerida }));
    }
  }, [subtipoContaPre, editItem, tipo]);

  useEffect(() => {
    if (editItem) {
      const d = editItem.dados;
      const toInp = (s) => parseDataBR(s) ? formatDateToISO(parseDataBR(s)) : '';
      if (tipo === 'devedor') {
        setFormData(p => ({ ...p, data: toInp(d[5]), nome: d[6], valor: parseCurrency(d[7]), dataVenc: toInp(d[8]), juros: parseCurrency(d[10]) }));
      } else if (tipo === 'divida_aparte') {
        const vencISO = toInp(d[8]);
        setFormData(p => ({
          ...p,
          data: toInp(d[5]) || hojeISO,
          nome: d[6],
          valor: parseCurrency(d[7]),
          dataVenc: vencISO || hojeISO,
          temVencimentoAparte: Boolean(vencISO),
          motivoAparte: getDescricaoAparte(editItem),
          afetaCaixaAparte: isAparteComCaixa(editItem)
        }));
      } else if (tipo === 'conta_fixa') {
        setFormData(p => ({
          ...p,
          dataVenc: toInp(d[5]) || hojeISO,
          subTipoConta: d[6] || 'Conta Fixa',
          valor: parseCurrency(d[7]),
          nome: d[8],
          categoria: d[9] || 'Contas Fixas',
          banco: d[10] || 'Boleto / Débito',
          statusConta: d[11] || 'Pendente',
          dividaId: editItem.divida_id || '',
          data: toInp(d[12] || d[5]) || hojeISO
        }));
      } else if (tipo === 'cartao') {
        setFormData(p => ({
          ...p,
          dataVenc: toInp(d[5]),
          isFixo: safeString(d[6]).toUpperCase() === 'FIXO',
          valor: parseCurrency(d[7]),
          nome: d[8],
          categoria: d[9],
          banco: d[10],
          data: toInp(d[12] || "")
        }));
      } else if (tipo === 'salario') {
        setFormData(p => ({
          ...p,
          data: toInp(d[5]),
          valor: parseCurrency(d[6]),
          he50: parseCurrency(d[7]),
          he100: parseCurrency(d[8]),
          dsr: '',
          adNoturno: '',
          outros: parseCurrency(d[9]),
          descontos: parseCurrency(d[10]),
          nome: safeString(d[12]),
          contaDestino: editItem.conta_destino || bancoInicial
        }));
      } else if (tipo === 'ativo') {
        const isFixa = d[10] ? ['CDB', 'CDI', 'TESOURO', 'LCI', 'LCA'].some(k => safeString(d[10]).toUpperCase().includes(k)) : true;
        setFormData(p => ({
          ...p,
          data: toInp(d[5]),
          dataVenc: toInp(d[6]),
          nome: d[7] || d[0],
          valor: parseCurrency(d[8] || d[2]),
          juros: parseCurrency(d[9] || d[3]),
          ativoTipo: isFixa ? 'Renda Fixa' : (d[9] || 'Ação'),
          subTipo: d[10] || 'CDB'
        }));
      } else if (tipo === 'resgate') {
        const tipoAlvo = resgateAtivoTipo || formData.ativoTipo;
        const isFixa = tipoAlvo === 'Renda Fixa';
        let valorDisponivel = parseCurrency(editItem.dados[6]);
        if (isFixa) {
          const calc = calcFixa(parseCurrency(editItem.dados[8]), parseCurrency(editItem.dados[9]), parseDataBR(editItem.dados[5]), editItem.dados[10] || 'CDB', cdiMensal);
          valorDisponivel = Number(calc.liquido.toFixed(2));
        }
        setFormData(p => ({
          ...p,
          ativoTipo: tipoAlvo,
          nome: isFixa ? editItem.dados[7] : editItem.dados[0],
          valor: valorDisponivel,
          juros: isFixa ? '' : parseCurrency(editItem.dados[2]),
          data: hojeISO
        }));
      }
    }
  }, [editItem, tipo, resgateAtivoTipo]);

  const handleBancoOuDataCompraChange = (novoBanco, novaDataCompra) => {
    const atualiza = { banco: novoBanco, data: novaDataCompra };
    if (!editItem) {
      atualiza.dataVenc = calcularDataFaturaSugerida(novaDataCompra, novoBanco, infoBancos);
    }
    setFormData(p => ({ ...p, ...atualiza }));
  };

  const inputClass = "w-full bg-[#181a20] border border-[#272a34] rounded-xl p-3.5 text-zinc-100 focus:border-emerald-500/50 outline-none text-xs font-medium";

  const tituloModal = () => {
    if (tipo === 'conta_fixa') return editItem ? 'Editar Compromisso Fixo' : 'Nova Conta Fixa / Imóvel';
    if (tipo === 'divida_aparte') return editItem ? 'Editar Dívida à Parte' : 'Nova Dívida à Parte (0%)';
    if (editItem) return tipo === 'resgate' ? 'Resgatar / Vender Posição' : 'Editar Registro';
    return 'Nova Transação';
  };

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-[100] flex items-end md:items-center justify-center p-3">
      <div className="bg-[#121318] w-full max-w-md rounded-2xl border border-[#1f2128] p-6 shadow-2xl overflow-y-auto max-h-[90vh] animate-modal-in">
        <div className="flex justify-between items-center mb-5 pb-3 border-b border-[#1f2128]">
          <h3 className="font-semibold text-sm text-zinc-100">{tituloModal()}</h3>
          <button onClick={onClose} className="p-2 bg-[#181a20] rounded-lg text-zinc-400 hover:text-white"><X size={18}/></button>
        </div>

        {tipo === 'escolha' ? (
          <div className="grid grid-cols-2 gap-2.5">
            {onAbrirComprovante && (
              <ChoiceBtn onClick={onAbrirComprovante} icon={<Camera size={22} className="text-emerald-400"/>} label="Ler Comprovante" sub="Print Pix, PDF ou Gmail" />
            )}
            <ChoiceBtn onClick={() => setTipo('conta_fixa')} icon={<Building2 size={22} className="text-emerald-400"/>} label="Conta Fixa / Imóvel" sub="Juros obra, parcela, boleto" />
            <ChoiceBtn onClick={() => setTipo('cartao')} icon={<CreditCard size={22} className="text-blue-400"/>} label="Compra no Cartão" sub="À vista ou parcelado" />
            <ChoiceBtn onClick={() => setTipo('salario')} icon={<Banknote size={22} className="text-emerald-400"/>} label="Salário / Receita" sub="Entradas na conta" />
            <ChoiceBtn onClick={() => setTipo('ativo')} icon={<TrendingUp size={22} className="text-violet-400"/>} label="Investimento" sub="Ações, FIIs, Cripto, CDB" />
            <ChoiceBtn onClick={() => setTipo('devedor')} icon={<Users size={22} className="text-amber-400"/>} label="Contrato c/ Juros" sub="Empréstimo remunerado" />
            <ChoiceBtn onClick={() => setTipo('divida_aparte')} icon={<Bookmark size={22} className="text-teal-400"/>} label="Dívida à Parte (0%)" sub="Empréstimo sem juros" />
            <ChoiceBtn onClick={() => setTipo('provento')} icon={<Coins size={22} className="text-amber-300"/>} label="Provento / Div." sub="Dividendos recebidos" />
          </div>
        ) : (
          <form className="space-y-3.5" onSubmit={(e) => {
            e.preventDefault();
            const dBR = formData.data ? formData.data.split('-').reverse().join('/') : "";
            const vBR = formData.dataVenc ? formData.dataVenc.split('-').reverse().join('/') : "";
            let p = [];
            let aba = "";

            if ((tipo === 'conta_fixa' || tipo === 'cartao') && formData.salvarRegraLugar && onSaveRegraRapida && formData.nome.trim()) {
              onSaveRegraRapida({
                id: `reg_${Date.now()}`,
                termo: formData.nome.toLowerCase().trim(),
                nomeExibicao: formData.nome.trim(),
                categoria: safeString(formData.categoria) || (tipo === 'conta_fixa' ? 'Contas Fixas' : 'Fastfood'),
                tipoLancamento:
                  tipo === 'conta_fixa' &&
                  (formData.subTipoConta === 'Parcela Imóvel' || formData.subTipoConta === 'Juros de Obra' || formData.subTipoConta === 'Conta Fixa')
                    ? formData.subTipoConta
                    : 'Padrao'
              });
            }

            if (tipo === 'conta_fixa') {
              aba = 'bdLancamentos';
              const valorConta = parseCurrency(formData.valor);
              const cat = safeString(formData.categoria) || (formData.subTipoConta.includes('Obra') || formData.subTipoConta.includes('Imóvel') ? 'Imóvel / Obra' : 'Contas Fixas');
              const meio = formData.banco || (formData.subTipoConta === 'Pix / Débito' ? 'Pix / Conta' : 'Boleto / Débito');
              const statusInicial = editItem ? (formData.statusConta || editItem?.dados[11] || 'Pendente') : (formData.subTipoConta === 'Pix / Débito' ? 'Pago' : 'Pendente');
              const qtdMeses = !editItem ? Math.max(1, parseInt(formData.mesesRepetirConta) || 1) : 1;

              if (qtdMeses > 1) {
                const dBase = parseDataBR(formData.dataVenc) || new Date();
                const lotes = [];
                for (let idx = 0; idx < qtdMeses; idx++) {
                  const dMes = new Date(dBase.getFullYear(), dBase.getMonth() + idx, dBase.getDate());
                  const vMesBR = formatDateToBR(dMes);
                  lotes.push([
                    vMesBR,
                    formData.subTipoConta,
                    valorConta,
                    `${formData.nome} (${idx + 1}/${qtdMeses})`,
                    cat,
                    meio,
                    "Pendente",
                    vMesBR
                  ]);
                }
                onSaveLote(lotes, aba, `${qtdMeses} meses de ${formData.nome} agendados.`, formData.dividaId ? { divida_id: formData.dividaId } : {});
                return;
              }

              p = [vBR, formData.subTipoConta, valorConta, formData.nome, cat, meio, statusInicial, dBR || vBR];
              onSave(p, aba, editItem?.linha, false, { divida_id: formData.dividaId || null });
              return;
            } else if (tipo === 'devedor') {
              aba = 'bdDevedores';
              p = [dBR, formData.nome.trim(), parseCurrency(formData.valor), vBR, editItem?.dados[9] || "Pendente", parseCurrency(formData.juros), "App"];
            } else if (tipo === 'divida_aparte') {
              aba = 'bdDevedores';
              const tagPrefix = formData.afetaCaixaAparte ? '[APARTE_CAIXA]' : '[APARTE]';
              const descLimpa = safeString(formData.motivoAparte) || 'Empréstimo sem juros';
              const vencFinal = formData.temVencimentoAparte ? vBR : '';
              p = [dBR, formData.nome.trim(), parseCurrency(formData.valor), vencFinal, editItem?.dados[9] || "Pendente", 0, `${tagPrefix} ${descLimpa}`];
            } else if (tipo === 'cartao') {
              aba = 'bdLancamentos';
              const qtdParcelas = !editItem ? Math.max(1, parseInt(formData.parcelas) || 1) : 1;
              const valorTotal = parseCurrency(formData.valor);

              if (qtdParcelas > 1) {
                const valorParcela = Number((valorTotal / qtdParcelas).toFixed(2));
                const dBaseFatura = parseDataBR(formData.dataVenc) || new Date();
                const lotes = [];

                for (let idx = 0; idx < qtdParcelas; idx++) {
                  const dParcela = new Date(dBaseFatura.getFullYear(), dBaseFatura.getMonth() + idx, dBaseFatura.getDate());
                  const vParcelaBR = formatDateToBR(dParcela);
                  lotes.push([
                    vParcelaBR,
                    "Parcelado",
                    valorParcela,
                    `${formData.nome} (${idx + 1}/${qtdParcelas})`,
                    formData.categoria,
                    formData.banco,
                    "Pendente",
                    dBR
                  ]);
                }
                onSaveLote(lotes, aba);
                return;
              }

              p = [vBR, formData.isFixo ? "Fixo" : "Avulso", valorTotal, formData.nome, formData.categoria, formData.banco, editItem?.dados[11] || "Pendente", dBR];
            } else if (tipo === 'ativo') { 
              if (formData.ativoTipo === 'Renda Fixa') {
                aba = 'DB_Investimentos_Fixos';
                p = [dBR, vBR, formData.nome, parseCurrency(formData.valor), parseCurrency(formData.juros), formData.subTipo, "", ""];
              } else {
                aba = 'DB_Historico_Ordens';
                p = [dBR, formData.nome.toUpperCase().trim(), "COMPRA", parseCurrency(formData.valor), parseCurrency(formData.juros), formData.ativoTipo, ""];
              }
            } else if (tipo === 'provento') {
              aba = 'DB_Historico_Ordens';
              p = [dBR, formData.nome.toUpperCase().trim(), "PROVENTO", 1, parseCurrency(formData.valor), formData.ativoTipo, ""];
            } else if (tipo === 'salario') {
              aba = 'bdRendas';
              const b = parseCurrency(formData.valor);
              const h5 = parseCurrency(formData.he50);
              const h1 = parseCurrency(formData.he100);
              const dsr = parseCurrency(formData.dsr);
              const adN = parseCurrency(formData.adNoturno);
              const out = parseCurrency(formData.outros);
              const d = parseCurrency(formData.descontos);
              const desc = safeString(formData.nome);
              p = [dBR, b, h5, h1, dsr + adN + out, d, b + h5 + h1 + (dsr + adN + out) - d, desc, formData.contaDestino || ''];
            } else if (tipo === 'resgate') {
              if (formData.ativoTipo === 'Renda Fixa') {
                const resgateVal = parseCurrency(formData.valor);
                const principalOriginal = parseCurrency(editItem.dados[8]);
                const calcAtual = calcFixa(principalOriginal, parseCurrency(editItem.dados[9]), parseDataBR(editItem.dados[5]), editItem.dados[10] || 'CDB', cdiMensal);
                
                onSave([dBR, formData.nome, "RESGATE", 1, resgateVal, "Renda Fixa", ""], 'DB_Historico_Ordens', null, true);
                
                const proporcaoRestante = calcAtual.liquido > 0 ? Math.max(0, 1 - (resgateVal / calcAtual.liquido)) : 0;
                const novoPrincipal = Number((principalOriginal * proporcaoRestante).toFixed(2));

                if (novoPrincipal > 1) {
                  p = [editItem.dados[5], editItem.dados[6], editItem.dados[7], novoPrincipal, editItem.dados[9], editItem.dados[10], "", ""];
                  aba = 'DB_Investimentos_Fixos';
                } else {
                  onClose();
                  setCustomDialog({ type: 'delete', aba: 'DB_Investimentos_Fixos', linha: editItem.linha, message: 'O valor resgatado encerra o saldo do título. Deseja removê-lo da carteira?' });
                  return;
                }
              } else {
                const qtdVendida = parseCurrency(formData.juros);
                const valRecebido = parseCurrency(formData.valor);
                const precoVenda = valRecebido / (qtdVendida || 1);
                aba = 'DB_Historico_Ordens';
                p = [dBR, formData.nome.toUpperCase().trim(), "VENDA", qtdVendida, precoVenda, formData.ativoTipo, ""];
              }
            }
            onSave(p, aba, editItem?.linha);
          }}>
            {tipo === 'conta_fixa' ? (
              /* FORMULÁRIO DE CONTAS FIXAS, JUROS DE OBRA, PARCELA DO APARTAMENTO E PIX */
              <>
                <div className="grid grid-cols-2 gap-1.5 bg-[#0d0e13] p-1.5 rounded-xl border border-[#1f2128]">
                  {[
                    { id: 'Juros de Obra', label: 'Juros de Obra' },
                    { id: 'Parcela Imóvel', label: 'Parcela Apto' },
                    { id: 'Conta Fixa', label: 'Conta Fixa / Boleto' },
                    { id: 'Pix / Débito', label: 'Pix / Débito à Vista' }
                  ].map(t => (
                    <button
                      type="button"
                      key={t.id}
                      onClick={() => {
                        const catAuto = (t.id === 'Juros de Obra' || t.id === 'Parcela Imóvel') ? 'Imóvel / Obra' : 'Contas Fixas';
                        const descAuto = t.id === 'Juros de Obra' ? 'Juros de Obra Apartamento' : (t.id === 'Parcela Imóvel' ? 'Parcela Apartamento' : '');
                        setFormData(p => ({ ...p, subTipoConta: t.id, categoria: catAuto, nome: descAuto || p.nome }));
                      }}
                      className={`py-2 px-2 rounded-lg text-[11px] font-semibold transition-all ${formData.subTipoConta === t.id ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:bg-zinc-800/60'}`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  placeholder="Descrição ou Razão Social (ex: Parcela Apto, Juros de Obra, Energia)"
                  value={formData.nome}
                  className={inputClass}
                  onChange={e => {
                    const txt = e.target.value;
                    const regraHit = aplicarRegraLugarNoTexto(txt, regrasLugares);
                    const catDetectada = detectarCategoriaAuto(txt, regrasLugares);
                    setFormData(p => ({
                      ...p,
                      nome: txt,
                      categoria: (regraHit?.categoria || catDetectada) || p.categoria,
                      subTipoConta:
                        regraHit?.tipoLancamento && regraHit.tipoLancamento !== 'Padrao'
                          ? regraHit.tipoLancamento
                          : p.subTipoConta
                    }));
                  }}
                  required
                />

                <div className="grid grid-cols-2 gap-3">
                  <input type="number" step="any" placeholder="Valor R$ *" value={formData.valor} className={inputClass} onChange={e => setFormData({...formData, valor: e.target.value})} required />
                  <input type="text" placeholder="Categoria (ex: Imóvel / Obra)" value={formData.categoria} className={inputClass} onChange={e => setFormData({...formData, categoria: e.target.value})} required />
                </div>

                <button
                  type="button"
                  onClick={() => setFormData(p => ({ ...p, salvarRegraLugar: !p.salvarRegraLugar }))}
                  className={`w-full py-2.5 px-3 rounded-xl font-medium text-xs border transition-all flex items-center justify-center gap-1.5 ${formData.salvarRegraLugar ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400' : 'bg-[#0d0e13] border-[#1f2128] text-zinc-400'}`}
                >
                  <Bookmark size={13} />
                  {formData.salvarRegraLugar
                    ? '✓ Lugar será salvo como regra fixa para próximas vezes'
                    : 'Pré-salvar este lugar/razão social para próximos gastos?'}
                </button>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] text-zinc-400 block mb-1">Conta / Meio de Pagamento</label>
                    <select value={formData.banco} onChange={e => setFormData({ ...formData, banco: e.target.value })} className={inputClass}>
                      <option value="Boleto / Débito" className="bg-zinc-900">Boleto / Débito</option>
                      <option value="Pix / Conta" className="bg-zinc-900">Pix / Conta</option>
                      {meusBancos.map((b, i) => <option key={i} value={b} className="bg-zinc-900">{b}</option>)}
                    </select>
                  </div>
                  {editItem ? (
                    <div>
                      <label className="text-[10px] text-zinc-400 block mb-1">Status do Pagamento</label>
                      <select value={formData.statusConta} onChange={e => setFormData({ ...formData, statusConta: e.target.value })} className={inputClass}>
                        <option value="Pendente" className="bg-zinc-900">Pendente</option>
                        <option value="Pago" className="bg-zinc-900">Pago</option>
                      </select>
                    </div>
                  ) : (
                    <div className="bg-[#0d0e13] p-3 rounded-xl border border-[#1f2128]">
                      <span className="text-[10px] font-medium text-zinc-400 mb-1 block">Repetir nos próximos</span>
                      <select
                        value={formData.mesesRepetirConta}
                        onChange={e => setFormData({...formData, mesesRepetirConta: Number(e.target.value)})}
                        className="w-full bg-transparent text-xs font-semibold text-emerald-400 outline-none"
                      >
                        {[1,2,3,6,12,18,24,36].map(m => (
                          <option key={m} value={m} className="bg-zinc-900 text-white">{m === 1 ? 'Apenas este mês' : `${m} meses seguidos`}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {dividasFuturas.length > 0 && (
                  <div>
                    <label className="text-[10px] text-zinc-400 block mb-1">Vincular a Contrato / Financiamento (opcional)</label>
                    <select value={formData.dividaId} onChange={e => setFormData({ ...formData, dividaId: e.target.value })} className={inputClass}>
                      <option value="" className="bg-zinc-900">Sem vínculo específico</option>
                      {dividasFuturas.map(df => (
                        <option key={df.id} value={df.id} className="bg-zinc-900">{df.nome}</option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="bg-[#0d0e13] p-3 rounded-xl border border-[#1f2128]">
                  <span className="text-[10px] font-medium text-zinc-400 mb-1 block">Data de Vencimento *</span>
                  <input type="date" value={formData.dataVenc} className="w-full bg-transparent text-xs font-semibold text-zinc-100 outline-none" onChange={e => setFormData({...formData, dataVenc: e.target.value})} required />
                </div>
              </>
            ) : tipo === 'salario' ? (
              <>
                <input type="text" placeholder="Descrição (ex: Salário Mensal, Adiantamento, PLR)" value={formData.nome} className={inputClass} onChange={e => setFormData({...formData, nome: e.target.value})} />
                <input type="number" step="any" placeholder="Salário Base R$ *" value={formData.valor} className={inputClass} onChange={e => setFormData({...formData, valor: e.target.value})} required />
                <div className="grid grid-cols-2 gap-3">
                  <input type="number" step="any" placeholder="Horas Extras 50%" value={formData.he50} className={inputClass} onChange={e => setFormData({...formData, he50: e.target.value})} />
                  <input type="number" step="any" placeholder="Horas Extras 100%" value={formData.he100} className={inputClass} onChange={e => setFormData({...formData, he100: e.target.value})} />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input type="number" step="any" placeholder="DSR" value={formData.dsr} className={inputClass} onChange={e => setFormData({...formData, dsr: e.target.value})} />
                  <input type="number" step="any" placeholder="Ad. Noturno" value={formData.adNoturno} className={inputClass} onChange={e => setFormData({...formData, adNoturno: e.target.value})} />
                  <input type="number" step="any" placeholder="Outros" value={formData.outros} className={inputClass} onChange={e => setFormData({...formData, outros: e.target.value})} />
                </div>
                <input type="number" step="any" placeholder="Descontos R$" value={formData.descontos} className={`${inputClass} text-rose-400`} onChange={e => setFormData({...formData, descontos: e.target.value})} />
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-[#0d0e13] p-3 rounded-xl border border-[#1f2128]">
                    <span className="text-[10px] font-medium text-zinc-400 mb-1 block">Data do Crédito</span>
                    <input type="date" value={formData.data} className="w-full bg-transparent text-xs font-semibold text-zinc-100 outline-none" onChange={e => setFormData({...formData, data: e.target.value})} required />
                  </div>
                  <div className="bg-[#0d0e13] p-3 rounded-xl border border-[#1f2128]">
                    <span className="text-[10px] font-medium text-zinc-400 mb-1 block">Conta Destino (Credita Saldo)</span>
                    <select value={formData.contaDestino} onChange={e => setFormData({ ...formData, contaDestino: e.target.value })} className="w-full bg-transparent text-xs font-semibold text-emerald-400 outline-none">
                      <option value="" className="bg-zinc-900">Não creditar</option>
                      {meusBancos.map((b, i) => <option key={i} value={b} className="bg-zinc-900">{b}</option>)}
                    </select>
                  </div>
                </div>
              </>
            ) : tipo === 'cartao' ? (
              <>
                <input
                  type="text"
                  placeholder="Estabelecimento ou Razão Social"
                  value={formData.nome}
                  className={inputClass}
                  onChange={e => {
                    const txt = e.target.value;
                    const regraHit = aplicarRegraLugarNoTexto(txt, regrasLugares);
                    const catDetectada = detectarCategoriaAuto(txt, regrasLugares);
                    setFormData(p => ({ ...p, nome: txt, categoria: (regraHit?.categoria || catDetectada) || p.categoria }));
                  }}
                  required
                />
                <div className="grid grid-cols-2 gap-3">
                  <input type="number" step="any" placeholder="Valor Total R$" value={formData.valor} className={inputClass} onChange={e => setFormData({...formData, valor: e.target.value})} required />
                  <input type="text" placeholder="Categoria (ex: Fastfood)" value={formData.categoria} className={inputClass} onChange={e => setFormData({...formData, categoria: e.target.value})} required />
                </div>

                <button
                  type="button"
                  onClick={() => setFormData(p => ({ ...p, salvarRegraLugar: !p.salvarRegraLugar }))}
                  className={`w-full py-2.5 px-3 rounded-xl font-medium text-xs border transition-all flex items-center justify-center gap-1.5 ${formData.salvarRegraLugar ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400' : 'bg-[#0d0e13] border-[#1f2128] text-zinc-400'}`}
                >
                  <Bookmark size={13} />
                  {formData.salvarRegraLugar
                    ? '✓ Lugar será pré-salvo (Pix e Cartão cairão direto nesta categoria)'
                    : 'Pré-salvar este lugar para próximos gastos (Pix e Cartão)?'}
                </button>
                <div className="grid grid-cols-2 gap-3">
                  <select className={inputClass} value={formData.banco} onChange={e => handleBancoOuDataCompraChange(e.target.value, formData.data)}>
                    {meusBancos.map((b, i) => <option key={i} value={b} className="bg-zinc-900">{b}</option>)}
                  </select>
                  {!editItem ? (
                    <select className={inputClass} value={formData.parcelas} onChange={e => setFormData({...formData, parcelas: Number(e.target.value)})}>
                      {[1,2,3,4,5,6,7,8,9,10,12,15,18,24].map(n => (
                        <option key={n} value={n} className="bg-zinc-900">{n === 1 ? 'À vista (1x)' : `Parcelado em ${n}x`}</option>
                      ))}
                    </select>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setFormData(p => ({ ...p, isFixo: !p.isFixo }))}
                      className={`rounded-xl font-semibold text-xs border ${formData.isFixo ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400' : 'bg-[#181a20] border-[#272a34] text-zinc-400'}`}
                    >
                      {formData.isFixo ? 'Assinatura Fixa' : 'Compra Avulsa'}
                    </button>
                  )}
                </div>

                {!editItem && formData.parcelas === 1 && (
                  <button
                    type="button"
                    onClick={() => setFormData(p => ({ ...p, isFixo: !p.isFixo }))}
                    className={`w-full py-2.5 rounded-xl font-medium text-xs border transition-all ${formData.isFixo ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400' : 'bg-[#0d0e13] border-[#1f2128] text-zinc-400'}`}
                  >
                    {formData.isFixo ? '✓ Assinatura recorrente no cartão' : 'Marcar como assinatura recorrente no cartão?'}
                  </button>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-[#0d0e13] p-3 rounded-xl border border-[#1f2128]">
                    <span className="text-[10px] font-medium text-zinc-400 mb-1 block">Data da Compra</span>
                    <input type="date" value={formData.data} className="w-full bg-transparent text-xs font-semibold text-zinc-100 outline-none" onChange={e => handleBancoOuDataCompraChange(formData.banco, e.target.value)} />
                  </div>
                  <div className="bg-[#0d0e13] p-3 rounded-xl border border-[#1f2128]">
                    <span className="text-[10px] font-medium text-zinc-400 mb-1 block">Vencimento Fatura *</span>
                    <input type="date" value={formData.dataVenc} className="w-full bg-transparent text-xs font-semibold text-amber-400 outline-none" onChange={e => setFormData({...formData, dataVenc: e.target.value})} required />
                  </div>
                </div>
              </>
            ) : tipo === 'devedor' ? (
              <>
                <input type="text" list="lista-clientes" placeholder="Nome do Tomador / Cliente" value={formData.nome} className={inputClass} onChange={e => setFormData({...formData, nome: e.target.value})} required />
                <datalist id="lista-clientes">
                  {nomesClientes.map((n, idx) => <option key={idx} value={n} />)}
                </datalist>
                <div className="grid grid-cols-2 gap-3">
                  <input type="number" step="any" placeholder="Valor Principal R$" value={formData.valor} className={inputClass} onChange={e => setFormData({...formData, valor: e.target.value})} required />
                  <input type="number" step="any" placeholder="Taxa de Juros (%)" value={formData.juros} className={inputClass} onChange={e => setFormData({...formData, juros: e.target.value})} required />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-[#0d0e13] p-3 rounded-xl border border-[#1f2128]">
                    <span className="text-[10px] font-medium text-zinc-400 mb-1 block">Data do Contrato</span>
                    <input type="date" value={formData.data} className="w-full bg-transparent text-xs font-semibold text-zinc-100 outline-none" onChange={e => setFormData({...formData, data: e.target.value})} />
                  </div>
                  <div className="bg-[#0d0e13] p-3 rounded-xl border border-[#1f2128]">
                    <span className="text-[10px] font-medium text-zinc-400 mb-1 block">Data de Vencimento</span>
                    <input type="date" value={formData.dataVenc} className="w-full bg-transparent text-xs font-semibold text-amber-400 outline-none" onChange={e => setFormData({...formData, dataVenc: e.target.value})} />
                  </div>
                </div>
              </>
            ) : tipo === 'divida_aparte' ? (
              <>
                <input
                  type="text"
                  list="lista-clientes-aparte"
                  placeholder="Nome da Pessoa / Devedor *"
                  value={formData.nome}
                  className={inputClass}
                  onChange={e => setFormData({...formData, nome: e.target.value})}
                  required
                />
                <datalist id="lista-clientes-aparte">
                  {nomesClientes.map((n, idx) => <option key={idx} value={n} />)}
                </datalist>

                <input
                  type="text"
                  placeholder="Descrição / Motivo (ex: Empréstimo sem juros, Cartão, Peça) *"
                  value={formData.motivoAparte}
                  className={inputClass}
                  onChange={e => setFormData({...formData, motivoAparte: e.target.value})}
                  required
                />

                <input
                  type="number"
                  step="any"
                  placeholder="Valor R$ (Sem Juros) *"
                  value={formData.valor}
                  className={inputClass}
                  onChange={e => setFormData({...formData, valor: e.target.value})}
                  required
                />

                <div className="bg-[#0d0e13] p-3.5 rounded-xl border border-[#1f2128]">
                  <span className="text-[10px] font-medium text-zinc-400 mb-1 block">Data do Empréstimo</span>
                  <input type="date" value={formData.data} className="w-full bg-transparent text-xs font-semibold text-zinc-100 outline-none" onChange={e => setFormData({...formData, data: e.target.value})} />
                </div>

                <div className="bg-[#0d0e13] p-3.5 rounded-xl border border-[#1f2128] space-y-2.5">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-medium text-zinc-300">Definir data de pagamento?</span>
                    <button
                      type="button"
                      onClick={() => setFormData(p => ({ ...p, temVencimentoAparte: !p.temVencimentoAparte }))}
                      className={`px-3 py-1 rounded-lg text-[11px] font-semibold ${formData.temVencimentoAparte ? 'bg-emerald-600 text-white' : 'bg-[#181a20] text-zinc-400'}`}
                    >
                      {formData.temVencimentoAparte ? 'Sim' : 'Não'}
                    </button>
                  </div>
                  {formData.temVencimentoAparte && (
                    <input type="date" value={formData.dataVenc} className="w-full bg-[#181a20] p-2.5 rounded-lg text-xs font-semibold text-amber-400 outline-none" onChange={e => setFormData({...formData, dataVenc: e.target.value})} />
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setFormData(p => ({ ...p, afetaCaixaAparte: !p.afetaCaixaAparte }))}
                  className={`w-full p-3 rounded-xl text-xs font-medium border transition-all ${formData.afetaCaixaAparte ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-[#0d0e13] border-[#1f2128] text-zinc-400'}`}
                >
                  {formData.afetaCaixaAparte ? '✓ Descontar / Somar no Caixa Livre do Mês' : 'Apenas Lembrete (Não altera o Caixa Livre)'}
                </button>
              </>
            ) : tipo === 'provento' ? (
              <>
                <div className="flex bg-[#0d0e13] p-1 rounded-xl border border-[#1f2128] gap-1">
                  {['Ação', 'FII'].map(t => (
                    <button type="button" key={t} onClick={() => setFormData({...formData, ativoTipo: t})} className={`flex-1 py-2 rounded-lg text-xs font-semibold transition-all ${formData.ativoTipo === t ? 'bg-emerald-600 text-white' : 'text-zinc-400'}`}>{t}</button>
                  ))}
                </div>
                <input type="text" placeholder="Código do Ativo (ex: ITSA4, MXRF11)" value={formData.nome} className={`${inputClass} uppercase`} onChange={e => setFormData({...formData, nome: e.target.value})} required />
                <input type="number" step="any" placeholder="Valor Creditado (R$)" value={formData.valor} className={inputClass} onChange={e => setFormData({...formData, valor: e.target.value})} required />
                <div className="bg-[#0d0e13] p-3.5 rounded-xl border border-[#1f2128]">
                  <span className="text-[10px] font-medium text-zinc-400 mb-1 block">Data do Crédito</span>
                  <input type="date" value={formData.data} className="w-full bg-transparent text-xs font-semibold text-zinc-100 outline-none" onChange={e => setFormData({...formData, data: e.target.value})} />
                </div>
              </>
            ) : tipo === 'resgate' ? (
              <>
                {formData.ativoTipo === 'Renda Fixa' ? (
                  <>
                    <p className="text-xs text-zinc-400">Resgate de <strong className="text-zinc-100">{formData.nome}</strong></p>
                    <input type="number" step="any" placeholder="Valor Líquido a Resgatar (R$)" value={formData.valor} className={inputClass} onChange={e => setFormData({...formData, valor: e.target.value})} required />
                  </>
                ) : (
                  <>
                    <p className="text-xs text-zinc-400">Ordem de Venda: <strong className="text-zinc-100">{formData.nome}</strong></p>
                    <div className="grid grid-cols-2 gap-3">
                      <input type="number" step="any" placeholder="Quantidade Vendida" value={formData.juros} className={inputClass} onChange={e => setFormData({...formData, juros: e.target.value})} required />
                      <input type="number" step="any" placeholder="Valor Total Recebido (R$)" value={formData.valor} className={inputClass} onChange={e => setFormData({...formData, valor: e.target.value})} required />
                    </div>
                  </>
                )}
                <div className="bg-[#0d0e13] p-3.5 rounded-xl border border-[#1f2128]">
                  <span className="text-[10px] font-medium text-zinc-400 mb-1 block">Data de Liquidação</span>
                  <input type="date" value={formData.data} className="w-full bg-transparent text-xs font-semibold text-zinc-100 outline-none" onChange={e => setFormData({...formData, data: e.target.value})} />
                </div>
              </>
            ) : (
              <>
                <div className="flex bg-[#0d0e13] p-1 rounded-xl border border-[#1f2128] gap-1">
                  {['Ação', 'FII', 'Cripto', 'Renda Fixa'].map(t => (
                    <button type="button" key={t} onClick={() => setFormData({...formData, ativoTipo: t})} className={`flex-1 py-2 rounded-lg text-[11px] font-semibold transition-all ${formData.ativoTipo === t ? 'bg-emerald-600 text-white' : 'text-zinc-400'}`}>{t}</button>
                  ))}
                </div>
                {formData.ativoTipo === 'Renda Fixa' && (
                  <div className="flex bg-[#0d0e13] p-1 rounded-xl border border-[#1f2128] gap-1">
                    {['CDB', 'CDI', 'Tesouro Direto', 'LCI/LCA'].map(t => (
                      <button type="button" key={t} onClick={() => setFormData({...formData, subTipo: t})} className={`flex-1 py-2 rounded-lg text-[11px] font-medium transition-all ${formData.subTipo === t ? 'bg-[#1f222b] text-white' : 'text-zinc-400'}`}>{t}</button>
                    ))}
                  </div>
                )}
                <input type="text" placeholder={formData.ativoTipo === 'Renda Fixa' ? "Emissor / Título (ex: CDB Banco Itaú)" : "Ticker do Ativo (ex: PETR4, BTC)"} value={formData.nome} className={`${inputClass} uppercase`} onChange={e => setFormData({...formData, nome: e.target.value})} required />
                <div className="grid grid-cols-2 gap-3">
                  <input type="number" step="any" placeholder={formData.ativoTipo === 'Renda Fixa' ? "Valor Aplicado R$" : "Quantidade"} value={formData.valor} className={inputClass} onChange={e => setFormData({...formData, valor: e.target.value})} required />
                  <input type="number" step="any" placeholder={formData.ativoTipo === 'Renda Fixa' ? "Taxa (% CDI ou % a.m.)" : "Custo Total da Ordem R$"} value={formData.juros} className={inputClass} onChange={e => setFormData({...formData, juros: e.target.value})} required />
                </div>
                
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-[#0d0e13] p-3 rounded-xl border border-[#1f2128]">
                    <span className="text-[10px] font-medium text-zinc-400 mb-1 block">Data da Operação</span>
                    <input type="date" value={formData.data} className="w-full bg-transparent text-xs font-semibold text-zinc-100 outline-none" onChange={e => setFormData({...formData, data: e.target.value})} />
                  </div>
                  {formData.ativoTipo === 'Renda Fixa' && (
                    <div className="bg-[#0d0e13] p-3 rounded-xl border border-[#1f2128]">
                      <span className="text-[10px] font-medium text-zinc-400 mb-1 block">Vencimento Título</span>
                      <input type="date" value={formData.dataVenc} className="w-full bg-transparent text-xs font-semibold text-amber-400 outline-none" onChange={e => setFormData({...formData, dataVenc: e.target.value})} />
                    </div>
                  )}
                </div>
              </>
            )}

            <button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-500 text-white py-3.5 rounded-xl font-semibold text-xs mt-2 active:scale-95 transition-all">
              {editItem && tipo !== 'resgate' ? "Salvar Alterações" : "Confirmar Transação"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

// ==========================================
// MODAIS DE EDIÇÃO TOTAL (AÇÕES/FIIs E HISTÓRICO DE ORDENS)
// ==========================================
function EditarAtivoVariavelModal({ item, onClose, onSave }) {
  const d = item?.dados || [];
  const [ticker, setTicker] = useState(d[0] || '');
  const [tipo, setTipo] = useState(d[1] || 'Ação');
  const [quantidade, setQuantidade] = useState(String(parseCurrency(d[2])));
  const [precoMedio, setPrecoMedio] = useState(String(parseCurrency(d[3])));
  const [custoTotal, setCustoTotal] = useState(String(parseCurrency(d[4])));
  const [cotacao, setCotacao] = useState(String(parseCurrency(d[5])));
  const [provento, setProvento] = useState(String(parseCurrency(d[11])));
  const [dataProvento, setDataProvento] = useState(d[12] || '');

  const inputCls = "w-full bg-[#181a20] border border-[#272a34] rounded-xl p-3 text-xs font-medium text-zinc-100 outline-none focus:border-emerald-500/50";

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-[310] flex items-end md:items-center justify-center p-3">
      <div className="bg-[#121318] border border-[#1f2128] rounded-2xl p-6 w-full max-w-md shadow-2xl space-y-4 animate-modal-in max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center border-b border-[#1f2128] pb-3">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">Editar Posição ({d[0]})</h3>
            <p className="text-[11px] text-zinc-400">Ajuste quantidade, preço médio, custo ou proventos</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg bg-[#181a20] text-zinc-400 hover:text-white"><X size={17}/></button>
        </div>

        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            onSave([
              ticker.trim().toUpperCase(),
              tipo,
              parseCurrency(quantidade),
              parseCurrency(precoMedio),
              parseCurrency(custoTotal),
              parseCurrency(cotacao),
              parseCurrency(provento),
              dataProvento.trim()
            ]);
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Ticker *</label>
              <input type="text" value={ticker} onChange={e => setTicker(e.target.value.toUpperCase())} className={inputCls} required />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Classe</label>
              <select value={tipo} onChange={e => setTipo(e.target.value)} className={inputCls}>
                <option value="Ação">Ação</option>
                <option value="FII">FII</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Quantidade *</label>
              <input
                type="number"
                step="any"
                value={quantidade}
                onChange={e => {
                  const q = e.target.value;
                  setQuantidade(q);
                  const pm = parseCurrency(precoMedio);
                  if (pm > 0) setCustoTotal(String(Number((parseCurrency(q) * pm).toFixed(2))));
                }}
                className={inputCls}
                required
              />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Preço Médio (R$)</label>
              <input
                type="number"
                step="any"
                value={precoMedio}
                onChange={e => {
                  const pm = e.target.value;
                  setPrecoMedio(pm);
                  const q = parseCurrency(quantidade);
                  if (q > 0) setCustoTotal(String(Number((q * parseCurrency(pm)).toFixed(2))));
                }}
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Custo Total (R$)</label>
              <input type="number" step="any" value={custoTotal} onChange={e => setCustoTotal(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Cotação Atual (R$)</label>
              <input type="number" step="any" value={cotacao} onChange={e => setCotacao(e.target.value)} className={inputCls} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Provento Previsto (R$)</label>
              <input type="number" step="any" value={provento} onChange={e => setProvento(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Data Provento (ex: 15/01)</label>
              <input type="text" value={dataProvento} onChange={e => setDataProvento(e.target.value)} className={inputCls} />
            </div>
          </div>

          <div className="flex gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="flex-1 py-3 rounded-xl bg-[#181a20] text-zinc-300 text-xs font-medium">Cancelar</button>
            <button type="submit" className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold">Salvar Posição</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function EditarOrdemModal({ item, onClose, onSave }) {
  const d = item?.dados || [];
  const dtInit = parseDataBR(d[5]) ? formatDateToISO(parseDataBR(d[5])) : new Date().toISOString().split('T')[0];
  const [dataOp, setDataOp] = useState(dtInit);
  const [ticker, setTicker] = useState(d[6] || '');
  const [operacao, setOperacao] = useState(safeString(d[7]).toUpperCase() || 'COMPRA');
  const [quantidade, setQuantidade] = useState(String(parseCurrency(d[8])));
  const [valorTotal, setValorTotal] = useState(String(parseCurrency(d[9])));
  const [classe, setClasse] = useState(d[10] || 'Ação');
  const [taxas, setTaxas] = useState(String(parseCurrency(d[11])));

  const inputCls = "w-full bg-[#181a20] border border-[#272a34] rounded-xl p-3 text-xs font-medium text-zinc-100 outline-none focus:border-emerald-500/50";

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-[310] flex items-end md:items-center justify-center p-3">
      <div className="bg-[#121318] border border-[#1f2128] rounded-2xl p-6 w-full max-w-md shadow-2xl space-y-4 animate-modal-in">
        <div className="flex justify-between items-center border-b border-[#1f2128] pb-3">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">Editar Ordem ({d[6]})</h3>
            <p className="text-[11px] text-zinc-400">Altere qualquer dado desta movimentação</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg bg-[#181a20] text-zinc-400 hover:text-white"><X size={17}/></button>
        </div>

        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const dBR = dataOp ? dataOp.split('-').reverse().join('/') : '';
            onSave([dBR, ticker.trim().toUpperCase(), operacao, parseCurrency(quantidade), parseCurrency(valorTotal), classe, parseCurrency(taxas)]);
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Ticker / Ativo *</label>
              <input type="text" value={ticker} onChange={e => setTicker(e.target.value.toUpperCase())} className={inputCls} required />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Operação</label>
              <select value={operacao} onChange={e => setOperacao(e.target.value)} className={inputCls}>
                <option value="COMPRA">COMPRA</option>
                <option value="VENDA">VENDA</option>
                <option value="PROVENTO">PROVENTO</option>
                <option value="RESGATE">RESGATE</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Quantidade</label>
              <input type="number" step="any" value={quantidade} onChange={e => setQuantidade(e.target.value)} className={inputCls} required />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Valor Total / Unit. (R$)</label>
              <input type="number" step="any" value={valorTotal} onChange={e => setValorTotal(e.target.value)} className={inputCls} required />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Classe</label>
              <select value={classe} onChange={e => setClasse(e.target.value)} className={inputCls}>
                <option value="Ação">Ação</option>
                <option value="FII">FII</option>
                <option value="Cripto">Cripto</option>
                <option value="Renda Fixa">Renda Fixa</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Taxas (R$)</label>
              <input type="number" step="any" value={taxas} onChange={e => setTaxas(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Data</label>
              <input type="date" value={dataOp} onChange={e => setDataOp(e.target.value)} className={inputCls} required />
            </div>
          </div>

          <div className="flex gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="flex-1 py-3 rounded-xl bg-[#181a20] text-zinc-300 text-xs font-medium">Cancelar</button>
            <button type="submit" className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold">Salvar Ordem</button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ==========================================
// COMPONENTES VISUAIS BANCÁRIOS
// ==========================================
function QuickBankAction({ icon, label, onClick }) {
  return (
    <button
      onClick={onClick}
      className="flex flex-col items-center gap-1.5 min-w-[70px] p-2.5 rounded-2xl card-private hover:border-emerald-500/35 shrink-0"
    >
      <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/15 text-emerald-400 flex items-center justify-center">
        {icon}
      </div>
      <span className="text-[11px] font-medium text-zinc-300 whitespace-nowrap">{label}</span>
    </button>
  );
}

function ChoiceBtn({ onClick, icon, label, sub }) {
  return (
    <button onClick={onClick} className="bg-[#181a20] hover:bg-zinc-800/80 border border-white/[0.07] hover:border-emerald-500/30 p-4 rounded-2xl flex flex-col items-start gap-2 text-left">
      <div className="p-2 rounded-xl bg-[#121318] border border-white/[0.05]">{icon}</div>
      <div>
        <span className="font-semibold text-xs text-zinc-100 block">{label}</span>
        {sub && <span className="text-[10px] text-zinc-400 block mt-0.5">{sub}</span>}
      </div>
    </button>
  );
}

function NavButton({ icon, label, active, onClick }) {
  return (
    <button onClick={onClick} className={`relative flex flex-col items-center gap-1 py-1.5 px-1.5 min-w-0 flex-1 rounded-xl ${active ? 'text-emerald-400' : 'text-zinc-500 hover:text-zinc-300'}`}>
      {active && <span className="w-5 h-0.5 rounded-full bg-emerald-400 absolute top-0" />}
      {icon}
      <span className="text-[9.5px] font-semibold tracking-tight truncate max-w-full">{label}</span>
    </button>
  );
}

function InfoCard({ title, qtd, val, rentPct = 0, hasCost = false, hideValues, dotColor, onClick }) {
  return (
    <div onClick={onClick} className="card-private hover:border-emerald-500/30 p-4 rounded-2xl cursor-pointer active:scale-[0.97] transition-all">
      <div className="flex items-center justify-between mb-2">
        <span className={`w-2 h-2 rounded-full ${dotColor}`} />
        <div className="flex items-center gap-1.5">
          {hasCost && (
            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${rentPct >= 0 ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'}`}>
              {rentPct >= 0 ? '+' : ''}{rentPct.toFixed(1)}%
            </span>
          )}
          <span className="text-[10px] text-zinc-500 font-medium">{qtd} ativo(s)</span>
        </div>
      </div>
      <p className="text-xs font-medium text-zinc-400 mb-0.5">{title}</p>
      <p className="text-base font-bold text-zinc-100 tabular-nums">R$ {formatMoney(val, hideValues)}</p>
    </div>
  );
}
