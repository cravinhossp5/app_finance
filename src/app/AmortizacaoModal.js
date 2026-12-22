"use client";

import { useState, useMemo } from 'react';
import {
  X, Zap, TrendingUp, Calculator, CheckCircle, ArrowDownRight, Sparkles, Scale
} from 'lucide-react';
import {
  taxaAnualParaMensal,
  taxaMensalParaAnual,
  calcularSaldoPresente,
  simularAmortizacao,
  compararAmortizarVsInvestir
} from '../lib/financeMath';

const fmt = (v) =>
  Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function AmortizacaoModal({
  contrato,
  parcelasPendentes = [],
  cdiMensal = 0.0115,
  bancos = [],
  onClose,
  onConfirmarAmortizacao
}) {
  const nRestantesBase =
    parcelasPendentes.length > 0
      ? parcelasPendentes.length
      : Math.max(1, Number(contrato.parcelasRestantes || contrato.qtdParcelasTotal || 12));

  const parcelaBase =
    Number(contrato.valorParcelaPadrao) ||
    (parcelasPendentes[0] ? Number(parcelasPendentes[0].valor || 0) : 0) ||
    (nRestantesBase > 0 ? Number(contrato.saldoDevedor || contrato.valorTotal || 0) / nRestantesBase : 0);

  const [sistema, setSistema] = useState(contrato.sistemaAmortizacao || 'PRICE');
  const [tipoTaxaInput, setTipoTaxaInput] = useState('mensal'); // 'mensal' | 'anual'
  const [taxaMensalPct, setTaxaMensalPct] = useState(
    Number(contrato.taxaJurosMensal) > 0
      ? Number(contrato.taxaJurosMensal)
      : (contrato.ehImovel ? 0.85 : 1.45)
  );
  const [valorParcela, setValorParcela] = useState(Number(parcelaBase.toFixed(2)) || 0);
  const [nRestantes, setNRestantes] = useState(nRestantesBase);

  const [modo, setModo] = useState('adiantar_parcelas'); // 'adiantar_parcelas' | 'amortizar_valor'
  const [estrategia, setEstrategia] = useState('reduzir_prazo'); // 'reduzir_prazo' | 'reduzir_parcela'
  const [qtdAdiantar, setQtdAdiantar] = useState(Math.min(3, nRestantesBase));
  const [valorExtra, setValorExtra] = useState(Math.round(parcelaBase * 2) || 2000);
  const [descontoManualPct, setDescontoManualPct] = useState(5);
  const [valorBancoReal, setValorBancoReal] = useState(''); // opcional se o banco der um boleto com valor exato diferente

  // Opções do Comparador "Amortizar vs. Investir"
  const [pctCdi, setPctCdi] = useState(110);
  const [isentoIR, setIsentoIR] = useState(false);

  // Opções de Execução
  const [contaOrigem, setContaOrigem] = useState(bancos[0]?.nome || 'Itau');
  const [lancarNoCaixa, setLancarNoCaixa] = useState(true);
  const [quitarParcelasFuturas, setQuitarParcelasFuturas] = useState(parcelasPendentes.length > 0);
  const [salvando, setSalvando] = useState(false);

  const saldoInfo = useMemo(() => {
    return calcularSaldoPresente({
      parcelasRestantes: nRestantes,
      valorParcela,
      taxaMensalPct,
      sistema,
      saldoInformado: Number(contrato.saldoDevedor || contrato.valorTotal || 0)
    });
  }, [nRestantes, valorParcela, taxaMensalPct, sistema, contrato.saldoDevedor, contrato.valorTotal]);

  const simulacao = useMemo(() => {
    const base = simularAmortizacao({
      modo,
      estrategia,
      sistema,
      parcelasRestantes: nRestantes,
      valorParcela,
      taxaMensalPct,
      saldoInformado: saldoInfo.saldoPresente,
      qtdAdiantar,
      valorExtra,
      descontoManualPct
    });

    const overridePago = parseFloat(String(valorBancoReal).replace(',', '.'));
    if (modo === 'adiantar_parcelas' && !isNaN(overridePago) && overridePago > 0) {
      const econReal = Math.max(0, base.valorNominalAbatido - overridePago);
      return {
        ...base,
        valorPagoHoje: Number(overridePago.toFixed(2)),
        jurosEconomizados: Number(econReal.toFixed(2)),
        descontoMedioPct:
          base.valorNominalAbatido > 0
            ? Number(((econReal / base.valorNominalAbatido) * 100).toFixed(2))
            : 0
      };
    }
    return base;
  }, [
    modo,
    estrategia,
    sistema,
    nRestantes,
    valorParcela,
    taxaMensalPct,
    saldoInfo.saldoPresente,
    qtdAdiantar,
    valorExtra,
    descontoManualPct,
    valorBancoReal
  ]);

  const comparador = useMemo(() => {
    return compararAmortizarVsInvestir({
      valorDesembolso: simulacao.valorPagoHoje,
      jurosEconomizados: simulacao.jurosEconomizados,
      prazoMesesRef: simulacao.prazoMedioRefMeses,
      taxaFinanciamentoMensalPct: taxaMensalPct,
      cdiMensalDecimal: cdiMensal,
      pctCdi,
      isentoIR
    });
  }, [simulacao, taxaMensalPct, cdiMensal, pctCdi, isentoIR]);

  const taxaAnualDisplay = Number(taxaMensalParaAnual(taxaMensalPct).toFixed(2));
  const inputCls =
    'w-full bg-[#181a20] border border-[#272a34] rounded-xl p-2.5 text-xs font-semibold text-zinc-100 outline-none focus:border-emerald-500/50';

  const handleConfirmar = async () => {
    if (simulacao.valorPagoHoje <= 0) return;
    setSalvando(true);
    try {
      await onConfirmarAmortizacao({
        dividaId: contrato.id,
        sistemaAmortizacao: sistema,
        taxaJurosMensal: Number(taxaMensalPct) || 0,
        taxaJurosAnual: taxaAnualDisplay,
        valorParcelaPadrao: Number(valorParcela) || 0,
        modo: simulacao.modo,
        estrategia: simulacao.estrategia,
        valorPago: simulacao.valorPagoHoje,
        valorNominalAbatido: simulacao.valorNominalAbatido,
        jurosEconomizados: simulacao.jurosEconomizados,
        parcelasAbatidas: simulacao.parcelasEliminadas,
        novaParcela: simulacao.novaParcela,
        contaOrigem,
        lancarNoCaixa,
        quitarParcelasFuturas,
        parcelasParaQuitarIds:
          quitarParcelasFuturas && simulacao.parcelasEliminadas > 0
            ? parcelasPendentes
                .slice(-simulacao.parcelasEliminadas)
                .map((p) => p.id)
                .filter(Boolean)
            : []
      });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-[320] flex items-end md:items-center justify-center p-2 md:p-4">
      <div className="bg-[#121318] border border-[#1f2128] rounded-2xl w-full max-w-lg max-h-[93vh] flex flex-col shadow-2xl overflow-hidden animate-modal-in">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#1f2128] flex justify-between items-center bg-[#0d0e13]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
              <Zap size={18} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">Adiantar Parcelas & Amortizar</h3>
              <p className="text-[11px] text-zinc-400 truncate max-w-[260px]">
                {contrato.nome} • {nRestantes}x restantes
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg bg-[#181a20] text-zinc-400 hover:text-white">
            <X size={17} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* 1. Parâmetros do Financiamento (PRICE / SAC / Taxa) */}
          <div className="bg-[#16181f] border border-[#222530] rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-zinc-300 flex items-center gap-1.5">
                <Calculator size={13} className="text-emerald-400" /> Taxa & Sistema do Contrato
              </span>
              <span className="text-[10px] text-zinc-400">
                {taxaMensalPct.toFixed(2)}% a.m. ({taxaAnualDisplay}% a.a.)
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 bg-[#0d0e13] p-1 rounded-xl border border-[#1f2128]">
              {[
                { id: 'PRICE', label: 'PRICE (Fixa)' },
                { id: 'SAC', label: 'SAC' },
                { id: 'SEM_JUROS', label: 'Sem Juros' }
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSistema(s.id)}
                  className={`py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                    sistema === s.id ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[10px] text-zinc-400 block mb-1">Parcela Atual (R$)</label>
                <input
                  type="number"
                  step="any"
                  value={valorParcela}
                  onChange={(e) => setValorParcela(Number(e.target.value) || 0)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="text-[10px] text-zinc-400 block mb-1">Restantes</label>
                <input
                  type="number"
                  min={1}
                  max={420}
                  value={nRestantes}
                  onChange={(e) => {
                    const v = Math.max(1, parseInt(e.target.value, 10) || 1);
                    setNRestantes(v);
                    if (qtdAdiantar > v) setQtdAdiantar(v);
                  }}
                  className={inputCls}
                />
              </div>
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-[10px] text-zinc-400">
                    {sistema === 'SEM_JUROS' ? 'Desc. %' : (tipoTaxaInput === 'mensal' ? 'Juros % a.m.' : 'Juros % a.a.')}
                  </label>
                  {sistema !== 'SEM_JUROS' && (
                    <button
                      type="button"
                      onClick={() => setTipoTaxaInput(tipoTaxaInput === 'mensal' ? 'anual' : 'mensal')}
                      className="text-[9px] text-emerald-400 underline"
                    >
                      {tipoTaxaInput === 'mensal' ? 'p/ ano' : 'p/ mês'}
                    </button>
                  )}
                </div>
                {sistema === 'SEM_JUROS' ? (
                  <input
                    type="number"
                    step="any"
                    value={descontoManualPct}
                    onChange={(e) => setDescontoManualPct(Number(e.target.value) || 0)}
                    className={inputCls}
                  />
                ) : tipoTaxaInput === 'mensal' ? (
                  <input
                    type="number"
                    step="0.01"
                    value={taxaMensalPct}
                    onChange={(e) => setTaxaMensalPct(Math.max(0, Number(e.target.value) || 0))}
                    className={inputCls}
                  />
                ) : (
                  <input
                    type="number"
                    step="0.1"
                    value={taxaAnualDisplay}
                    onChange={(e) => setTaxaMensalPct(Number(taxaAnualParaMensal(Number(e.target.value) || 0).toFixed(4)))}
                    className={inputCls}
                  />
                )}
              </div>
            </div>

            {saldoInfo.jurosFuturosEmbutidos > 0 && (
              <div className="flex justify-between text-[10px] text-zinc-400 bg-[#121318] px-3 py-2 rounded-lg border border-[#1f2128]">
                <span>Saldo Presente (Quitação Hoje): <strong className="text-zinc-200">R$ {fmt(saldoInfo.saldoPresente)}</strong></span>
                <span className="text-amber-400">Juros futuros: R$ {fmt(saldoInfo.jurosFuturosEmbutidos)}</span>
              </div>
            )}
          </div>

          {/* 2. Modo de Simulação */}
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-1.5 bg-[#0d0e13] p-1 rounded-xl border border-[#1f2128]">
              <button
                type="button"
                onClick={() => setModo('adiantar_parcelas')}
                className={`py-2 rounded-lg text-xs font-semibold transition-all ${
                  modo === 'adiantar_parcelas' ? 'bg-emerald-600 text-white' : 'text-zinc-400'
                }`}
              >
                Adiantar Parcelas (Fim → Início)
              </button>
              <button
                type="button"
                onClick={() => setModo('amortizar_valor')}
                className={`py-2 rounded-lg text-xs font-semibold transition-all ${
                  modo === 'amortizar_valor' ? 'bg-emerald-600 text-white' : 'text-zinc-400'
                }`}
              >
                Amortizar Valor Livre (R$)
              </button>
            </div>

            {modo === 'adiantar_parcelas' ? (
              <div className="bg-[#16181f] border border-[#222530] rounded-xl p-4 space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-semibold text-zinc-200">Quantas parcelas finais adiantar?</span>
                  <span className="text-sm font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-lg">
                    {qtdAdiantar} {qtdAdiantar === 1 ? 'parcela' : 'parcelas'}
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={Math.max(1, nRestantes)}
                  value={qtdAdiantar}
                  onChange={(e) => {
                    setQtdAdiantar(Number(e.target.value));
                    setValorBancoReal('');
                  }}
                  className="w-full accent-emerald-500"
                />
                <div className="flex justify-between gap-1.5">
                  {[1, 2, 3, 6, 12].filter((k) => k <= nRestantes).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setQtdAdiantar(k);
                        setValorBancoReal('');
                      }}
                      className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold border ${
                        qtdAdiantar === k
                          ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-400'
                          : 'bg-[#121318] border-[#1f2128] text-zinc-400'
                      }`}
                    >
                      {k}x
                    </button>
                  ))}
                </div>
                <div>
                  <label className="text-[10px] text-zinc-400 block mb-1">
                    Valor exato cobrado pelo banco hoje (opcional — deixe vazio p/ cálculo automático)
                  </label>
                  <input
                    type="number"
                    step="any"
                    placeholder={`Calculado: R$ ${fmt(simulacao.valorPagoHoje)}`}
                    value={valorBancoReal}
                    onChange={(e) => setValorBancoReal(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>
            ) : (
              <div className="bg-[#16181f] border border-[#222530] rounded-xl p-4 space-y-3">
                <div>
                  <label className="text-[11px] text-zinc-300 font-semibold block mb-1">
                    Quanto você quer amortizar hoje? (R$)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={valorExtra}
                    onChange={(e) => setValorExtra(Number(e.target.value) || 0)}
                    className={`${inputCls} text-sm`}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEstrategia('reduzir_prazo')}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      estrategia === 'reduzir_prazo'
                        ? 'bg-emerald-600/15 border-emerald-500/40 text-emerald-400'
                        : 'bg-[#121318] border-[#1f2128] text-zinc-400'
                    }`}
                  >
                    <span className="text-xs font-semibold block">Reduzir Prazo</span>
                    <span className="text-[10px] opacity-80">Elimina últimas parcelas (maior economia)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEstrategia('reduzir_parcela')}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      estrategia === 'reduzir_parcela'
                        ? 'bg-emerald-600/15 border-emerald-500/40 text-emerald-400'
                        : 'bg-[#121318] border-[#1f2128] text-zinc-400'
                    }`}
                  >
                    <span className="text-xs font-semibold block">Reduzir Parcela</span>
                    <span className="text-[10px] opacity-80">Alivia o valor mensal mantendo o prazo</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 3. Resultado da Simulação */}
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-4 space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                <Sparkles size={14} /> Resultado do Adiantamento
              </span>
              {simulacao.descontoMedioPct > 0 && (
                <span className="text-[11px] font-bold bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded-md">
                  -{simulacao.descontoMedioPct}% de desconto
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-[#121318] p-3 rounded-xl border border-[#1f2128]">
                <span className="text-[10px] text-zinc-400 block">Você desembolsa hoje</span>
                <span className="text-base font-bold text-zinc-100 tabular-nums">
                  R$ {fmt(simulacao.valorPagoHoje)}
                </span>
                <span className="text-[10px] text-zinc-500 block">
                  Abate R$ {fmt(simulacao.valorNominalAbatido)} nominais
                </span>
              </div>
              <div className="bg-[#121318] p-3 rounded-xl border border-emerald-500/25 text-right">
                <span className="text-[10px] text-emerald-400 block">Juros Economizados</span>
                <span className="text-base font-bold text-emerald-400 tabular-nums">
                  +R$ {fmt(simulacao.jurosEconomizados)}
                </span>
                <span className="text-[10px] text-zinc-400 block">
                  {simulacao.parcelasEliminadas > 0
                    ? `Elimina ${simulacao.parcelasEliminadas} parcela(s)`
                    : simulacao.reducaoParcelaMensal > 0
                      ? `-R$ ${fmt(simulacao.reducaoParcelaMensal)}/mês`
                      : 'Economia líquida direta'}
                </span>
              </div>
            </div>

            <div className="flex justify-between text-[11px] text-zinc-300 pt-1">
              <span>Novo prazo: <strong>{simulacao.novoPrazo}x</strong></span>
              <span>Nova parcela: <strong>R$ {fmt(simulacao.novaParcela)}</strong></span>
              <span>Saldo: <strong>R$ {fmt(simulacao.novoSaldoPresente)}</strong></span>
            </div>
          </div>

          {/* 4. Comparador Inteligente: Amortizar Financiamento vs. Investir no CDI */}
          {comparador && (
            <div className="bg-[#16181f] border border-[#222530] rounded-2xl p-4 space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                  <Scale size={14} className="text-blue-400" /> Amortizar vs. Investir (CDI ao vivo)
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                    comparador.recomendacao === 'AMORTIZAR'
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-blue-500/15 text-blue-400'
                  }`}
                >
                  {comparador.recomendacao === 'AMORTIZAR'
                    ? `Compensa Amortizar (+R$ ${fmt(comparador.vantagemReais)})`
                    : `Compensa Investir (+R$ ${fmt(comparador.vantagemReais)})`}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center gap-1.5 bg-[#121318] border border-[#1f2128] rounded-lg px-2.5 py-1.5">
                  <span className="text-[10px] text-zinc-400">Aplicação:</span>
                  <input
                    type="number"
                    value={pctCdi}
                    onChange={(e) => setPctCdi(Number(e.target.value) || 100)}
                    className="w-12 bg-transparent text-xs font-bold text-emerald-400 text-right outline-none"
                  />
                  <span className="text-[10px] text-zinc-400">% CDI</span>
                </div>
                <button
                  type="button"
                  onClick={() => setIsentoIR(!isentoIR)}
                  className={`px-2.5 py-1.5 rounded-lg text-[10px] font-semibold border ${
                    isentoIR
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                      : 'bg-[#121318] border-[#1f2128] text-zinc-400'
                  }`}
                >
                  {isentoIR ? 'LCI/LCA (Isento IR)' : `CDB (IR ${comparador.aliquotaIRPct}%)`}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-[#121318] p-2.5 rounded-xl border border-[#1f2128]">
                  <span className="text-[10px] text-zinc-400 block">Economia Amortizando</span>
                  <span className="font-bold text-emerald-400 tabular-nums">
                    +R$ {fmt(comparador.jurosEconomizados)}
                  </span>
                  <span className="text-[10px] text-zinc-500 block">
                    Custo dívida: {comparador.taxaFinAnualPct}% a.a.
                  </span>
                </div>
                <div className="bg-[#121318] p-2.5 rounded-xl border border-[#1f2128] text-right">
                  <span className="text-[10px] text-zinc-400 block">Lucro Líq. Investindo ({comparador.prazoMesesRef}m)</span>
                  <span className="font-bold text-blue-400 tabular-nums">
                    +R$ {fmt(comparador.rendimentoLiquidoInv)}
                  </span>
                  <span className="text-[10px] text-zinc-500 block">
                    Rendimento líq.: {comparador.taxaInvAnualLiquidaPct}% a.a.
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* 5. Opções de Gravação */}
          <div className="bg-[#16181f] border border-[#222530] rounded-xl p-3.5 space-y-2.5">
            <div className="grid grid-cols-2 gap-2 items-center">
              <span className="text-[11px] text-zinc-300 font-medium">Conta usada no pagamento:</span>
              <select
                value={contaOrigem}
                onChange={(e) => setContaOrigem(e.target.value)}
                className={inputCls}
              >
                {bancos.map((b, idx) => (
                  <option key={idx} value={b.nome || b}>
                    {b.nome || b}
                  </option>
                ))}
                <option value="Pix / Conta">Pix / Conta</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setLancarNoCaixa(!lancarNoCaixa)}
              className={`w-full py-2 px-3 rounded-xl text-[11px] font-medium border flex justify-between items-center ${
                lancarNoCaixa
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                  : 'bg-[#121318] border-[#1f2128] text-zinc-400'
              }`}
            >
              <span>Lançar desembolso (R$ {fmt(simulacao.valorPagoHoje)}) no mês atual</span>
              <span>{lancarNoCaixa ? 'Sim' : 'Não'}</span>
            </button>

            {parcelasPendentes.length > 0 && simulacao.parcelasEliminadas > 0 && (
              <button
                type="button"
                onClick={() => setQuitarParcelasFuturas(!quitarParcelasFuturas)}
                className={`w-full py-2 px-3 rounded-xl text-[11px] font-medium border flex justify-between items-center ${
                  quitarParcelasFuturas
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                    : 'bg-[#121318] border-[#1f2128] text-zinc-400'
                }`}
              >
                <span>
                  Quitar automaticamente as últimas {Math.min(simulacao.parcelasEliminadas, parcelasPendentes.length)} parcelas agendadas
                </span>
                <span>{quitarParcelasFuturas ? 'Sim' : 'Não'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Footer Confirmar */}
        <div className="px-5 py-3.5 border-t border-[#1f2128] bg-[#0d0e13] flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 rounded-xl bg-[#181a20] text-zinc-300 text-xs font-medium"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={salvando || simulacao.valorPagoHoje <= 0}
            onClick={handleConfirmar}
            className="flex-[1.5] py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <CheckCircle size={15} />
            {salvando ? 'Registrando amortização...' : `Confirmar Adiantamento (R$ ${fmt(simulacao.valorPagoHoje)})`}
          </button>
        </div>
      </div>
    </div>
  );
}
