"use client";

import { useState, useMemo } from 'react';
import {
  PieChart, Plus, Edit, Trash2, CheckCircle, AlertTriangle, TrendingUp,
  ChevronDown, ChevronUp, Sparkles, Sliders, X, Bell, Target, Wallet, Tag
} from 'lucide-react';

// =========================================================
// UTILITÁRIOS INTERNOS DE DATA, MOEDA E NORMALIZAÇÃO
// =========================================================
const normTxt = (s) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

const parseCurrencyLocal = (val) => {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  let s = String(val).toUpperCase().replace(/[R$\s]/g, '').trim();
  if (!s || s === 'NAN' || s.includes('INFINITY')) return 0;
  s = s.replace(/[^0-9,-.]/g, '');
  if (s.includes('.') && s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (s.includes(',')) s = s.replace(',', '.');
  const num = parseFloat(s);
  return isNaN(num) ? 0 : num;
};

const parseDataLocal = (dataStr) => {
  const str = String(dataStr || '').replace(/\s*\[AUTO\]/gi, '').trim();
  if (!str) return null;
  if (str.includes('-')) {
    const p = str.split('T')[0].split('-');
    if (p.length === 3) return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }
  if (str.includes('/')) {
    const p = str.split(' ')[0].split('/');
    if (p.length === 3) return new Date(Number(p[2]), Number(p[1]) - 1, Number(p[0]));
  }
  return null;
};

const formatMoneyLocal = (val, hide = false) => {
  if (hide) return '•••••';
  return Number(val || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

// =========================================================
// CONFIGURAÇÃO PADRÃO E MODELOS PRONTOS (100% EDITÁVEIS)
// =========================================================
export const CATEGORIAS_PADRAO_ORCAMENTO = [
  'Contas Fixas',
  'Moradia',
  'Imóvel / Obra',
  'Financiamentos',
  'Alimentação',
  'Supermercado',
  'Fastfood',
  'Lazer',
  'Compras & Lazer',
  'Transporte',
  'Saúde',
  'Assinaturas',
  'Educação',
  'Investimentos',
  'Reserva',
  'Geral'
];

export const CORES_POTES = [
  '#3b82f6', // azul
  '#10b981', // esmeralda
  '#f59e0b', // âmbar
  '#ec4899', // rosa
  '#06b6d4', // ciano
  '#8b5cf6', // violeta
  '#ef4444', // vermelho
  '#14b8a6'  // teal
];

export const DEFAULT_ORCAMENTO_DIVISAO = {
  modoRenda: 'real', // 'real' | 'fixo'
  rendaBaseFixa: 5000,
  alertarPushPct: 85,
  potes: [
    {
      id: 'fixas',
      nome: 'Contas Fixas & Moradia',
      percentual: 30,
      cor: '#3b82f6',
      tipo: 'gasto',
      categorias: ['Contas Fixas', 'Moradia', 'Assinaturas', 'Saúde', 'Educação']
    },
    {
      id: 'imovel',
      nome: 'Imóvel & Financiamentos',
      percentual: 25,
      cor: '#f59e0b',
      tipo: 'gasto',
      categorias: ['Imóvel / Obra', 'Financiamentos']
    },
    {
      id: 'alimentacao',
      nome: 'Alimentação & Mercado',
      percentual: 15,
      cor: '#06b6d4',
      tipo: 'gasto',
      categorias: ['Alimentação', 'Supermercado']
    },
    {
      id: 'lazer',
      nome: 'Lazer, Compras & Fastfood',
      percentual: 10,
      cor: '#ec4899',
      tipo: 'gasto',
      categorias: ['Lazer', 'Fastfood', 'Compras & Lazer', 'Geral']
    },
    {
      id: 'transporte',
      nome: 'Transporte',
      percentual: 5,
      cor: '#8b5cf6',
      tipo: 'gasto',
      categorias: ['Transporte']
    },
    {
      id: 'investir',
      nome: 'Investimentos & Reserva',
      percentual: 15,
      cor: '#10b981',
      tipo: 'investimento',
      categorias: ['Investimentos', 'Reserva']
    }
  ]
};

export const PRESETS_ORCAMENTO = [
  {
    id: 'equilibrado',
    nome: 'Equilibrado (6 potes)',
    resumo: '30% Fixas • 25% Imóvel • 15% Alim. • 10% Lazer • 5% Transp. • 15% Invest.',
    potes: DEFAULT_ORCAMENTO_DIVISAO.potes
  },
  {
    id: '50_30_20',
    nome: 'Regra 50 / 30 / 20',
    resumo: '50% Essenciais • 30% Lazer & Estilo de Vida • 20% Investimentos',
    potes: [
      {
        id: 'essenciais_50',
        nome: 'Essenciais & Contas Fixas',
        percentual: 50,
        cor: '#3b82f6',
        tipo: 'gasto',
        categorias: ['Contas Fixas', 'Moradia', 'Imóvel / Obra', 'Financiamentos', 'Supermercado', 'Saúde', 'Transporte', 'Educação']
      },
      {
        id: 'lazer_30',
        nome: 'Lazer & Estilo de Vida',
        percentual: 30,
        cor: '#ec4899',
        tipo: 'gasto',
        categorias: ['Lazer', 'Fastfood', 'Alimentação', 'Compras & Lazer', 'Assinaturas', 'Geral']
      },
      {
        id: 'invest_20',
        nome: 'Investimentos & Reserva',
        percentual: 20,
        cor: '#10b981',
        tipo: 'investimento',
        categorias: ['Investimentos', 'Reserva']
      }
    ]
  },
  {
    id: 'patrimonio',
    nome: 'Foco Patrimônio (40/20/40)',
    resumo: '40% Essenciais • 20% Lazer • 40% Investimentos & Quitação',
    potes: [
      {
        id: 'essenciais_40',
        nome: 'Essenciais & Moradia',
        percentual: 40,
        cor: '#3b82f6',
        tipo: 'gasto',
        categorias: ['Contas Fixas', 'Moradia', 'Imóvel / Obra', 'Financiamentos', 'Supermercado', 'Saúde', 'Transporte', 'Educação']
      },
      {
        id: 'lazer_20',
        nome: 'Lazer & Variáveis',
        percentual: 20,
        cor: '#f59e0b',
        tipo: 'gasto',
        categorias: ['Lazer', 'Fastfood', 'Alimentação', 'Compras & Lazer', 'Assinaturas', 'Geral']
      },
      {
        id: 'invest_40',
        nome: 'Investimentos & Reserva',
        percentual: 40,
        cor: '#10b981',
        tipo: 'investimento',
        categorias: ['Investimentos', 'Reserva']
      }
    ]
  }
];

// =========================================================
// MOTOR DE CÁLCULO COMPARTILHADO (ABA ORÇAMENTO + CARD INÍCIO)
// =========================================================
export function calcularResumoOrcamento({
  orcamento,
  rendaMes = 0,
  lancamentosMes = [],
  ativosFixos = [],
  historicoOrdens = [],
  mesAtual,
  anoAtual
}) {
  const cfg =
    orcamento && Array.isArray(orcamento.potes) && orcamento.potes.length > 0
      ? {
          modoRenda: orcamento.modoRenda || 'real',
          rendaBaseFixa: Number(orcamento.rendaBaseFixa || 0),
          alertarPushPct: Number(orcamento.alertarPushPct || 85),
          potes: orcamento.potes
        }
      : DEFAULT_ORCAMENTO_DIVISAO;

  const rendaReal = Number(rendaMes || 0);
  const rendaFixa = Number(cfg.rendaBaseFixa || 0);
  const usandoFallbackFixo = cfg.modoRenda !== 'fixo' && rendaReal <= 0 && rendaFixa > 0;
  const rendaBase = cfg.modoRenda === 'fixo' ? rendaFixa : (rendaReal > 0 ? rendaReal : rendaFixa);
  const alertarPct = Number(cfg.alertarPushPct || 85);

  // Coleta lançamentos válidos do mês
  const itensLanc = (lancamentosMes || [])
    .filter((l) => {
      const st = String(l?.dados?.[11] || '').toUpperCase();
      const val = parseCurrencyLocal(l?.dados?.[7]);
      return st !== 'ADIANTADO' && val > 0;
    })
    .map((l) => ({
      id: `lanc_${l.linha || Math.random()}`,
      desc: String(l.dados[8] || 'Lançamento').trim(),
      valor: parseCurrencyLocal(l.dados[7]),
      categoria: String(l.dados[9] || 'Geral').trim() || 'Geral',
      data: String(l.dados[5] || ''),
      meio: String(l.dados[10] || ''),
      status: String(l.dados[11] || ''),
      origem: 'lancamento'
    }));

  // Coleta aportes de investimento realizados no mês (Ordens de Compra + Aplicações Renda Fixa)
  const itensAportes = [];
  (historicoOrdens || []).forEach((o, idx) => {
    const d = parseDataLocal(o?.dados?.[5]);
    if (!d || d.getMonth() !== mesAtual || d.getFullYear() !== anoAtual) return;
    const op = String(o?.dados?.[7] || '').toUpperCase();
    if (!op.includes('COMPRA')) return;
    const val = parseCurrencyLocal(o?.dados?.[9]);
    if (val <= 0) return;
    itensAportes.push({
      id: `ord_${o.linha || idx}`,
      desc: `Compra ${String(o.dados[6] || '').toUpperCase()}`,
      valor: val,
      categoria: 'Investimentos',
      data: String(o.dados[5] || ''),
      meio: String(o.dados[10] || 'Bolsa'),
      status: 'Aportado',
      origem: 'ordem'
    });
  });

  (ativosFixos || []).forEach((f, idx) => {
    const d = parseDataLocal(f?.dados?.[5]);
    if (!d || d.getMonth() !== mesAtual || d.getFullYear() !== anoAtual) return;
    const val = parseCurrencyLocal(f?.dados?.[8]);
    if (val <= 0) return;
    itensAportes.push({
      id: `rf_${f.linha || idx}`,
      desc: `Aplicação ${String(f.dados[7] || 'Renda Fixa')}`,
      valor: val,
      categoria: 'Investimentos',
      data: String(f.dados[5] || ''),
      meio: String(f.dados[10] || 'Renda Fixa'),
      status: 'Aplicado',
      origem: 'renda_fixa'
    });
  });

  // Prepara estrutura de cada pote
  const potesTemp = cfg.potes.map((p) => ({
    ...p,
    percentual: Number(p.percentual || 0),
    tipo: p.tipo === 'investimento' ? 'investimento' : 'gasto',
    categorias: Array.isArray(p.categorias) ? p.categorias : [],
    catsNorm: (Array.isArray(p.categorias) ? p.categorias : []).map((c) => normTxt(c)),
    itens: []
  }));

  const naoMapeadosMap = {};

  // Aloca cada lançamento no primeiro pote compatível
  itensLanc.forEach((item) => {
    const cNorm = normTxt(item.categoria);
    const poteMatch = potesTemp.find((p) => p.catsNorm.includes(cNorm));
    if (poteMatch) {
      poteMatch.itens.push(item);
    } else {
      const key = item.categoria || 'Geral';
      if (!naoMapeadosMap[key]) naoMapeadosMap[key] = { categoria: key, total: 0, qtd: 0 };
      naoMapeadosMap[key].total += item.valor;
      naoMapeadosMap[key].qtd += 1;
    }
  });

  // Aloca aportes de investimento ao pote de investimento principal (ou com categoria Investimentos)
  if (itensAportes.length > 0) {
    const poteInvest =
      potesTemp.find((p) => p.tipo === 'investimento' && p.catsNorm.includes('investimentos')) ||
      potesTemp.find((p) => p.tipo === 'investimento') ||
      potesTemp.find((p) => p.catsNorm.includes('investimentos'));
    if (poteInvest) {
      poteInvest.itens.push(...itensAportes);
    }
  }

  let somaPercentuais = 0;
  let totalMetaGastos = 0;
  let totalGastoReal = 0;
  let totalMetaInvest = 0;
  let totalInvestReal = 0;
  let potesAlerta = 0;
  let potesSaudaveis = 0;

  const potesCalculados = potesTemp.map((p) => {
    somaPercentuais += p.percentual;
    const metaValor = Number(((rendaBase * p.percentual) / 100).toFixed(2));
    const realizado = Number(p.itens.reduce((acc, i) => acc + i.valor, 0).toFixed(2));
    const restante = Number((metaValor - realizado).toFixed(2));
    const usoPct = metaValor > 0 ? Math.round((realizado / metaValor) * 100) : (realizado > 0 ? 100 : 0);

    let status = 'ok';
    if (p.tipo === 'investimento') {
      totalMetaInvest += metaValor;
      totalInvestReal += realizado;
      if (usoPct >= 100 && metaValor > 0) {
        status = 'meta_batida';
        potesSaudaveis++;
      } else if (usoPct >= 50) {
        status = 'em_progresso';
        potesSaudaveis++;
      } else {
        status = 'abaixo_meta';
      }
    } else {
      totalMetaGastos += metaValor;
      totalGastoReal += realizado;
      if (usoPct >= 100 && realizado > 0) {
        status = 'estourado';
        potesAlerta++;
      } else if (usoPct >= alertarPct && realizado > 0) {
        status = 'atencao';
        potesAlerta++;
      } else {
        status = 'ok';
        potesSaudaveis++;
      }
    }

    return {
      ...p,
      metaValor,
      realizado,
      restante,
      usoPct,
      status
    };
  });

  const naoMapeados = Object.values(naoMapeadosMap).sort((a, b) => b.total - a.total);
  const totalNaoMapeado = Number(naoMapeados.reduce((acc, x) => acc + x.total, 0).toFixed(2));

  return {
    cfg,
    rendaBase,
    rendaReal,
    rendaFixa,
    usandoFallbackFixo,
    somaPercentuais: Number(somaPercentuais.toFixed(1)),
    potes: potesCalculados,
    totalMetaGastos: Number(totalMetaGastos.toFixed(2)),
    totalGastoReal: Number(totalGastoReal.toFixed(2)),
    totalDisponivelGastos: Number((totalMetaGastos - totalGastoReal).toFixed(2)),
    totalMetaInvest: Number(totalMetaInvest.toFixed(2)),
    totalInvestReal: Number(totalInvestReal.toFixed(2)),
    potesAlerta,
    potesSaudaveis,
    naoMapeados,
    totalNaoMapeado
  };
}

// =========================================================
// COMPONENTE PRINCIPAL: ABA ORÇAMENTO / DIVISÃO DA RENDA
// =========================================================
export default function OrcamentoView({
  orcamento,
  onSalvarOrcamento,
  rendaMes = 0,
  lancamentosMes = [],
  todosLancamentos = [],
  ativosFixos = [],
  historicoOrdens = [],
  regrasLugares = [],
  mesAtual,
  anoAtual,
  mesNome,
  hideValues = false
}) {
  const [poteExpandido, setPoteExpandido] = useState(null);
  const [poteEditando, setPoteEditando] = useState(null); // null | { novo: true } | poteObj
  const [editandoRendaFixa, setEditandoRendaFixa] = useState(false);
  const [inputRendaFixa, setInputRendaFixa] = useState(String(orcamento?.rendaBaseFixa ?? 5000));

  const resumo = useMemo(
    () =>
      calcularResumoOrcamento({
        orcamento,
        rendaMes,
        lancamentosMes,
        ativosFixos,
        historicoOrdens,
        mesAtual,
        anoAtual
      }),
    [orcamento, rendaMes, lancamentosMes, ativosFixos, historicoOrdens, mesAtual, anoAtual]
  );

  // Coleta todas as categorias já usadas no histórico do usuário + padrão
  const todasCategorias = useMemo(() => {
    const set = new Set(CATEGORIAS_PADRAO_ORCAMENTO);
    (todosLancamentos || []).forEach((l) => {
      const c = String(l?.dados?.[9] || '').trim();
      if (c) set.add(c);
    });
    (regrasLugares || []).forEach((r) => {
      const c = String(r?.categoria || '').trim();
      if (c) set.add(c);
    });
    (resumo.cfg.potes || []).forEach((p) => {
      (p.categorias || []).forEach((c) => {
        if (c) set.add(c);
      });
    });
    return Array.from(set);
  }, [todosLancamentos, regrasLugares, resumo.cfg.potes]);

  const salvarCfg = (parcial, msg = 'Divisão de orçamento atualizada!') => {
    const novaCfg = {
      ...resumo.cfg,
      ...parcial
    };
    onSalvarOrcamento(novaCfg, msg);
  };

  const handleSalvarPote = (poteData) => {
    const existe = resumo.cfg.potes.some((p) => p.id === poteData.id);
    const novosPotes = existe
      ? resumo.cfg.potes.map((p) => (p.id === poteData.id ? poteData : p))
      : [...resumo.cfg.potes, poteData];
    setPoteEditando(null);
    salvarCfg({ potes: novosPotes }, existe ? `Pote "${poteData.nome}" atualizado!` : `Pote "${poteData.nome}" adicionado!`);
  };

  const handleExcluirPote = (idPote, nomePote) => {
    const novosPotes = resumo.cfg.potes.filter((p) => p.id !== idPote);
    if (novosPotes.length === 0) return;
    salvarCfg({ potes: novosPotes }, `Pote "${nomePote}" removido.`);
  };

  const handleVincularCategoriaNaoMapeada = (categoria, poteId) => {
    if (!poteId || !categoria) return;
    const novosPotes = resumo.cfg.potes.map((p) => {
      if (p.id !== poteId) return p;
      const cats = Array.isArray(p.categorias) ? p.categorias : [];
      if (cats.some((c) => normTxt(c) === normTxt(categoria))) return p;
      return { ...p, categorias: [...cats, categoria] };
    });
    const destino = resumo.cfg.potes.find((p) => p.id === poteId);
    salvarCfg({ potes: novosPotes }, `"${categoria}" vinculada a ${destino?.nome || 'pote'}!`);
  };

  const handleNormalizar100 = () => {
    const soma = resumo.somaPercentuais;
    if (soma <= 0 || Math.abs(soma - 100) < 0.1) return;
    let acumulado = 0;
    const ajustados = resumo.cfg.potes.map((p, idx) => {
      if (idx === resumo.cfg.potes.length - 1) {
        return { ...p, percentual: Math.max(1, Number((100 - acumulado).toFixed(1))) };
      }
      const novoPct = Math.max(1, Math.round((Number(p.percentual || 0) / soma) * 100));
      acumulado += novoPct;
      return { ...p, percentual: novoPct };
    });
    salvarCfg({ potes: ajustados }, 'Percentuais ajustados proporcionalmente para 100%!');
  };

  const diff100 = Number((100 - resumo.somaPercentuais).toFixed(1));

  return (
    <div className="space-y-4">
      {/* Cabeçalho da Aba */}
      <div className="flex justify-between items-center px-0.5">
        <div>
          <h2 className="text-base font-bold text-zinc-100 flex items-center gap-2">
            <PieChart size={18} className="text-emerald-400" /> Divisão da Renda
          </h2>
          <p className="text-[11px] text-zinc-400">
            Planejamento percentual automático • {mesNome} de {anoAtual}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPoteEditando({ novo: true })}
          className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-lg shadow-emerald-950/40"
        >
          <Plus size={14} /> Novo Pote
        </button>
      </div>

      {/* Card Hero: Renda Base + Barra Segmentada + KPIs */}
      <div className="card-hero-private rounded-2xl p-5 space-y-4">
        {/* Seletor de Fonte da Renda Base */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex bg-[#0d0e13] border border-white/[0.06] p-1 rounded-xl gap-1">
            <button
              type="button"
              onClick={() => salvarCfg({ modoRenda: 'real' }, 'Usando Renda Real recebida no mês!')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${resumo.cfg.modoRenda !== 'fixo' ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:text-zinc-200'}`}
            >
              Renda Real do Mês
            </button>
            <button
              type="button"
              onClick={() => {
                setInputRendaFixa(String(resumo.cfg.rendaBaseFixa || 5000));
                salvarCfg({ modoRenda: 'fixo' }, 'Usando Renda Base Fixa!');
              }}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${resumo.cfg.modoRenda === 'fixo' ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:text-zinc-200'}`}
            >
              Renda Base Fixa
            </button>
          </div>

          <span
            className={`text-[10px] font-semibold px-2 py-1 rounded-lg border ${
              Math.abs(diff100) < 0.1
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                : diff100 > 0
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
            }`}
          >
            {Math.abs(diff100) < 0.1
              ? '✓ 100% alocado'
              : diff100 > 0
                ? `Falta alocar ${diff100}%`
                : `Excedeu +${Math.abs(diff100)}%`}
          </span>
        </div>

        {/* Valor da Renda Base */}
        <div className="flex items-end justify-between gap-3">
          <div>
            <span className="text-[11px] text-zinc-400 block">
              {resumo.cfg.modoRenda === 'fixo'
                ? 'Renda Base Fixa (pré-definida)'
                : resumo.usandoFallbackFixo
                  ? 'Sem receita lançada no mês — usando Base Fixa'
                  : `Receita Real recebida em ${mesNome}`}
            </span>
            {editandoRendaFixa ? (
              <div className="flex items-center gap-2 mt-1.5">
                <input
                  type="number"
                  step="any"
                  value={inputRendaFixa}
                  onChange={(e) => setInputRendaFixa(e.target.value)}
                  className="w-36 bg-[#181a20] border border-emerald-500/50 rounded-xl px-3 py-2 text-sm font-bold text-white outline-none"
                  placeholder="Ex: 6000"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => {
                    const v = parseCurrencyLocal(inputRendaFixa);
                    setEditandoRendaFixa(false);
                    salvarCfg({ rendaBaseFixa: v > 0 ? v : 5000, modoRenda: 'fixo' }, 'Renda base fixa atualizada!');
                  }}
                  className="px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                >
                  Salvar
                </button>
                <button
                  type="button"
                  onClick={() => setEditandoRendaFixa(false)}
                  className="p-2 rounded-xl bg-[#181a20] text-zinc-400"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 mt-0.5">
                <p className="text-2xl font-bold text-zinc-100 tabular-nums tracking-tight">
                  R$ {formatMoneyLocal(resumo.rendaBase, hideValues)}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setInputRendaFixa(String(resumo.cfg.rendaBaseFixa || resumo.rendaBase || 5000));
                    setEditandoRendaFixa(true);
                  }}
                  className="p-1.5 rounded-lg bg-[#181a20] border border-white/[0.06] text-zinc-400 hover:text-emerald-400"
                  title="Editar renda base fixa"
                >
                  <Edit size={13} />
                </button>
              </div>
            )}
          </div>

          {Math.abs(diff100) >= 0.1 && (
            <button
              type="button"
              onClick={handleNormalizar100}
              className="text-[11px] font-semibold text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/25 px-2.5 py-1.5 rounded-xl shrink-0"
            >
              Ajustar p/ 100%
            </button>
          )}
        </div>

        {/* Barra Segmentada de Alocação */}
        <div className="space-y-1.5">
          <div className="h-2.5 w-full bg-zinc-900 rounded-full overflow-hidden flex gap-[2px] p-[1px] border border-white/[0.05]">
            {resumo.potes.map((p) => {
              const largura = resumo.somaPercentuais > 0 ? (p.percentual / Math.max(100, resumo.somaPercentuais)) * 100 : 0;
              return (
                <div
                  key={p.id}
                  style={{ width: `${largura}%`, backgroundColor: p.cor || '#10b981' }}
                  className="h-full rounded-full transition-all duration-300"
                  title={`${p.nome}: ${p.percentual}%`}
                />
              );
            })}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            {resumo.potes.map((p) => (
              <span key={p.id} className="text-[10px] text-zinc-400 flex items-center gap-1">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.cor || '#10b981' }} />
                {p.nome.split(' ')[0]} {p.percentual}%
              </span>
            ))}
          </div>
        </div>

        {/* 3 KPIs do Orçamento */}
        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/[0.06]">
          <div className="bg-[#16181f]/80 border border-white/[0.05] rounded-xl p-2.5">
            <span className="text-[10px] text-zinc-400 block">Teto de Gastos</span>
            <span className="text-xs font-bold text-zinc-100 tabular-nums">
              R$ {formatMoneyLocal(resumo.totalMetaGastos, hideValues)}
            </span>
          </div>
          <div className="bg-[#16181f]/80 border border-white/[0.05] rounded-xl p-2.5">
            <span className="text-[10px] text-zinc-400 block">Gasto no Mês</span>
            <span className="text-xs font-bold text-amber-400 tabular-nums">
              R$ {formatMoneyLocal(resumo.totalGastoReal, hideValues)}
            </span>
          </div>
          <div className="bg-[#16181f]/80 border border-white/[0.05] rounded-xl p-2.5">
            <span className="text-[10px] text-zinc-400 block">Disponível</span>
            <span
              className={`text-xs font-bold tabular-nums ${
                resumo.totalDisponivelGastos >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              R$ {formatMoneyLocal(resumo.totalDisponivelGastos, hideValues)}
            </span>
          </div>
        </div>

        {/* Limite de Alerta Push */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
          <span className="text-[11px] text-zinc-400 flex items-center gap-1.5">
            <Bell size={12} className="text-emerald-400" /> Alertar Push ao atingir:
          </span>
          <div className="flex gap-1">
            {[75, 85, 90, 100].map((pct) => (
              <button
                key={pct}
                type="button"
                onClick={() => salvarCfg({ alertarPushPct: pct }, `Alerta Push configurado para ${pct}% do teto!`)}
                className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition-all ${
                  resumo.cfg.alertarPushPct === pct
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#16181f] text-zinc-400 hover:text-zinc-200 border border-white/[0.06]'
                }`}
              >
                {pct}%
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Modelos Prontos (1 Clique) */}
      <div className="space-y-2">
        <span className="text-[11px] font-semibold text-zinc-400 px-1 flex items-center gap-1.5">
          <Sparkles size={12} className="text-emerald-400" /> Modelos Prontos (100% editáveis)
        </span>
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {PRESETS_ORCAMENTO.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => salvarCfg({ potes: preset.potes }, `Modelo "${preset.nome}" aplicado!`)}
              className="min-w-[195px] text-left p-3 rounded-2xl card-private hover:border-emerald-500/40 shrink-0"
            >
              <span className="text-xs font-semibold text-zinc-100 block">{preset.nome}</span>
              <span className="text-[10px] text-zinc-400 block mt-0.5 leading-snug">{preset.resumo}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Radar de Categorias Não Mapeadas no Mês */}
      {resumo.naoMapeados.length > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle size={15} className="text-amber-400" />
              <span className="text-xs font-semibold text-amber-300">
                Categorias fora da divisão ({resumo.naoMapeados.length})
              </span>
            </div>
            <span className="text-xs font-bold text-amber-400 tabular-nums">
              R$ {formatMoneyLocal(resumo.totalNaoMapeado, hideValues)}
            </span>
          </div>
          <p className="text-[11px] text-zinc-300">
            Vincule estas categorias a um pote abaixo para que entrem automaticamente no cálculo:
          </p>
          <div className="space-y-1.5">
            {resumo.naoMapeados.map((nm) => (
              <div
                key={nm.categoria}
                className="flex items-center justify-between gap-2 bg-[#121318] border border-[#222530] rounded-xl px-3 py-2"
              >
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-zinc-100 block truncate">{nm.categoria}</span>
                  <span className="text-[10px] text-zinc-400">
                    {nm.qtd} lançamento(s) • R$ {formatMoneyLocal(nm.total, hideValues)}
                  </span>
                </div>
                <select
                  defaultValue=""
                  onChange={(e) => handleVincularCategoriaNaoMapeada(nm.categoria, e.target.value)}
                  className="bg-[#181a20] border border-emerald-500/40 rounded-lg px-2 py-1.5 text-[11px] text-emerald-400 font-semibold outline-none max-w-[155px]"
                >
                  <option value="" disabled>Vincular ao pote...</option>
                  {resumo.cfg.potes.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Lista de Potes / Categorias do Orçamento */}
      <div className="space-y-3">
        <div className="flex justify-between items-center px-1">
          <span className="text-xs font-semibold text-zinc-400">
            Seus Potes de Orçamento ({resumo.potes.length})
          </span>
          <span className="text-[10px] text-zinc-500">Toque em um pote para ver os gastos</span>
        </div>

        {resumo.potes.map((pote) => {
          const aberto = poteExpandido === pote.id;
          const isInvest = pote.tipo === 'investimento';

          let barColor = 'bg-emerald-500';
          let badgeStatus = { txt: 'No limite', cls: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25' };
          if (isInvest) {
            if (pote.status === 'meta_batida') {
              barColor = 'bg-emerald-500';
              badgeStatus = { txt: 'Meta batida!', cls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35' };
            } else {
              barColor = 'bg-cyan-500';
              badgeStatus = { txt: 'Meta de Aporte', cls: 'bg-cyan-500/10 text-cyan-400 border-cyan-500/25' };
            }
          } else {
            if (pote.status === 'estourado') {
              barColor = 'bg-rose-500';
              badgeStatus = { txt: 'Teto excedido', cls: 'bg-rose-500/15 text-rose-400 border-rose-500/35' };
            } else if (pote.status === 'atencao') {
              barColor = 'bg-amber-500';
              badgeStatus = { txt: 'Atenção', cls: 'bg-amber-500/15 text-amber-400 border-amber-500/35' };
            }
          }

          return (
            <div key={pote.id} className="card-private rounded-2xl overflow-hidden">
              <div className="p-4 space-y-3">
                {/* Linha superior: Nome, % e Botões */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-3 h-9 rounded-full shrink-0"
                      style={{ backgroundColor: pote.cor || '#10b981' }}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="text-xs font-bold text-zinc-100 truncate">{pote.nome}</h3>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-white/[0.06] text-zinc-200 tabular-nums">
                          {pote.percentual}%
                        </span>
                        <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded-md border ${badgeStatus.cls}`}>
                          {badgeStatus.txt}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
                        Meta: <strong className="text-zinc-200">R$ {formatMoneyLocal(pote.metaValor, hideValues)}</strong>
                        {' • '}
                        {isInvest ? 'Aportado' : 'Gasto'}:{' '}
                        <strong className={pote.status === 'estourado' ? 'text-rose-400' : 'text-zinc-100'}>
                          R$ {formatMoneyLocal(pote.realizado, hideValues)}
                        </strong>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPoteEditando(pote)}
                      className="p-1.5 rounded-lg bg-[#181a20] text-zinc-400 hover:text-emerald-400"
                      title="Editar pote"
                    >
                      <Edit size={13} />
                    </button>
                    {resumo.potes.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleExcluirPote(pote.id, pote.nome)}
                        className="p-1.5 rounded-lg bg-[#181a20] text-zinc-400 hover:text-rose-400"
                        title="Remover pote"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Barra de Progresso Inteligente */}
                <div className="space-y-1.5">
                  <div className="h-2 w-full bg-zinc-800/90 rounded-full overflow-hidden">
                    <div
                      style={{ width: `${Math.min(100, pote.usoPct)}%` }}
                      className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                    />
                  </div>
                  <div className="flex justify-between items-center text-[11px]">
                    <span className="text-zinc-400 tabular-nums font-medium">{pote.usoPct}% do planejado</span>
                    {isInvest ? (
                      pote.restante <= 0 ? (
                        <span className="text-emerald-400 font-semibold tabular-nums flex items-center gap-1">
                          <CheckCircle size={12} /> +R$ {formatMoneyLocal(Math.abs(pote.restante), hideValues)} acima da meta
                        </span>
                      ) : (
                        <span className="text-zinc-300 font-medium tabular-nums">
                          Falta aportar R$ {formatMoneyLocal(pote.restante, hideValues)}
                        </span>
                      )
                    ) : pote.restante >= 0 ? (
                      <span className="text-emerald-400 font-semibold tabular-nums">
                        Restam R$ {formatMoneyLocal(pote.restante, hideValues)}
                      </span>
                    ) : (
                      <span className="text-rose-400 font-semibold tabular-nums">
                        Estourou R$ {formatMoneyLocal(Math.abs(pote.restante), hideValues)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Rodapé: Chips de Categorias + Expandir Extrato */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.05]">
                  <div className="flex flex-wrap gap-1 flex-1 min-w-0">
                    {(pote.categorias || []).slice(0, 4).map((cat) => (
                      <span
                        key={cat}
                        className="text-[10px] px-2 py-0.5 rounded-md bg-[#16181f] border border-white/[0.06] text-zinc-400"
                      >
                        {cat}
                      </span>
                    ))}
                    {(pote.categorias || []).length > 4 && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#16181f] text-zinc-500">
                        +{pote.categorias.length - 4}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setPoteExpandido(aberto ? null : pote.id)}
                    className="text-[11px] font-semibold text-zinc-300 hover:text-emerald-400 flex items-center gap-1 shrink-0"
                  >
                    {pote.itens.length} {pote.itens.length === 1 ? 'item' : 'itens'}
                    {aberto ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                  </button>
                </div>
              </div>

              {/* Lista Expansível de Itens do Pote no Mês */}
              {aberto && (
                <div className="bg-[#0d0e13] border-t border-white/[0.06] px-4 py-3 space-y-2">
                  {pote.itens.length === 0 ? (
                    <p className="text-[11px] text-zinc-500 text-center py-2">
                      Nenhum lançamento neste pote em {mesNome}.
                    </p>
                  ) : (
                    pote.itens.map((it) => (
                      <div
                        key={it.id}
                        className="flex items-center justify-between gap-2 py-1.5 border-b border-white/[0.04] last:border-b-0 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-zinc-200 truncate">{it.desc}</p>
                          <p className="text-[10px] text-zinc-500">
                            {it.categoria} • {it.meio || 'Conta'} {it.data ? `• ${it.data}` : ''}
                          </p>
                        </div>
                        <span className="font-semibold text-zinc-100 tabular-nums shrink-0">
                          R$ {formatMoneyLocal(it.valor, hideValues)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Modal de Criar / Editar Pote */}
      {poteEditando && (
        <PoteEditorModal
          poteInicial={poteEditando.novo ? null : poteEditando}
          rendaBase={resumo.rendaBase}
          somaOutrosPct={
            poteEditando.novo
              ? resumo.somaPercentuais
              : Number((resumo.somaPercentuais - Number(poteEditando.percentual || 0)).toFixed(1))
          }
          todasCategorias={todasCategorias}
          onClose={() => setPoteEditando(null)}
          onSave={handleSalvarPote}
        />
      )}
    </div>
  );
}

// =========================================================
// MODAL DE EDIÇÃO / CRIAÇÃO DE POTE DE ORÇAMENTO
// =========================================================
function PoteEditorModal({ poteInicial, rendaBase, somaOutrosPct, todasCategorias, onClose, onSave }) {
  const [nome, setNome] = useState(poteInicial?.nome || '');
  const [percentual, setPercentual] = useState(
    poteInicial ? Number(poteInicial.percentual || 10) : Math.max(5, Math.min(30, Math.round(100 - somaOutrosPct) || 10))
  );
  const [tipo, setTipo] = useState(poteInicial?.tipo || 'gasto');
  const [cor, setCor] = useState(poteInicial?.cor || CORES_POTES[0]);
  const [categorias, setCategorias] = useState(Array.isArray(poteInicial?.categorias) ? poteInicial.categorias : []);
  const [novaCatInput, setNovaCatInput] = useState('');

  const valorPrevisto = Number(((rendaBase * Number(percentual || 0)) / 100).toFixed(2));
  const totalSimulado = Number((somaOutrosPct + Number(percentual || 0)).toFixed(1));

  const toggleCat = (cat) => {
    setCategorias((prev) =>
      prev.some((c) => normTxt(c) === normTxt(cat))
        ? prev.filter((c) => normTxt(c) !== normTxt(cat))
        : [...prev, cat]
    );
  };

  const addCatPersonalizada = () => {
    const clean = novaCatInput.trim();
    if (!clean) return;
    if (!categorias.some((c) => normTxt(c) === normTxt(clean))) {
      setCategorias((prev) => [...prev, clean]);
    }
    setNovaCatInput('');
  };

  const listaChips = useMemo(() => {
    const s = new Set([...todasCategorias, ...categorias]);
    return Array.from(s);
  }, [todasCategorias, categorias]);

  const inputCls =
    'w-full bg-[#181a20] border border-[#272a34] rounded-xl p-3 text-xs font-medium text-zinc-100 outline-none focus:border-emerald-500/50';

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-[310] flex items-end md:items-center justify-center p-2 md:p-4">
      <div className="bg-[#121318] border border-[#1f2128] rounded-2xl p-5 w-full max-w-md max-h-[92vh] overflow-y-auto shadow-2xl space-y-4 animate-modal-in">
        <div className="flex justify-between items-center border-b border-[#1f2128] pb-3">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              {poteInicial ? `Editar Pote: ${poteInicial.nome}` : 'Novo Pote de Orçamento'}
            </h3>
            <p className="text-[11px] text-zinc-400">Defina a fatia percentual da sua renda e as categorias vinculadas</p>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg bg-[#181a20] text-zinc-400 hover:text-white">
            <X size={17} />
          </button>
        </div>

        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!nome.trim()) return;
            onSave({
              id: poteInicial?.id || `pote_${Date.now()}`,
              nome: nome.trim(),
              percentual: Math.max(1, Math.min(100, Number(percentual) || 1)),
              tipo,
              cor,
              categorias
            });
          }}
        >
          {/* Tipo do Pote */}
          <div className="grid grid-cols-2 gap-1.5 bg-[#0d0e13] p-1 rounded-xl border border-[#1f2128]">
            <button
              type="button"
              onClick={() => setTipo('gasto')}
              className={`py-2 rounded-lg text-xs font-semibold transition-all ${
                tipo === 'gasto' ? 'bg-emerald-600 text-white' : 'text-zinc-400'
              }`}
            >
              Limite de Gasto
            </button>
            <button
              type="button"
              onClick={() => setTipo('investimento')}
              className={`py-2 rounded-lg text-xs font-semibold transition-all ${
                tipo === 'investimento' ? 'bg-emerald-600 text-white' : 'text-zinc-400'
              }`}
            >
              Meta de Investimento
            </button>
          </div>

          {/* Nome */}
          <div>
            <label className="text-[11px] text-zinc-400 block mb-1">Nome do Pote *</label>
            <input
              type="text"
              placeholder="Ex: Lazer, Contas Fixas, Reserva de Emergência"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              className={inputCls}
              required
            />
          </div>

          {/* Percentual + Prévia R$ */}
          <div className="bg-[#16181f] border border-[#222530] rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-zinc-200 flex items-center gap-1.5">
                <Sliders size={13} className="text-emerald-400" /> Fatia da Renda (%)
              </label>
              <span className="text-xs font-bold text-emerald-400 tabular-nums">
                = R$ {formatMoneyLocal(valorPrevisto)} / mês
              </span>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={1}
                max={80}
                step={1}
                value={Math.min(80, Number(percentual) || 1)}
                onChange={(e) => setPercentual(Number(e.target.value))}
                className="flex-1 accent-emerald-500 cursor-pointer"
              />
              <div className="flex items-center bg-[#121318] border border-[#272a34] rounded-xl px-2.5 py-1.5 w-20">
                <input
                  type="number"
                  min={1}
                  max={100}
                  step="0.5"
                  value={percentual}
                  onChange={(e) => setPercentual(e.target.value)}
                  className="w-full bg-transparent text-xs font-bold text-white outline-none text-right"
                />
                <span className="text-xs text-zinc-400 ml-0.5">%</span>
              </div>
            </div>
            <p
              className={`text-[10px] font-medium ${
                Math.abs(totalSimulado - 100) < 0.1
                  ? 'text-emerald-400'
                  : totalSimulado > 100
                    ? 'text-rose-400'
                    : 'text-amber-400'
              }`}
            >
              Total somando todos os potes: {totalSimulado}%{' '}
              {Math.abs(totalSimulado - 100) < 0.1
                ? '(Perfeito: 100%!)'
                : totalSimulado > 100
                  ? `(Passou +${Number((totalSimulado - 100).toFixed(1))}%)`
                  : `(Restam ${Number((100 - totalSimulado).toFixed(1))}% livres)`}
            </p>
          </div>

          {/* Cor */}
          <div>
            <label className="text-[11px] text-zinc-400 block mb-1.5">Cor do Pote</label>
            <div className="flex gap-2">
              {CORES_POTES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCor(c)}
                  style={{ backgroundColor: c }}
                  className={`w-7 h-7 rounded-full transition-all ${
                    cor === c ? 'ring-2 ring-white ring-offset-2 ring-offset-[#121318] scale-110' : 'opacity-65 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Categorias Vinculadas */}
          <div className="space-y-2">
            <label className="text-[11px] text-zinc-400 flex items-center gap-1.5">
              <Tag size={12} className="text-emerald-400" /> Categorias que somam neste pote ({categorias.length})
            </label>
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-2 bg-[#0d0e13] border border-[#1f2128] rounded-xl">
              {listaChips.map((cat) => {
                const ativo = categorias.some((c) => normTxt(c) === normTxt(cat));
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCat(cat)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition-all ${
                      ativo
                        ? 'bg-emerald-600/20 border-emerald-500/50 text-emerald-300'
                        : 'bg-[#16181f] border-[#222530] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {ativo ? '✓ ' : '+ '}
                    {cat}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Adicionar categoria personalizada (ex: Pets, Viagem)"
                value={novaCatInput}
                onChange={(e) => setNovaCatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCatPersonalizada();
                  }
                }}
                className={`flex-1 ${inputCls}`}
              />
              <button
                type="button"
                onClick={addCatPersonalizada}
                className="px-3 rounded-xl bg-[#181a20] border border-[#272a34] text-emerald-400 text-xs font-semibold"
              >
                Adicionar
              </button>
            </div>
          </div>

          <div className="flex gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="flex-1 py-3 rounded-xl bg-[#181a20] text-zinc-300 text-xs font-medium">
              Cancelar
            </button>
            <button type="submit" className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold">
              {poteInicial ? 'Salvar Pote' : 'Criar Pote'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
