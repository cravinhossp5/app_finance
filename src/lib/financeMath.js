// Motor Matemático de Financiamentos, Amortização Extraordinária (PRICE / SAC / Sem Juros)
// e Comparador "Amortizar Financiamento vs. Investir no CDI"

export function taxaAnualParaMensal(taxaAnualPct) {
  const aa = Number(taxaAnualPct) || 0;
  if (aa <= 0) return 0;
  return (Math.pow(1 + aa / 100, 1 / 12) - 1) * 100;
}

export function taxaMensalParaAnual(taxaMensalPct) {
  const am = Number(taxaMensalPct) || 0;
  if (am <= 0) return 0;
  return (Math.pow(1 + am / 100, 12) - 1) * 100;
}

export function calcularTaxaImplicitaPrice(saldoDevedor, valorParcela, nParcelas) {
  const pv = Number(saldoDevedor) || 0;
  const pmt = Number(valorParcela) || 0;
  const n = Math.max(1, parseInt(nParcelas, 10) || 1);
  if (pv <= 0 || pmt <= 0 || pmt * n <= pv) return 0;

  let low = 0.00001;
  let high = 0.15; // até 15% a.m.
  for (let iter = 0; iter < 50; iter++) {
    const mid = (low + high) / 2;
    const calcPv = pmt * ((1 - Math.pow(1 + mid, -n)) / mid);
    if (calcPv > pv) low = mid;
    else high = mid;
  }
  return Number((((low + high) / 2) * 100).toFixed(4));
}

export function calcularSaldoPresente({
  parcelasRestantes,
  valorParcela,
  taxaMensalPct = 0,
  sistema = 'PRICE',
  saldoInformado = 0
}) {
  const n = Math.max(0, parseInt(parcelasRestantes, 10) || 0);
  const pmt = Number(valorParcela) || 0;
  const i = (Number(taxaMensalPct) || 0) / 100;
  const nominalRestante = n * pmt;

  if (n === 0) {
    return { saldoPresente: 0, nominalRestante: 0, jurosFuturosEmbutidos: 0 };
  }

  if (sistema === 'SEM_JUROS' || i <= 0) {
    const base = saldoInformado > 0 ? saldoInformado : nominalRestante;
    return { saldoPresente: base, nominalRestante: base, jurosFuturosEmbutidos: 0 };
  }

  if (sistema === 'SAC') {
    const pv = saldoInformado > 0 ? saldoInformado : (pmt * n) / (1 + i * ((n + 1) / 2));
    const jurosFuturos = pv * i * ((n + 1) / 2);
    return {
      saldoPresente: Number(pv.toFixed(2)),
      nominalRestante: Number((pv + jurosFuturos).toFixed(2)),
      jurosFuturosEmbutidos: Number(jurosFuturos.toFixed(2))
    };
  }

  // PRICE
  const pv = pmt > 0 ? pmt * ((1 - Math.pow(1 + i, -n)) / i) : saldoInformado;
  const jurosFuturos = Math.max(0, nominalRestante - pv);
  return {
    saldoPresente: Number(pv.toFixed(2)),
    nominalRestante: Number(nominalRestante.toFixed(2)),
    jurosFuturosEmbutidos: Number(jurosFuturos.toFixed(2))
  };
}

/**
 * Simula adiantamento de N parcelas (de trás pra frente, padrão CDC / Bancos Brasil)
 * ou amortização extraordinária por valor livre (Reduzir Prazo vs. Reduzir Parcela).
 */
export function simularAmortizacao({
  modo = 'adiantar_parcelas', // 'adiantar_parcelas' | 'amortizar_valor'
  estrategia = 'reduzir_prazo', // 'reduzir_prazo' | 'reduzir_parcela'
  sistema = 'PRICE', // 'PRICE' | 'SAC' | 'SEM_JUROS'
  parcelasRestantes = 36,
  valorParcela = 0,
  taxaMensalPct = 0,
  saldoInformado = 0,
  qtdAdiantar = 1,
  valorExtra = 0,
  descontoManualPct = 0
}) {
  const n = Math.max(1, parseInt(parcelasRestantes, 10) || 1);
  const pmt = Number(valorParcela) || 0;
  const i = Math.max(0, Number(taxaMensalPct) || 0) / 100;
  const { saldoPresente, nominalRestante } = calcularSaldoPresente({
    parcelasRestantes: n,
    valorParcela: pmt,
    taxaMensalPct,
    sistema,
    saldoInformado
  });

  // -----------------------------------------------------------------
  // MODO 1: ADIANTAR N PARCELAS (DE TRÁS PRA FRENTE COM DESCONTO)
  // -----------------------------------------------------------------
  if (modo === 'adiantar_parcelas') {
    const k = Math.min(n, Math.max(1, parseInt(qtdAdiantar, 10) || 1));
    const novoPrazo = Math.max(0, n - k);

    if (sistema === 'SEM_JUROS' || i <= 0) {
      const desc = Math.min(80, Math.max(0, Number(descontoManualPct) || 0)) / 100;
      const valorNominalAbatido = k * pmt;
      const valorPagoHoje = valorNominalAbatido * (1 - desc);
      const jurosEconomizados = Math.max(0, valorNominalAbatido - valorPagoHoje);
      const novoSaldo = Math.max(0, saldoPresente - valorNominalAbatido);
      return {
        modo,
        estrategia: 'reduzir_prazo',
        valorPagoHoje: Number(valorPagoHoje.toFixed(2)),
        valorNominalAbatido: Number(valorNominalAbatido.toFixed(2)),
        jurosEconomizados: Number(jurosEconomizados.toFixed(2)),
        descontoMedioPct: valorNominalAbatido > 0 ? Number(((jurosEconomizados / valorNominalAbatido) * 100).toFixed(2)) : 0,
        parcelasEliminadas: k,
        novoPrazo,
        novaParcela: pmt,
        reducaoParcelaMensal: 0,
        novoSaldoPresente: Number(novoSaldo.toFixed(2)),
        prazoMedioRefMeses: Math.max(1, Math.round(n - (k - 1) / 2))
      };
    }

    if (sistema === 'SAC') {
      const amortMensal = saldoPresente / n;
      const valorPagoHoje = k * amortMensal;
      const jurosEconomizados = k * amortMensal * i * (n - (k - 1) / 2);
      const valorNominalAbatido = valorPagoHoje + jurosEconomizados;
      const novoSaldo = Math.max(0, saldoPresente - valorPagoHoje);
      const novaParcela = novoPrazo > 0 ? amortMensal + novoSaldo * i : 0;
      return {
        modo,
        estrategia: 'reduzir_prazo',
        valorPagoHoje: Number(valorPagoHoje.toFixed(2)),
        valorNominalAbatido: Number(valorNominalAbatido.toFixed(2)),
        jurosEconomizados: Number(jurosEconomizados.toFixed(2)),
        descontoMedioPct: valorNominalAbatido > 0 ? Number(((jurosEconomizados / valorNominalAbatido) * 100).toFixed(2)) : 0,
        parcelasEliminadas: k,
        novoPrazo,
        novaParcela: Number(novaParcela.toFixed(2)),
        reducaoParcelaMensal: Number(Math.max(0, pmt - novaParcela).toFixed(2)),
        novoSaldoPresente: Number(novoSaldo.toFixed(2)),
        prazoMedioRefMeses: Math.max(1, Math.round(n - (k - 1) / 2))
      };
    }

    // PRICE (Art. 52 §2º CDC: desconto composto das últimas k parcelas até a data de hoje)
    let valorPagoHoje = 0;
    for (let t = n - k + 1; t <= n; t++) {
      valorPagoHoje += pmt / Math.pow(1 + i, t);
    }
    const valorNominalAbatido = k * pmt;
    const jurosEconomizados = Math.max(0, valorNominalAbatido - valorPagoHoje);
    const novoSaldo = Math.max(0, saldoPresente - valorPagoHoje);

    return {
      modo,
      estrategia: 'reduzir_prazo',
      valorPagoHoje: Number(valorPagoHoje.toFixed(2)),
      valorNominalAbatido: Number(valorNominalAbatido.toFixed(2)),
      jurosEconomizados: Number(jurosEconomizados.toFixed(2)),
      descontoMedioPct: valorNominalAbatido > 0 ? Number(((jurosEconomizados / valorNominalAbatido) * 100).toFixed(2)) : 0,
      parcelasEliminadas: k,
      novoPrazo,
      novaParcela: novoPrazo > 0 ? pmt : 0,
      reducaoParcelaMensal: 0,
      novoSaldoPresente: Number(novoSaldo.toFixed(2)),
      prazoMedioRefMeses: Math.max(1, Math.round(n - (k - 1) / 2))
    };
  }

  // -----------------------------------------------------------------
  // MODO 2: AMORTIZAÇÃO EXTRAORDINÁRIA POR VALOR LIVRE (R$)
  // -----------------------------------------------------------------
  const pagoHoje = Math.min(saldoPresente, Math.max(0, Number(valorExtra) || 0));
  const novoSaldo = Math.max(0, saldoPresente - pagoHoje);

  if (pagoHoje <= 0) {
    return {
      modo,
      estrategia,
      valorPagoHoje: 0,
      valorNominalAbatido: 0,
      jurosEconomizados: 0,
      descontoMedioPct: 0,
      parcelasEliminadas: 0,
      novoPrazo: n,
      novaParcela: pmt,
      reducaoParcelaMensal: 0,
      novoSaldoPresente: saldoPresente,
      prazoMedioRefMeses: n
    };
  }

  if (sistema === 'SEM_JUROS' || i <= 0) {
    const parcelasElim = pmt > 0 ? Math.floor(pagoHoje / pmt) : 0;
    const novoPrazo = estrategia === 'reduzir_prazo' ? Math.max(0, n - parcelasElim) : n;
    const novaParcela = estrategia === 'reduzir_parcela' && n > 0 ? novoSaldo / n : pmt;
    return {
      modo,
      estrategia,
      valorPagoHoje: Number(pagoHoje.toFixed(2)),
      valorNominalAbatido: Number(pagoHoje.toFixed(2)),
      jurosEconomizados: 0,
      descontoMedioPct: 0,
      parcelasEliminadas: estrategia === 'reduzir_prazo' ? parcelasElim : 0,
      novoPrazo,
      novaParcela: Number(novaParcela.toFixed(2)),
      reducaoParcelaMensal: Number(Math.max(0, pmt - novaParcela).toFixed(2)),
      novoSaldoPresente: Number(novoSaldo.toFixed(2)),
      prazoMedioRefMeses: Math.max(1, Math.round(n / 2))
    };
  }

  if (estrategia === 'reduzir_parcela') {
    if (sistema === 'SAC') {
      const novaAmort = novoSaldo / n;
      const jurosAntes = saldoPresente * i * ((n + 1) / 2);
      const jurosDepois = novoSaldo * i * ((n + 1) / 2);
      const jurosEconomizados = Math.max(0, jurosAntes - jurosDepois);
      const novaParcela = novaAmort + novoSaldo * i;
      return {
        modo,
        estrategia,
        valorPagoHoje: Number(pagoHoje.toFixed(2)),
        valorNominalAbatido: Number((pagoHoje + jurosEconomizados).toFixed(2)),
        jurosEconomizados: Number(jurosEconomizados.toFixed(2)),
        descontoMedioPct: (pagoHoje + jurosEconomizados) > 0 ? Number(((jurosEconomizados / (pagoHoje + jurosEconomizados)) * 100).toFixed(2)) : 0,
        parcelasEliminadas: 0,
        novoPrazo: n,
        novaParcela: Number(novaParcela.toFixed(2)),
        reducaoParcelaMensal: Number(Math.max(0, pmt - novaParcela).toFixed(2)),
        novoSaldoPresente: Number(novoSaldo.toFixed(2)),
        prazoMedioRefMeses: n
      };
    }

    // PRICE reduzir parcela
    const fator = (i * Math.pow(1 + i, n)) / (Math.pow(1 + i, n) - 1);
    const novaParcela = novoSaldo > 0 ? novoSaldo * fator : 0;
    const totalDepois = pagoHoje + novaParcela * n;
    const jurosEconomizados = Math.max(0, nominalRestante - totalDepois);
    return {
      modo,
      estrategia,
      valorPagoHoje: Number(pagoHoje.toFixed(2)),
      valorNominalAbatido: Number((pagoHoje + jurosEconomizados).toFixed(2)),
      jurosEconomizados: Number(jurosEconomizados.toFixed(2)),
      descontoMedioPct: (pagoHoje + jurosEconomizados) > 0 ? Number(((jurosEconomizados / (pagoHoje + jurosEconomizados)) * 100).toFixed(2)) : 0,
      parcelasEliminadas: 0,
      novoPrazo: n,
      novaParcela: Number(novaParcela.toFixed(2)),
      reducaoParcelaMensal: Number(Math.max(0, pmt - novaParcela).toFixed(2)),
      novoSaldoPresente: Number(novoSaldo.toFixed(2)),
      prazoMedioRefMeses: n
    };
  }

  // ESTRATÉGIA REDUZIR PRAZO (maior economia de juros!)
  if (sistema === 'SAC') {
    const amortMensal = saldoPresente / n;
    const parcelasEliminadas = Math.min(n, Math.floor(pagoHoje / amortMensal));
    const novoPrazo = Math.max(0, n - parcelasEliminadas);
    const jurosAntes = saldoPresente * i * ((n + 1) / 2);
    const jurosDepois = novoPrazo > 0 ? novoSaldo * i * ((novoPrazo + 1) / 2) : 0;
    const jurosEconomizados = Math.max(0, jurosAntes - jurosDepois);
    const novaParcela = novoPrazo > 0 ? (novoSaldo / novoPrazo) + novoSaldo * i : 0;
    return {
      modo,
      estrategia,
      valorPagoHoje: Number(pagoHoje.toFixed(2)),
      valorNominalAbatido: Number((pagoHoje + jurosEconomizados).toFixed(2)),
      jurosEconomizados: Number(jurosEconomizados.toFixed(2)),
      descontoMedioPct: (pagoHoje + jurosEconomizados) > 0 ? Number(((jurosEconomizados / (pagoHoje + jurosEconomizados)) * 100).toFixed(2)) : 0,
      parcelasEliminadas,
      novoPrazo,
      novaParcela: Number(novaParcela.toFixed(2)),
      reducaoParcelaMensal: Number(Math.max(0, pmt - novaParcela).toFixed(2)),
      novoSaldoPresente: Number(novoSaldo.toFixed(2)),
      prazoMedioRefMeses: Math.max(1, Math.round(n - parcelasEliminadas / 2))
    };
  }

  // PRICE reduzir prazo
  if (novoSaldo <= 0.01) {
    const jurosEconomizados = Math.max(0, nominalRestante - pagoHoje);
    return {
      modo,
      estrategia,
      valorPagoHoje: Number(pagoHoje.toFixed(2)),
      valorNominalAbatido: Number(nominalRestante.toFixed(2)),
      jurosEconomizados: Number(jurosEconomizados.toFixed(2)),
      descontoMedioPct: nominalRestante > 0 ? Number(((jurosEconomizados / nominalRestante) * 100).toFixed(2)) : 0,
      parcelasEliminadas: n,
      novoPrazo: 0,
      novaParcela: 0,
      reducaoParcelaMensal: pmt,
      novoSaldoPresente: 0,
      prazoMedioRefMeses: Math.max(1, Math.round(n / 2))
    };
  }

  const ratio = (novoSaldo * i) / pmt;
  const nNovoExato = ratio < 1 ? -Math.log(1 - ratio) / Math.log(1 + i) : n;
  const novoPrazo = Math.max(1, Math.ceil(nNovoExato));
  const parcelasEliminadas = Math.max(0, n - novoPrazo);
  const totalDepois = pagoHoje + nNovoExato * pmt;
  const jurosEconomizados = Math.max(0, nominalRestante - totalDepois);

  return {
    modo,
    estrategia,
    valorPagoHoje: Number(pagoHoje.toFixed(2)),
    valorNominalAbatido: Number((pagoHoje + jurosEconomizados).toFixed(2)),
    jurosEconomizados: Number(jurosEconomizados.toFixed(2)),
    descontoMedioPct: (pagoHoje + jurosEconomizados) > 0 ? Number(((jurosEconomizados / (pagoHoje + jurosEconomizados)) * 100).toFixed(2)) : 0,
    parcelasEliminadas,
    novoPrazo,
    novaParcela: pmt,
    reducaoParcelaMensal: 0,
    novoSaldoPresente: Number(novoSaldo.toFixed(2)),
    prazoMedioRefMeses: Math.max(1, Math.round(n - parcelasEliminadas / 2))
  };
}

/**
 * Comparador Inteligente: "Amortizar Financiamento vs. Investir no CDI"
 */
export function compararAmortizarVsInvestir({
  valorDesembolso = 0,
  jurosEconomizados = 0,
  prazoMesesRef = 12,
  taxaFinanciamentoMensalPct = 0,
  cdiMensalDecimal = 0.0115,
  pctCdi = 100,
  isentoIR = false
}) {
  const principal = Number(valorDesembolso) || 0;
  const meses = Math.max(1, parseInt(prazoMesesRef, 10) || 1);
  if (principal <= 0) {
    return null;
  }

  const taxaInvMensal = (Number(cdiMensalDecimal) || 0.0115) * ((Number(pctCdi) || 100) / 100);
  const montanteBruto = principal * Math.pow(1 + taxaInvMensal, meses);
  const rendimentoBruto = Math.max(0, montanteBruto - principal);

  const dias = Math.round(meses * 30.416);
  let aliquotaIR = 0;
  if (!isentoIR) {
    if (dias <= 180) aliquotaIR = 0.225;
    else if (dias <= 360) aliquotaIR = 0.20;
    else if (dias <= 720) aliquotaIR = 0.175;
    else aliquotaIR = 0.15;
  }

  const rendimentoLiquido = rendimentoBruto * (1 - aliquotaIR);
  const taxaInvAnualLiquidaPct = (Math.pow(1 + (rendimentoLiquido / principal), 12 / meses) - 1) * 100;
  const taxaFinAnualPct = taxaMensalParaAnual(taxaFinanciamentoMensalPct);

  const diferenca = jurosEconomizados - rendimentoLiquido;
  const recomendacao = diferenca >= 0 ? 'AMORTIZAR' : 'INVESTIR';

  return {
    recomendacao,
    valorDesembolso: Number(principal.toFixed(2)),
    jurosEconomizados: Number(jurosEconomizados.toFixed(2)),
    rendimentoBrutoInv: Number(rendimentoBruto.toFixed(2)),
    rendimentoLiquidoInv: Number(rendimentoLiquido.toFixed(2)),
    aliquotaIRPct: Number((aliquotaIR * 100).toFixed(1)),
    taxaInvAnualLiquidaPct: Number(taxaInvAnualLiquidaPct.toFixed(2)),
    taxaFinAnualPct: Number(taxaFinAnualPct.toFixed(2)),
    vantagemReais: Number(Math.abs(diferenca).toFixed(2)),
    prazoMesesRef: meses
  };
}
