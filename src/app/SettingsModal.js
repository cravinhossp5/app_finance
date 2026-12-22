"use client";

import { useState, useEffect } from 'react';
import {
  X, Sun, Moon, ShieldCheck, CreditCard, Upload, Cpu, Download, Plus, Trash2,
  CheckCircle, Copy, Send, Smartphone, Sparkles, Lock, User, Target, Bookmark, Building2, Edit,
  Bell, Camera, Wallet, Database, RefreshCw, AlertTriangle, Clock, ChevronDown, ChevronUp
} from 'lucide-react';

// =========================================================
// MOTOR DE AUTOCATEGORIZAÇÃO (COM REGRAS PERSONALIZADAS)
// =========================================================
export function detectarCategoriaAuto(texto, regrasPersonalizadas = []) {
  const t = String(texto || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  if (!t || t.length < 2) return "";

  // 1. Prioriza lugares / razões sociais cadastradas pelo usuário
  if (Array.isArray(regrasPersonalizadas)) {
    for (let i = 0; i < regrasPersonalizadas.length; i++) {
      const r = regrasPersonalizadas[i];
      const termo = String(r.termo || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
      if (termo && t.includes(termo)) {
        return r.categoria || "Geral";
      }
    }
  }

  // 2. Regras gerais padrão
  if (/juros de obra|evolucao de obra|construtora|pafil|apartamento|condominio|incc|financiamento|iptu/.test(t)) return "Imóvel / Obra";
  if (/ifood|ifd\*|rappi|ze delivery|burger|mcdonald|bk |lanchonete|fastfood|fast food|pizzaria|acai/.test(t)) return "Fastfood";
  if (/uber|99app|99\*|99 pop|posto|combustivel|gasolina|etanol|shell|ipiranga|petrobras|estacionamento|sem parar|veloe|pedagio|onibus|metro/.test(t)) return "Transporte";
  if (/restaurante|padaria|panificadora|outback|cafe|bar |churrascaria|sushi|doceria/.test(t)) return "Alimentação";
  if (/mercado|supermercado|atacadao|assai|carrefour|pao de acucar|extra|hortifruti|acougue|sacolao/.test(t)) return "Supermercado";
  if (/netflix|spotify|amazon prime|prime video|disney|hbo|max|youtube|google|apple\.com|icloud|chatgpt|openai|claude|internet|vivo|claro|tim|oi /.test(t)) return "Assinaturas";
  if (/drogaria|farmacia|drogasil|raia|pacheco|pague menos|panvel|hospital|clinica|medico|laboratorio|exame|dentista|academia|smartfit|gympass|wellhub/.test(t)) return "Saúde";
  if (/energia|eletrica|enel|cpfl|cemig|light|neoenergia|equatorial|sabesp|saneago|copasa|agua|gas|aluguel/.test(t)) return "Moradia";
  if (/mercadolivre|mercado livre|shopee|amazon|magalu|magazine|shein|aliexpress|casas bahia|americanas|cinema|ingresso|shopping|zara|renner|riachuelo|cea/.test(t)) return "Compras & Lazer";
  return "";
}

export function aplicarRegraLugarNoTexto(texto, regrasPersonalizadas = []) {
  const t = String(texto || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  if (!t || !Array.isArray(regrasPersonalizadas)) return null;
  for (let i = 0; i < regrasPersonalizadas.length; i++) {
    const r = regrasPersonalizadas[i];
    const termo = String(r.termo || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
    if (termo && t.includes(termo)) return r;
  }
  return null;
}

// =========================================================
// PARSER UNIVERSAL DE FATURAS E EXTRATOS (OFX, CSV E TEXTO)
// =========================================================
export function parseExtratoOuFatura(rawText, regrasPersonalizadas = []) {
  const text = String(rawText || "").trim();
  if (!text) return [];
  const resultados = [];

  if (text.toUpperCase().includes("<STMTTRN>")) {
    const blocos = text.split(/<STMTTRN>/i).slice(1);
    blocos.forEach((b, idx) => {
      const amtMatch = b.match(/<TRNAMT>([-0-9.,]+)/i);
      const memoMatch = b.match(/<(?:MEMO|NAME)>([^<\r\n]+)/i);
      const dtMatch = b.match(/<DTPOSTED>(\d{8})/i);

      if (amtMatch && memoMatch) {
        let val = parseFloat(amtMatch[1].replace(',', '.'));
        const descRaw = memoMatch[1].trim();
        if (descRaw.toLowerCase().includes("pagamento recebido") || descRaw.toLowerCase().includes("pagamento de fatura")) return;
        val = Math.abs(val);
        if (val > 0) {
          let dataCompra = "";
          if (dtMatch && dtMatch[1]) {
            const d = dtMatch[1];
            dataCompra = `${d.slice(6, 8)}/${d.slice(4, 6)}/${d.slice(0, 4)}`;
          }
          const regra = aplicarRegraLugarNoTexto(descRaw, regrasPersonalizadas);
          resultados.push({
            id: idx,
            selecionado: true,
            descricao: regra?.nomeExibicao || descRaw,
            valor: Number(val.toFixed(2)),
            categoria: regra?.categoria || detectarCategoriaAuto(descRaw, regrasPersonalizadas) || "Geral",
            dataCompra
          });
        }
      }
    });
    return resultados;
  }

  const linhas = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  linhas.forEach((linha, idx) => {
    const lower = linha.toLowerCase();
    if (lower.startsWith("date,") || lower.startsWith("data;") || lower.startsWith("data,") || lower.includes("pagamento recebido")) return;

    const csvPartes = linha.includes(';') ? linha.split(';') : linha.split(',');
    if (csvPartes.length >= 3) {
      const possivelValorStr = csvPartes[csvPartes.length - 1].replace(/[R$\s"]/g, '').trim();
      let num = parseFloat(possivelValorStr.includes(',') && possivelValorStr.includes('.')
        ? possivelValorStr.replace(/\./g, '').replace(',', '.')
        : possivelValorStr.replace(',', '.'));

      if (!isNaN(num) && num > 0) {
        const rawDate = csvPartes[0].replace(/"/g, '').trim();
        let dataCompra = "";
        if (/^\d{4}-\d{2}-\d{2}/.test(rawDate)) {
          const p = rawDate.split('-');
          dataCompra = `${p[2].slice(0, 2)}/${p[1]}/${p[0]}`;
        } else if (/^\d{2}\/\d{2}/.test(rawDate)) {
          dataCompra = rawDate;
        }
        const descRaw = csvPartes.length >= 4 ? csvPartes[2].replace(/"/g, '').trim() : csvPartes[1].replace(/"/g, '').trim();
        const catCSV = csvPartes.length >= 4 ? csvPartes[1].replace(/"/g, '').trim() : "";
        if (descRaw) {
          const regra = aplicarRegraLugarNoTexto(descRaw, regrasPersonalizadas);
          resultados.push({
            id: idx,
            selecionado: true,
            descricao: regra?.nomeExibicao || descRaw,
            valor: Number(Math.abs(num).toFixed(2)),
            categoria: regra?.categoria || detectarCategoriaAuto(descRaw, regrasPersonalizadas) || catCSV || "Geral",
            dataCompra
          });
          return;
        }
      }
    }

    const matchVal = linha.match(/(?:R\$\s*)?([0-9.]+,[0-9]{2}|[0-9]+\.[0-9]{2})\s*$/i);
    if (matchVal) {
      let vStr = matchVal[1];
      if (vStr.includes('.') && vStr.includes(',')) vStr = vStr.replace(/\./g, '').replace(',', '.');
      else if (vStr.includes(',')) vStr = vStr.replace(',', '.');
      const valor = parseFloat(vStr);

      if (!isNaN(valor) && valor > 0) {
        let resto = linha.slice(0, matchVal.index).replace(/R\$\s*$/i, '').trim();
        let dataCompra = "";
        const matchData = resto.match(/^(\d{2}\/\d{2}(?:\/\d{2,4})?)\s+/);
        if (matchData) {
          dataCompra = matchData[1];
          resto = resto.slice(matchData[0].length).trim();
        }
        const descRaw = resto.replace(/^[-•*]\s*/, '').trim() || "Compra Importada";
        const regra = aplicarRegraLugarNoTexto(descRaw, regrasPersonalizadas);
        resultados.push({
          id: idx,
          selecionado: true,
          descricao: regra?.nomeExibicao || descRaw,
          valor: Number(valor.toFixed(2)),
          categoria: regra?.categoria || detectarCategoriaAuto(descRaw, regrasPersonalizadas) || "Geral",
          dataCompra
        });
      }
    }
  });

  return resultados;
}

// =========================================================
// MODAL RÁPIDO PARA PRÉ-DEFINIR UM LUGAR / RAZÃO SOCIAL
// =========================================================
export function RegraLugarRapidaModal({ itemInicial, dividasFuturas = [], onClose, onSaveRegra }) {
  const [termo, setTermo] = useState(itemInicial?.termo || '');
  const [nomeExibicao, setNomeExibicao] = useState(itemInicial?.nomeExibicao || '');
  const [categoria, setCategoria] = useState(itemInicial?.categoria || 'Fastfood');
  const [tipoLancamento, setTipoLancamento] = useState(itemInicial?.tipoLancamento || 'Padrao');
  const [dividaId, setDividaId] = useState(itemInicial?.dividaId || '');

  const inputCls = "w-full bg-[#181a20] border border-[#272a34] rounded-xl p-3 text-xs font-medium text-zinc-100 outline-none focus:border-emerald-500/50";

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-[310] flex items-center justify-center p-4">
      <div className="bg-[#121318] border border-[#1f2128] rounded-2xl p-6 w-full max-w-md shadow-2xl space-y-4">
        <div className="flex justify-between items-center border-b border-[#1f2128] pb-3">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">Pré-definir Lugar ou Razão Social</h3>
            <p className="text-[11px] text-zinc-400">Sempre que aparecer no Pix, Boleto ou Cartão, o app reconhecerá sozinho</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg bg-[#181a20] text-zinc-400"><X size={17}/></button>
        </div>

        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!termo.trim()) return;
            onSaveRegra({
              id: itemInicial?.id || `regra_${Date.now()}`,
              termo: termo.trim(),
              nomeExibicao: nomeExibicao.trim() || termo.trim(),
              categoria: categoria.trim() || 'Geral',
              tipoLancamento,
              dividaId
            });
          }}
        >
          <div>
            <label className="text-[11px] text-zinc-400 block mb-1">Como aparece na notificação do banco / Razão Social *</label>
            <input
              type="text"
              placeholder="Ex: razão social que aparece no Pix, boleto ou fatura"
              value={termo}
              onChange={e => setTermo(e.target.value)}
              className={inputCls}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Nome limpo no App *</label>
              <input
                type="text"
                placeholder="Ex: Parcela Apartamento, Lanchonete"
                value={nomeExibicao}
                onChange={e => setNomeExibicao(e.target.value)}
                className={inputCls}
                required
              />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Categoria Automática *</label>
              <input
                type="text"
                placeholder="Ex: Fastfood, Imóvel / Obra"
                value={categoria}
                onChange={e => setCategoria(e.target.value)}
                className={inputCls}
                required
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] text-zinc-400 block mb-1">Comportamento quando você pagar para este lugar</label>
            <select
              value={tipoLancamento}
              onChange={e => {
                const v = e.target.value;
                setTipoLancamento(v);
                if (v === 'Parcela Imóvel' || v === 'Juros de Obra') setCategoria('Imóvel / Obra');
              }}
              className={inputCls}
            >
              <option value="Padrao">Gasto Normal (Funciona p/ Pix, Débito e Cartão de Crédito)</option>
              <option value="Parcela Imóvel">Quitar Parcela do Apartamento (Abate do Saldo Devedor)</option>
              <option value="Juros de Obra">Lançar como Juros de Obra (Não abate do Saldo do Apto)</option>
              <option value="Conta Fixa">Quitar Conta Fixa / Outra Dívida Futura</option>
            </select>
          </div>

          {(tipoLancamento === 'Parcela Imóvel' || tipoLancamento === 'Conta Fixa') && dividasFuturas.length > 0 && (
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Vincular a qual Contrato / Dívida Futura?</label>
              <select value={dividaId} onChange={e => setDividaId(e.target.value)} className={inputCls}>
                <option value="">Abater automaticamente pelo nome/tipo</option>
                {dividasFuturas.map(d => (
                  <option key={d.id} value={d.id}>{d.nome}</option>
                ))}
              </select>
            </div>
          )}

          <div className="flex gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="flex-1 py-3 rounded-xl bg-[#181a20] text-zinc-300 text-xs font-medium">
              Cancelar
            </button>
            <button type="submit" className="flex-1 py-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold">
              Salvar Lugar Pré-definido
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// =========================================================
// MODAL PARA CADASTRAR / EDITAR DÍVIDA FUTURA OU CONTRATO DO APTO
// =========================================================
export function DividaFuturaModal({ itemInicial, onClose, onSaveDivida }) {
  const [nome, setNome] = useState(itemInicial?.nome || '');
  const [ehImovel, setEhImovel] = useState(itemInicial ? Boolean(itemInicial.ehImovel) : true);
  const [sistemaAmortizacao, setSistemaAmortizacao] = useState(itemInicial?.sistemaAmortizacao || 'PRICE');
  const [taxaJurosMensal, setTaxaJurosMensal] = useState(itemInicial?.taxaJurosMensal ?? '');
  const [valorTotal, setValorTotal] = useState(itemInicial?.valorTotal || '');
  const [valorJaPagoAntes, setValorJaPagoAntes] = useState(itemInicial?.valorJaPagoAntes || 0);
  const [qtdParcelasTotal, setQtdParcelasTotal] = useState(itemInicial?.qtdParcelasTotal || 36);
  const [valorParcelaPadrao, setValorParcelaPadrao] = useState(itemInicial?.valorParcelaPadrao || '');
  const [diaVencimento, setDiaVencimento] = useState(itemInicial?.diaVencimento || 15);
  const [previsaoTermino, setPrevisaoTermino] = useState(itemInicial?.previsaoTermino || '');
  const [razaoSocial, setRazaoSocial] = useState(itemInicial?.razaoSocial || '');
  const [agendarParcelasAgora, setAgendarParcelasAgora] = useState(false);
  const [qtdAgendar, setQtdAgendar] = useState(12);

  const inputCls = "w-full bg-[#181a20] border border-[#272a34] rounded-xl p-3 text-xs font-medium text-zinc-100 outline-none focus:border-emerald-500/50";

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-[310] flex items-center justify-center p-4">
      <div className="bg-[#121318] border border-[#1f2128] rounded-2xl p-6 w-full max-w-md shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center border-b border-[#1f2128] pb-3">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              {itemInicial ? 'Editar Contrato / Financiamento' : 'Cadastrar Contrato ou Financiamento'}
            </h3>
            <p className="text-[11px] text-zinc-400">Acompanhe o saldo devedor e adiante parcelas com redução de juros</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg bg-[#181a20] text-zinc-400"><X size={17}/></button>
        </div>

        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const txMensal = parseFloat(String(taxaJurosMensal).replace(',', '.')) || 0;
            const txAnual = txMensal > 0 ? Number(((Math.pow(1 + txMensal / 100, 12) - 1) * 100).toFixed(2)) : 0;
            const novaDivida = {
              id: itemInicial?.id || (ehImovel ? 'contrato_apto' : `divida_${Date.now()}`),
              nome: nome.trim(),
              ehImovel,
              sistemaAmortizacao,
              taxaJurosMensal: txMensal,
              taxaJurosAnual: txAnual,
              valorTotal: parseFloat(String(valorTotal).replace(',', '.')) || 0,
              valorJaPagoAntes: parseFloat(String(valorJaPagoAntes).replace(',', '.')) || 0,
              qtdParcelasTotal: parseInt(qtdParcelasTotal, 10) || 1,
              valorParcelaPadrao: parseFloat(String(valorParcelaPadrao).replace(',', '.')) || 0,
              diaVencimento: parseInt(diaVencimento, 10) || 10,
              previsaoTermino: previsaoTermino.trim(),
              razaoSocial: razaoSocial.trim()
            };
            onSaveDivida(novaDivida, agendarParcelasAgora ? (parseInt(qtdAgendar, 10) || 0) : 0);
          }}
        >
          <div className="grid grid-cols-2 gap-1.5 bg-[#0d0e13] p-1.5 rounded-xl border border-[#1f2128]">
            <button
              type="button"
              onClick={() => setEhImovel(true)}
              className={`py-2 rounded-lg text-xs font-semibold transition-all ${ehImovel ? 'bg-emerald-600 text-white' : 'text-zinc-400'}`}
            >
              Imóvel / Apartamento
            </button>
            <button
              type="button"
              onClick={() => {
                setEhImovel(false);
                if (nome === 'Entrada / Construtora Apartamento') setNome('');
                if (razaoSocial === 'opea seguros') setRazaoSocial('');
              }}
              className={`py-2 rounded-lg text-xs font-semibold transition-all ${!ehImovel ? 'bg-emerald-600 text-white' : 'text-zinc-400'}`}
            >
              Outra Dívida Futura
            </button>
          </div>

          <div>
            <label className="text-[11px] text-zinc-400 block mb-1">Nome do Contrato / Dívida *</label>
            <input
              type="text"
              placeholder="Ex: Construtora Apartamento, Financiamento, Móveis"
              value={nome}
              onChange={e => setNome(e.target.value)}
              className={inputCls}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Valor Total Contrato (R$) *</label>
              <input
                type="number"
                step="any"
                placeholder="Ex: 45000"
                value={valorTotal}
                onChange={e => setValorTotal(e.target.value)}
                className={inputCls}
                required
              />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Já Pago Antes do App (R$)</label>
              <input
                type="number"
                step="any"
                placeholder="Ex: 12000"
                value={valorJaPagoAntes}
                onChange={e => setValorJaPagoAntes(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Total Parcelas</label>
              <input
                type="number"
                value={qtdParcelasTotal}
                onChange={e => setQtdParcelasTotal(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Dia Venc.</label>
              <input
                type="number"
                min={1}
                max={31}
                value={diaVencimento}
                onChange={e => setDiaVencimento(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">{ehImovel ? 'Entrega Chaves' : 'Término'}</label>
              <input
                type="text"
                placeholder="Ex: Dez/2027"
                value={previsaoTermino}
                onChange={e => setPrevisaoTermino(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Sistema de Amortização</label>
              <select
                value={sistemaAmortizacao}
                onChange={e => setSistemaAmortizacao(e.target.value)}
                className={inputCls}
              >
                <option value="PRICE">Tabela PRICE (Parcela Fixa)</option>
                <option value="SAC">Tabela SAC (Parcela Decrescente)</option>
                <option value="SEM_JUROS">Sem Juros / INCC Construtora</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Taxa de Juros (% ao mês)</label>
              <input
                type="number"
                step="0.01"
                placeholder="Ex: 1.45"
                value={taxaJurosMensal}
                onChange={e => setTaxaJurosMensal(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Valor Médio Parcela (R$)</label>
              <input
                type="number"
                step="any"
                placeholder="Ex: 1753"
                value={valorParcelaPadrao}
                onChange={e => setValorParcelaPadrao(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <label className="text-[11px] text-zinc-400 block mb-1">Razão Social p/ Baixa Auto</label>
              <input
                type="text"
                placeholder="Ex: nome que vem no Pix/Boleto"
                value={razaoSocial}
                onChange={e => setRazaoSocial(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
          <p className="text-[10px] text-zinc-500">
            Sempre que um pagamento ou e-mail bancário trouxer a Razão Social acima, o app dará baixa na parcela e abaterá o valor do saldo devedor automaticamente.
          </p>

          {!itemInicial && (
            <div className="bg-[#0d0e13] border border-[#1f2128] rounded-xl p-3 space-y-2">
              <button
                type="button"
                onClick={() => setAgendarParcelasAgora(!agendarParcelasAgora)}
                className="w-full flex justify-between items-center text-xs font-medium text-zinc-300"
              >
                <span>Agendar parcelas futuras automaticamente agora?</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${agendarParcelasAgora ? 'bg-emerald-600 text-white' : 'bg-[#181a20] text-zinc-400'}`}>
                  {agendarParcelasAgora ? 'Sim' : 'Não'}
                </span>
              </button>
              {agendarParcelasAgora && (
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-zinc-400">Quantos meses agendar:</span>
                  <select
                    value={qtdAgendar}
                    onChange={e => setQtdAgendar(e.target.value)}
                    className="bg-[#181a20] border border-[#272a34] rounded-lg px-2.5 py-1 text-xs text-emerald-400 font-semibold"
                  >
                    {[3, 6, 12, 18, 24, 36].map(n => <option key={n} value={n}>{n} meses</option>)}
                  </select>
                </div>
              )}
            </div>
          )}

          <div className="flex gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="flex-1 py-3 rounded-xl bg-[#181a20] text-zinc-300 text-xs font-medium">
              Cancelar
            </button>
            <button type="submit" className="flex-1 py-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold">
              Salvar Contrato
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// =========================================================
// MODAL COMPLETO DE CONFIGURAÇÕES E AUTOMAÇÃO 100%
// =========================================================
export default function SettingsModal({
  onClose,
  abaInicialModal = 'geral',
  theme,
  onToggleTheme,
  settings,
  onSaveSettings,
  savedPin,
  onSavePin,
  onLockNow,
  bancosRows,
  bancosContas = [],
  onAddBanco,
  onAtualizarBancoConta,
  onDeleteBanco,
  meusBancos,
  regrasLugares = [],
  onSaveRegrasLugares,
  dividasFuturas = [],
  pushStatus = {},
  notificacoesLog = [],
  onAtivarWebPush,
  onTestarWebPush,
  onTestarPushSegundoPlano,
  onDispararAlertasPush,
  onAbrirComprovante,
  onImportarLoteCartao,
  onProcessarNotificacaoAuto,
  onExportBackup,
  showToast
}) {
  const VALID_TABS = ['geral', 'automacao', 'bancos', 'lugares', 'importar', 'seguranca'];
  const [abaAtiva, setAbaAtiva] = useState(VALID_TABS.includes(abaInicialModal) ? abaInicialModal : 'geral');

  const [formConfig, setFormConfig] = useState({
    titular: settings.titular || 'Private',
    chavePix: settings.chavePix || '',
    incluirPixWhatsApp: settings.incluirPixWhatsApp !== false,
    metaPatrimonio: settings.metaPatrimonio || 100000,
    tetoCartao: settings.tetoCartao || 0,
    iniciarOculto: settings.iniciarOculto || false,
    abaInicial: settings.abaInicial || 'dashboard'
  });

  // Estados de Novo/Editar Lugar / Razão Social
  const [editRegraId, setEditRegraId] = useState(null);
  const [novoTermo, setNovoTermo] = useState('');
  const [novoNomeExib, setNovoNomeExib] = useState('');
  const [novaCatLugar, setNovaCatLugar] = useState('');
  const [novoTipoLugar, setNovoTipoLugar] = useState('Padrao');
  const [novaDividaLugar, setNovaDividaLugar] = useState('');

  // Estados de Gerenciamento Completo de Bancos, Cartões & Saldos Reais
  const [novoBancoNome, setNovoBancoNome] = useState('');
  const [novoBancoFech, setNovoBancoFech] = useState(25);
  const [novoBancoVenc, setNovoBancoVenc] = useState(10);
  const [novoBancoSaldo, setNovoBancoSaldo] = useState('');
  const [novoBancoLimite, setNovoBancoLimite] = useState('');
  const [novoBancoCor, setNovoBancoCor] = useState('#10b981');
  const [editBancoForm, setEditBancoForm] = useState(null);
  const [pushLoading, setPushLoading] = useState(false);
  const [bgCountdown, setBgCountdown] = useState(0);
  const [mostrarGuiaAndroid, setMostrarGuiaAndroid] = useState(true);
  const [diagPush, setDiagPush] = useState({
    perm: 'checking',
    swAtivo: false,
    localSub: false,
    standalone: false
  });

  const atualizarDiagPush = async () => {
    if (typeof window === 'undefined') return;
    const perm = 'Notification' in window ? Notification.permission : 'unsupported';
    const standalone =
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
      Boolean(window.navigator?.standalone);
    let swAtivo = false;
    let localSub = false;
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration('/sw.js') || await navigator.serviceWorker.getRegistration();
        swAtivo = Boolean(reg?.active);
        if (reg?.pushManager) {
          const sub = await reg.pushManager.getSubscription();
          localSub = Boolean(sub);
        }
      }
    } catch (_) {}
    setDiagPush({ perm, swAtivo, localSub, standalone });
  };

  useEffect(() => {
    if (abaAtiva === 'automacao') {
      atualizarDiagPush();
    }
  }, [abaAtiva, pushStatus]);

  useEffect(() => {
    if (bgCountdown <= 0) return;
    const t = setTimeout(() => setBgCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [bgCountdown]);

  // Estados do Importador de Faturas
  const [textoFatura, setTextoFatura] = useState('');
  const [bancoImport, setBancoImport] = useState(meusBancos[0] || 'Nubank');
  const [vencImport, setVencImport] = useState(new Date().toISOString().split('T')[0]);
  const [itensPrevia, setItensPrevia] = useState([]);

  const [textoNotifAuto, setTextoNotifAuto] = useState('');
  const [loadingAuto, setLoadingAuto] = useState(false);
  const [pinTemp, setPinTemp] = useState(savedPin || '');

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '');
      setTextoFatura(content);
      const parsed = parseExtratoOuFatura(content, regrasLugares);
      setItensPrevia(parsed);
      if (parsed.length > 0) showToast(`${parsed.length} transações identificadas no arquivo.`);
      else showToast("Nenhuma transação encontrada no arquivo.", "error");
    };
    reader.readAsText(file);
  };

  const handleAnalisarTextoFatura = () => {
    const parsed = parseExtratoOuFatura(textoFatura, regrasLugares);
    setItensPrevia(parsed);
    if (parsed.length > 0) showToast(`${parsed.length} lançamentos prontos para importar.`);
    else showToast("Use o formato: 'Descrição 45,90' ou cole um CSV/OFX.", "error");
  };

  const handleConfirmarImportacao = () => {
    const selecionados = itensPrevia.filter(i => i.selecionado);
    if (selecionados.length === 0) return;
    const vBR = vencImport.split('-').reverse().join('/');
    const hojeBR = new Date().toISOString().split('T')[0].split('-').reverse().join('/');

    const lotes = selecionados.map(item => [
      vBR,
      "Avulso",
      item.valor,
      item.descricao,
      item.categoria || "Geral",
      bancoImport,
      "Pendente",
      item.dataCompra || hojeBR
    ]);

    onImportarLoteCartao(lotes);
  };

  const inputCls = "w-full bg-[#181a20] border border-[#272a34] rounded-xl p-3 text-xs font-medium text-zinc-100 outline-none focus:border-emerald-500/50";

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-[280] flex items-end md:items-center justify-center p-2 md:p-4">
      <div className="bg-[#121318] border border-[#1f2128] rounded-2xl w-full max-w-lg max-h-[92vh] flex flex-col shadow-2xl overflow-hidden animate-modal-in">
        <div className="px-5 py-4 border-b border-[#1f2128] flex justify-between items-center">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">Configurações & Central de Automação</h3>
            <p className="text-[11px] text-zinc-500">Tema, lugares pré-definidos, bancos, limites e automações</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg bg-[#181a20] text-zinc-400 hover:text-white"><X size={18}/></button>
        </div>

        <div className="flex gap-1 px-4 pt-3 pb-2 border-b border-[#1f2128] overflow-x-auto no-scrollbar bg-[#0d0e13]">
          {[
            { id: 'geral', label: 'Geral & Tema', icon: <Sun size={13}/> },
            { id: 'automacao', label: 'Push & Automação', icon: <Bell size={13}/> },
            { id: 'bancos', label: 'Contas & Saldos', icon: <Wallet size={13}/> },
            { id: 'lugares', label: 'Lugares & Regras', icon: <Bookmark size={13}/> },
            { id: 'importar', label: 'Importar Fatura', icon: <Upload size={13}/> },
            { id: 'seguranca', label: 'PIN & Backup', icon: <ShieldCheck size={13}/> }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setAbaAtiva(tab.id)}
              className={`px-3 py-2 rounded-xl text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all ${abaAtiva === tab.id ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:bg-[#181a20]'}`}
            >
              {tab.icon} {tab.label}
            </button>
          ))}
        </div>

        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* 1. ABA GERAL & TEMA */}
          {abaAtiva === 'geral' && (
            <div className="space-y-4">
              <div className="bg-[#16181f] border border-[#222530] rounded-xl p-4">
                <span className="text-xs font-semibold text-zinc-200 block mb-2.5">Aparência do Aplicativo</span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => theme !== 'dark' && onToggleTheme()}
                    className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all ${theme === 'dark' ? 'bg-emerald-600 text-white border-emerald-500' : 'bg-[#121318] border-[#1f2128] text-zinc-400'}`}
                  >
                    <Moon size={15}/> Tema Escuro (Carbon)
                  </button>
                  <button
                    type="button"
                    onClick={() => theme !== 'light' && onToggleTheme()}
                    className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-all ${theme === 'light' ? 'bg-emerald-600 text-white border-emerald-500' : 'bg-[#121318] border-[#1f2128] text-zinc-400'}`}
                  >
                    <Sun size={15}/> Tema Claro (Clean)
                  </button>
                </div>
              </div>

              <div className="bg-[#16181f] border border-[#222530] rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <User size={15} className="text-emerald-400"/>
                  <span className="text-xs font-semibold text-zinc-200">Titular & Chave Pix de Cobrança</span>
                </div>
                <div>
                  <label className="text-[11px] text-zinc-400 block mb-1">Nome / Identificação no Topo</label>
                  <input
                    type="text"
                    placeholder="Ex: Murilo • Private"
                    value={formConfig.titular}
                    onChange={e => setFormConfig({ ...formConfig, titular: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="text-[11px] text-zinc-400 block mb-1">Sua Chave Pix (Enviada nas cobranças via WhatsApp)</label>
                  <input
                    type="text"
                    placeholder="CPF, Celular, E-mail ou Chave Aleatória"
                    value={formConfig.chavePix}
                    onChange={e => setFormConfig({ ...formConfig, chavePix: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setFormConfig(p => ({ ...p, incluirPixWhatsApp: !p.incluirPixWhatsApp }))}
                  className={`w-full py-2.5 px-3 rounded-xl text-xs font-medium border text-left flex justify-between items-center ${formConfig.incluirPixWhatsApp ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-[#121318] border-[#1f2128] text-zinc-400'}`}
                >
                  <span>Incluir Chave Pix automaticamente no WhatsApp</span>
                  <span>{formConfig.incluirPixWhatsApp ? 'Ativo' : 'Inativo'}</span>
                </button>
              </div>

              <div className="bg-[#16181f] border border-[#222530] rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Target size={15} className="text-emerald-400"/>
                  <span className="text-xs font-semibold text-zinc-200">Metas & Teto de Orçamento</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-zinc-400 block mb-1">Meta de Patrimônio (R$)</label>
                    <input
                      type="number"
                      step="any"
                      value={formConfig.metaPatrimonio}
                      onChange={e => setFormConfig({ ...formConfig, metaPatrimonio: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-zinc-400 block mb-1">Teto Mensal Cartões (R$)</label>
                    <input
                      type="number"
                      step="any"
                      placeholder="Ex: 3000"
                      value={formConfig.tetoCartao}
                      onChange={e => setFormConfig({ ...formConfig, tetoCartao: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="text-[11px] text-zinc-400 block mb-1">Aba Inicial Padrão</label>
                    <select
                      value={formConfig.abaInicial}
                      onChange={e => setFormConfig({ ...formConfig, abaInicial: e.target.value })}
                      className={inputCls}
                    >
                      <option value="dashboard">Início (Resumo)</option>
                      <option value="orcamento">Orçamento (Divisão da Renda)</option>
                      <option value="contas">Contas Fixas & Imóvel</option>
                      <option value="cartoes">Cartões de Crédito</option>
                      <option value="patrimonio">Investimentos</option>
                      <option value="devedores">Cobranças</option>
                    </select>
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={() => setFormConfig(p => ({ ...p, iniciarOculto: !p.iniciarOculto }))}
                      className={`w-full py-3 px-3 rounded-xl text-xs font-medium border ${formConfig.iniciarOculto ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-[#121318] border-[#1f2128] text-zinc-400'}`}
                    >
                      {formConfig.iniciarOculto ? '✓ Abrir com saldos ocultos' : 'Abrir mostrando saldos'}
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSaveSettings(formConfig)}
                className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
              >
                Salvar Preferências
              </button>
            </div>
          )}

          {/* 2. ABA LUGARES & RAZÕES SOCIAIS PRÉ-DEFINIDOS */}
          {abaAtiva === 'lugares' && (
            <div className="space-y-4">
              <div className="bg-[#16181f] border border-[#222530] rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-200">
                    {editRegraId ? 'Editar Regra de Lugar / Razão Social' : 'Pré-definir Novo Lugar ou Razão Social'}
                  </span>
                  {editRegraId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditRegraId(null);
                        setNovoTermo('');
                        setNovoNomeExib('');
                        setNovaCatLugar('');
                        setNovoTipoLugar('Padrao');
                        setNovaDividaLugar('');
                      }}
                      className="text-[10px] text-zinc-400 hover:text-white"
                    >
                      Cancelar edição
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Cadastre a razão social ou nome que aparece em comprovantes, e-mails bancários ou faturas para categorizar e dar baixa automaticamente.
                </p>

                <input
                  type="text"
                  placeholder="Razão Social ou trecho do extrato *"
                  value={novoTermo}
                  onChange={e => setNovoTermo(e.target.value)}
                  className={inputCls}
                />

                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    placeholder="Nome limpo no app"
                    value={novoNomeExib}
                    onChange={e => setNovoNomeExib(e.target.value)}
                    className={inputCls}
                  />
                  <input
                    type="text"
                    placeholder="Categoria (ex: Alimentação)"
                    value={novaCatLugar}
                    onChange={e => setNovaCatLugar(e.target.value)}
                    className={inputCls}
                  />
                </div>

                <select
                  value={novoTipoLugar}
                  onChange={e => {
                    const v = e.target.value;
                    setNovoTipoLugar(v);
                    if (v === 'Parcela Imóvel' || v === 'Juros de Obra') setNovaCatLugar('Imóvel / Obra');
                  }}
                  className={inputCls}
                >
                  <option value="Padrao">Gasto Normal (Pix, Débito e Cartão de Crédito)</option>
                  <option value="Parcela Imóvel">Quitar Parcela do Apartamento (Abate do Contrato)</option>
                  <option value="Juros de Obra">Lançar como Juros de Obra (Não abate do Contrato)</option>
                  <option value="Conta Fixa">Quitar Conta Fixa / Financiamento</option>
                </select>

                {(novoTipoLugar === 'Parcela Imóvel' || novoTipoLugar === 'Conta Fixa') && dividasFuturas.length > 0 && (
                  <select
                    value={novaDividaLugar}
                    onChange={e => setNovaDividaLugar(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">Vincular a contrato/financiamento (opcional)</option>
                    {dividasFuturas.map(d => (
                      <option key={d.id} value={d.id}>{d.nome}</option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (!novoTermo.trim()) return;
                    const regraObj = {
                      id: editRegraId || `regra_${Date.now()}`,
                      termo: novoTermo.trim(),
                      nomeExibicao: novoNomeExib.trim() || novoTermo.trim(),
                      categoria: novaCatLugar.trim() || 'Geral',
                      tipoLancamento: novoTipoLugar,
                      dividaId: novaDividaLugar || ''
                    };
                    const listaAtualizada = editRegraId
                      ? regrasLugares.map(r => (r.id === editRegraId ? regraObj : r))
                      : [regraObj, ...regrasLugares];
                    onSaveRegrasLugares(listaAtualizada);
                    setEditRegraId(null);
                    setNovoTermo('');
                    setNovoNomeExib('');
                    setNovaCatLugar('');
                    setNovoTipoLugar('Padrao');
                    setNovaDividaLugar('');
                  }}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Plus size={15}/> {editRegraId ? 'Atualizar Regra' : 'Salvar Lugar na Nuvem'}
                </button>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-semibold text-zinc-400 block px-1">
                  Lugares Pré-definidos Ativos ({regrasLugares.length})
                </span>
                {regrasLugares.length === 0 ? (
                  <p className="text-xs text-zinc-500 text-center py-4">Nenhum lugar pré-definido cadastrado.</p>
                ) : regrasLugares.map((r, idx) => (
                  <div key={r.id || idx} className="p-3.5 rounded-xl bg-[#16181f] border border-[#222530] flex justify-between items-center gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold text-zinc-100">{r.nomeExibicao}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 font-medium">
                          {r.categoria}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-0.5 truncate">
                        Detecta: <code className="text-zinc-300">&quot;{r.termo}&quot;</code> • {r.tipoLancamento === 'Padrao' ? 'Pix & Cartão' : r.tipoLancamento}
                      </p>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditRegraId(r.id);
                          setNovoTermo(r.termo || '');
                          setNovoNomeExib(r.nomeExibicao || '');
                          setNovaCatLugar(r.categoria || '');
                          setNovoTipoLugar(r.tipoLancamento || 'Padrao');
                          setNovaDividaLugar(r.dividaId || '');
                        }}
                        className="p-2 rounded-lg bg-[#121318] text-zinc-400 hover:text-emerald-400"
                        title="Editar regra"
                      >
                        <Edit size={14}/>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSaveRegrasLugares(regrasLugares.filter((_, i) => i !== idx))}
                        className="p-2 rounded-lg bg-[#121318] text-zinc-400 hover:text-rose-400"
                        title="Remover regra"
                      >
                        <Trash2 size={14}/>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. ABA GERENCIADOR DE BANCOS, CARTÕES & SALDOS REAIS */}
          {abaAtiva === 'bancos' && (
            <div className="space-y-4">
              <div className="bg-[#16181f] border border-[#222530] rounded-xl p-4 space-y-3">
                <span className="text-xs font-semibold text-zinc-200 block">Cadastrar Nova Conta / Cartão</span>
                <p className="text-[11px] text-zinc-400">
                  Cadastre ou edite qualquer banco diretamente aqui. O saldo atualiza automaticamente quando você paga contas, faz Pix ou recebe receitas.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Nome do Banco (ex: Nubank, Itaú, Inter, C6)"
                    value={novoBancoNome}
                    onChange={e => setNovoBancoNome(e.target.value)}
                    className={`flex-1 ${inputCls}`}
                  />
                  <input
                    type="color"
                    value={novoBancoCor}
                    onChange={e => setNovoBancoCor(e.target.value)}
                    className="w-11 h-11 rounded-xl bg-[#181a20] border border-[#272a34] p-1 cursor-pointer"
                    title="Cor da instituição"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-zinc-400 block mb-1">Saldo Real Atual (R$)</label>
                    <input
                      type="number"
                      step="any"
                      placeholder="Ex: 2450.00"
                      value={novoBancoSaldo}
                      onChange={e => setNovoBancoSaldo(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-zinc-400 block mb-1">Limite Cartão (R$)</label>
                    <input
                      type="number"
                      step="any"
                      placeholder="Ex: 5000"
                      value={novoBancoLimite}
                      onChange={e => setNovoBancoLimite(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-zinc-400 block mb-1">Dia de Fechamento</label>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={novoBancoFech}
                      onChange={e => setNovoBancoFech(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-zinc-400 block mb-1">Dia de Vencimento</label>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      value={novoBancoVenc}
                      onChange={e => setNovoBancoVenc(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!novoBancoNome.trim()) return;
                    if (onAtualizarBancoConta) {
                      onAtualizarBancoConta({
                        nome: novoBancoNome.trim(),
                        dia_fechamento: Number(novoBancoFech) || 25,
                        dia_vencimento: Number(novoBancoVenc) || 10,
                        saldo_atual: parseFloat(String(novoBancoSaldo).replace(',', '.')) || 0,
                        limite_cartao: parseFloat(String(novoBancoLimite).replace(',', '.')) || 0,
                        cor: novoBancoCor || '#10b981'
                      });
                    } else {
                      onAddBanco([novoBancoNome.trim(), Number(novoBancoFech) || 1, Number(novoBancoVenc) || 10]);
                    }
                    setNovoBancoNome('');
                    setNovoBancoSaldo('');
                    setNovoBancoLimite('');
                  }}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Plus size={15}/> Adicionar Conta Bancária
                </button>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-semibold text-zinc-400 block px-1">
                  Contas & Cartões ({bancosContas.length || bancosRows.length})
                </span>
                {(bancosContas.length > 0 ? bancosContas : bancosRows).map((b, idx) => {
                  const isObj = Boolean(b.nome);
                  const id = isObj ? b.id : b.linha;
                  const nome = isObj ? b.nome : b.dados[0];
                  const fech = isObj ? b.dia_fechamento : b.dados[1];
                  const venc = isObj ? b.dia_vencimento : b.dados[2];
                  const saldo = isObj ? Number(b.saldo_atual || 0) : 0;
                  const limite = isObj ? Number(b.limite_cartao || 0) : 0;
                  const cor = isObj ? (b.cor || '#10b981') : '#10b981';
                  const editandoEste = editBancoForm?.id === id;

                  return (
                    <div key={id || idx} className="p-3.5 rounded-xl bg-[#16181f] border border-[#222530] space-y-2.5">
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-lg bg-[#121318] border border-[#272a34] flex items-center justify-center">
                            <span className="w-3 h-3 rounded-full" style={{ backgroundColor: cor }} />
                          </div>
                          <div>
                            <p className="text-xs font-semibold text-zinc-100">{nome}</p>
                            <p className="text-[11px] text-zinc-400">
                              Fecha dia {fech || '--'} • Vence dia {venc || '--'}
                              {limite > 0 ? ` • Lim. R$ ${limite.toLocaleString('pt-BR')}` : ''}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="text-right">
                            <span className="text-[10px] text-zinc-500 block">Saldo Real</span>
                            <span className={`text-xs font-bold tabular-nums ${saldo >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              R$ {saldo.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (editandoEste) setEditBancoForm(null);
                              else setEditBancoForm({
                                id,
                                nome,
                                saldo_atual: String(saldo),
                                limite_cartao: String(limite),
                                dia_fechamento: String(fech || 25),
                                dia_vencimento: String(venc || 10),
                                cor
                              });
                            }}
                            className="p-2 rounded-lg bg-[#121318] text-emerald-400 hover:bg-emerald-500/15"
                            title="Editar conta completa"
                          >
                            <Edit size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteBanco(id)}
                            className="p-2 rounded-lg bg-[#121318] text-zinc-400 hover:text-rose-400"
                            title="Remover conta"
                          >
                            <Trash2 size={14}/>
                          </button>
                        </div>
                      </div>

                      {editandoEste && onAtualizarBancoConta && (
                        <div className="space-y-2.5 pt-2.5 border-t border-[#222530]">
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={editBancoForm.nome}
                              onChange={e => setEditBancoForm(p => ({ ...p, nome: e.target.value }))}
                              placeholder="Nome da conta"
                              className="flex-1 bg-[#121318] border border-[#272a34] rounded-lg px-3 py-2 text-xs text-zinc-100 outline-none"
                            />
                            <input
                              type="color"
                              value={editBancoForm.cor}
                              onChange={e => setEditBancoForm(p => ({ ...p, cor: e.target.value }))}
                              className="w-9 h-9 rounded-lg bg-[#121318] border border-[#272a34] p-0.5 cursor-pointer"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-[10px] text-zinc-400 block mb-0.5">Saldo Real (R$)</label>
                              <input
                                type="number"
                                step="any"
                                value={editBancoForm.saldo_atual}
                                onChange={e => setEditBancoForm(p => ({ ...p, saldo_atual: e.target.value }))}
                                className="w-full bg-[#121318] border border-[#272a34] rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-zinc-400 block mb-0.5">Limite Cartão (R$)</label>
                              <input
                                type="number"
                                step="any"
                                value={editBancoForm.limite_cartao}
                                onChange={e => setEditBancoForm(p => ({ ...p, limite_cartao: e.target.value }))}
                                className="w-full bg-[#121318] border border-[#272a34] rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
                              />
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-[10px] text-zinc-400 block mb-0.5">Dia Fechamento</label>
                              <input
                                type="number"
                                min={1}
                                max={31}
                                value={editBancoForm.dia_fechamento}
                                onChange={e => setEditBancoForm(p => ({ ...p, dia_fechamento: e.target.value }))}
                                className="w-full bg-[#121318] border border-[#272a34] rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-zinc-400 block mb-0.5">Dia Vencimento</label>
                              <input
                                type="number"
                                min={1}
                                max={31}
                                value={editBancoForm.dia_vencimento}
                                onChange={e => setEditBancoForm(p => ({ ...p, dia_vencimento: e.target.value }))}
                                className="w-full bg-[#121318] border border-[#272a34] rounded-lg px-2.5 py-1.5 text-xs text-zinc-100 outline-none"
                              />
                            </div>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setEditBancoForm(null)}
                              className="flex-1 py-2 rounded-lg bg-[#121318] text-zinc-400 text-xs font-medium"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await onAtualizarBancoConta({
                                  id: editBancoForm.id,
                                  nome: editBancoForm.nome.trim() || nome,
                                  dia_fechamento: Number(editBancoForm.dia_fechamento) || 25,
                                  dia_vencimento: Number(editBancoForm.dia_vencimento) || 10,
                                  saldo_atual: parseFloat(String(editBancoForm.saldo_atual).replace(',', '.')) || 0,
                                  limite_cartao: parseFloat(String(editBancoForm.limite_cartao).replace(',', '.')) || 0,
                                  cor: editBancoForm.cor || '#10b981'
                                });
                                setEditBancoForm(null);
                              }}
                              className="flex-1 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                            >
                              Salvar Alterações
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. ABA IMPORTADOR DE FATURA */}
          {abaAtiva === 'importar' && (
            <div className="space-y-4">
              <div className="bg-[#16181f] border border-[#222530] rounded-xl p-4 space-y-3">
                <span className="text-xs font-semibold text-zinc-200 block">Importação Automática de Fatura (OFX, CSV ou Texto)</span>
                <p className="text-[11px] text-zinc-400">
                  Envie o arquivo `.ofx` ou `.csv` exportado do aplicativo do seu banco, ou cole as linhas da fatura abaixo. Seus lugares pré-definidos serão aplicados automaticamente.
                </p>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-zinc-400 block mb-1">Cartão / Destino</label>
                    <select value={bancoImport} onChange={e => setBancoImport(e.target.value)} className={inputCls}>
                      {meusBancos.map((b, i) => <option key={i} value={b}>{b}</option>)}
                      <option value="Pix / Conta">Pix / Débito em Conta</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] text-zinc-400 block mb-1">Vencimento da Fatura</label>
                    <input type="date" value={vencImport} onChange={e => setVencImport(e.target.value)} className={inputCls} />
                  </div>
                </div>

                <label className="w-full py-3 px-4 rounded-xl border border-dashed border-emerald-500/40 bg-emerald-500/5 hover:bg-emerald-500/10 text-emerald-400 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-all">
                  <Upload size={15}/> Selecionar Arquivo .OFX ou .CSV do Banco
                  <input type="file" accept=".ofx,.csv,.txt" onChange={handleFileUpload} className="hidden" />
                </label>

                <div>
                  <label className="text-[11px] text-zinc-400 block mb-1">Ou cole as linhas da fatura (ex: 12/11 RESTAURANTE 45,90)</label>
                  <textarea
                    rows={4}
                    placeholder={"10/11 RESTAURANTE CENTRAL 45,90\n11/11 SUPERMERCADO 189,50"}
                    value={textoFatura}
                    onChange={e => setTextoFatura(e.target.value)}
                    className={`${inputCls} font-mono text-[11px]`}
                  />
                </div>

                <button
                  type="button"
                  onClick={handleAnalisarTextoFatura}
                  className="w-full py-2.5 rounded-xl bg-[#121318] border border-[#272a34] text-zinc-200 text-xs font-semibold"
                >
                  Analisar e Categorizar Lançamentos
                </button>
              </div>

              {itensPrevia.length > 0 && (
                <div className="bg-[#16181f] border border-[#222530] rounded-xl p-4 space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-semibold text-zinc-200">
                      Prévia ({itensPrevia.filter(i => i.selecionado).length} selecionados)
                    </span>
                    <span className="text-xs font-bold text-emerald-400 tabular-nums">
                      Total: R$ {itensPrevia.filter(i => i.selecionado).reduce((a, b) => a + b.valor, 0).toFixed(2)}
                    </span>
                  </div>

                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                    {itensPrevia.map((item, idx) => (
                      <div
                        key={idx}
                        onClick={() => setItensPrevia(prev => prev.map((p, i) => i === idx ? { ...p, selecionado: !p.selecionado } : p))}
                        className={`p-2.5 rounded-lg border text-xs flex justify-between items-center cursor-pointer ${item.selecionado ? 'bg-[#121318] border-emerald-500/30' : 'bg-[#121318]/40 border-[#1f2128] opacity-50'}`}
                      >
                        <div>
                          <p className="font-semibold text-zinc-100">{item.descricao}</p>
                          <p className="text-[10px] text-zinc-400">{item.categoria} {item.dataCompra ? `• ${item.dataCompra}` : ''}</p>
                        </div>
                        <span className="font-bold text-zinc-100 tabular-nums">R$ {item.valor.toFixed(2)}</span>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={handleConfirmarImportacao}
                    className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                  >
                    Importar {itensPrevia.filter(i => i.selecionado).length} Compras para o App
                  </button>
                </div>
              )}
            </div>
          )}

          {/* 5. ABA PUSH NATIVO & AUTOMAÇÃO */}
          {abaAtiva === 'automacao' && (
            <div className="space-y-4">
              {/* Notificações Push Nativas no Celular via Supabase + PWA */}
              <div className="bg-[#16181f] border border-emerald-500/30 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Bell size={16} className="text-emerald-400" />
                    <span className="text-xs font-semibold text-zinc-100">
                      Notificações Push em Segundo Plano
                    </span>
                  </div>
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${(pushStatus?.dispositivos_ativos || 0) > 0 ? 'bg-emerald-500/15 text-emerald-400' : 'bg-zinc-800 text-zinc-400'}`}>
                    {(pushStatus?.dispositivos_ativos || 0) > 0
                      ? `Ativo (${pushStatus.dispositivos_ativos} aparelho)`
                      : 'Desativado'}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Alertas automáticos de alta prioridade todos os dias às <strong>09:00 e 18:00 (Brasília)</strong>, alertas de teto do Orçamento e confirmações de captura — projetados para chegar mesmo com o app fechado.
                </p>

                {/* Diagnóstico ao Vivo deste Aparelho */}
                <div className="grid grid-cols-2 gap-1.5 bg-[#121318] border border-[#222530] rounded-xl p-2.5 text-[10px]">
                  <div className="flex items-center justify-between px-1.5 py-1 rounded-lg bg-[#16181f]">
                    <span className="text-zinc-400">Permissão</span>
                    <span className={`font-semibold ${diagPush.perm === 'granted' ? 'text-emerald-400' : (diagPush.perm === 'denied' ? 'text-rose-400' : 'text-amber-400')}`}>
                      {diagPush.perm === 'granted' ? 'Autorizada' : (diagPush.perm === 'denied' ? 'Bloqueada' : 'Pendente')}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-1.5 py-1 rounded-lg bg-[#16181f]">
                    <span className="text-zinc-400">Motor SW</span>
                    <span className={`font-semibold ${diagPush.swAtivo ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {diagPush.swAtivo ? 'Ativo (v4)' : 'Atualizar'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-1.5 py-1 rounded-lg bg-[#16181f]">
                    <span className="text-zinc-400">Neste aparelho</span>
                    <span className={`font-semibold ${diagPush.localSub ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {diagPush.localSub ? 'Inscrito' : 'Não inscrito'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-1.5 py-1 rounded-lg bg-[#16181f]">
                    <span className="text-zinc-400">Último envio</span>
                    <span className="font-semibold text-zinc-200 tabular-nums">
                      {pushStatus?.dispositivos?.[0]?.ultimo_envio_em
                        ? new Date(pushStatus.dispositivos[0].ultimo_envio_em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
                        : '—'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={pushLoading}
                  onClick={async () => {
                    if (!onAtivarWebPush) return;
                    setPushLoading(true);
                    try {
                      await onAtivarWebPush(diagPush.localSub);
                      await atualizarDiagPush();
                    } finally {
                      setPushLoading(false);
                    }
                  }}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-2"
                >
                  {diagPush.localSub ? <RefreshCw size={14} /> : <Bell size={15} />}
                  {pushLoading
                    ? 'Sincronizando inscrição...'
                    : diagPush.localSub
                      ? 'Renovar Inscrição Push (Atualizar Motor)'
                      : 'Ativar Notificações Push Neste Aparelho'}
                </button>

                {/* Botão Especial: Teste Real com App Fechado (10s) */}
                {onTestarPushSegundoPlano && (
                  <button
                    type="button"
                    disabled={pushLoading || bgCountdown > 0}
                    onClick={async () => {
                      setPushLoading(true);
                      try {
                        const ok = await onTestarPushSegundoPlano();
                        if (ok) setBgCountdown(10);
                      } finally {
                        setPushLoading(false);
                      }
                    }}
                    className="w-full py-2.5 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/20 border border-amber-500/35 disabled:opacity-70 text-amber-300 text-[11px] font-semibold flex items-center justify-center gap-2"
                  >
                    <Clock size={14} />
                    {bgCountdown > 0
                      ? `Feche o app ou bloqueie a tela! Chegando em ${bgCountdown}s...`
                      : 'Testar Push com App Fechado (Dispara em 10s)'}
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={pushLoading}
                    onClick={async () => {
                      if (!onTestarWebPush) return;
                      setPushLoading(true);
                      try { await onTestarWebPush(); } finally { setPushLoading(false); }
                    }}
                    className="py-2.5 rounded-xl bg-[#121318] border border-[#272a34] hover:border-emerald-500/40 text-zinc-200 text-[11px] font-semibold"
                  >
                    Push Imediato
                  </button>
                  <button
                    type="button"
                    disabled={pushLoading}
                    onClick={async () => {
                      if (!onDispararAlertasPush) return;
                      setPushLoading(true);
                      try { await onDispararAlertasPush(); } finally { setPushLoading(false); }
                    }}
                    className="py-2.5 rounded-xl bg-[#121318] border border-[#272a34] hover:border-emerald-500/40 text-emerald-400 text-[11px] font-semibold"
                  >
                    Checar Vencimentos
                  </button>
                </div>

                {/* Checklist Android / Xiaomi HyperOS para Segundo Plano */}
                <div className="bg-[#121318] border border-[#222530] rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setMostrarGuiaAndroid((v) => !v)}
                    className="w-full px-3 py-2.5 flex items-center justify-between text-left"
                  >
                    <span className="text-[11px] font-semibold text-amber-400 flex items-center gap-1.5">
                      <AlertTriangle size={13} /> Só chega quando abre o app? Ajuste no Android / Xiaomi
                    </span>
                    {mostrarGuiaAndroid ? <ChevronUp size={14} className="text-zinc-500" /> : <ChevronDown size={14} className="text-zinc-500" />}
                  </button>
                  {mostrarGuiaAndroid && (
                    <div className="px-3 pb-3 space-y-2 text-[10.5px] text-zinc-300 leading-relaxed border-t border-[#1f2128] pt-2.5">
                      <p className="text-zinc-400">
                        Celulares Xiaomi (HyperOS/MIUI) e Samsung congelam o Chrome em segundo plano por padrão e seguram os alertas até você abrir o app. Ajuste estes 2 itens:
                      </p>
                      <div className="space-y-1.5">
                        <p>
                          <strong className="text-emerald-400">1. Liberar Bateria (obrigatório):</strong>{' '}
                          Configurações → Apps → <strong>Chrome</strong> (e <strong>AppFinance</strong>, se aparecer) → <strong>Energia / Economia de bateria</strong> → selecione <strong>Sem restrições</strong>.
                        </p>
                        <p>
                          <strong className="text-emerald-400">2. Banner flutuante no topo:</strong>{' '}
                          Apps → <strong>Chrome</strong> → <strong>Notificações</strong> → ative <strong>Notificações flutuantes</strong>. Depois entre em <em>Sites → appfinance.cravinhos-sp5.workers.dev</em> e ative <strong>Som</strong> e <strong>Pop-up na tela</strong>.
                        </p>
                        <p className="text-zinc-400">
                          3. Toque em <strong>Renovar Inscrição Push</strong> acima, clique em <strong>Testar Push com App Fechado (10s)</strong> e bloqueie a tela para validar na hora.
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Captura Inteligente (Print/PDF + Gmail + Open Finance) */}
              <div className="bg-[#16181f] border border-[#222530] rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Camera size={15} className="text-emerald-400"/>
                  <span className="text-xs font-semibold text-zinc-200">Captura de Gastos (Print/PDF, Gmail & Open Finance)</span>
                </div>
                <p className="text-[11px] text-zinc-400">
                  Envie foto/print de comprovante Pix ou Boleto, sincronize e-mails dos bancos (Gmail) ou conecte via Open Finance (Pluggy).
                </p>
                {onAbrirComprovante && (
                  <button
                    type="button"
                    onClick={onAbrirComprovante}
                    className="w-full py-3 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/30 text-emerald-400 text-xs font-semibold flex items-center justify-center gap-2"
                  >
                    <Camera size={15}/> Abrir Central de Comprovantes, Gmail & Open Finance
                  </button>
                )}

                <div className="pt-2 border-t border-[#222530] space-y-2">
                  <span className="text-[11px] text-zinc-400 block">Ou teste colando uma frase / texto bancário:</span>
                  <input
                    type="text"
                    placeholder="Ex: Pix enviado de R$ 45,00 para Estabelecimento"
                    value={textoNotifAuto}
                    onChange={e => setTextoNotifAuto(e.target.value)}
                    className={inputCls}
                  />
                  <button
                    type="button"
                    disabled={loadingAuto || !textoNotifAuto.trim()}
                    onClick={async () => {
                      setLoadingAuto(true);
                      await onProcessarNotificacaoAuto(textoNotifAuto);
                      setTextoNotifAuto('');
                      setLoadingAuto(false);
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#121318] border border-[#272a34] disabled:opacity-40 text-zinc-200 text-xs font-semibold"
                  >
                    {loadingAuto ? 'Processando no Supabase...' : 'Interpretar e Lançar no Supabase'}
                  </button>
                </div>
              </div>

              {/* Histórico Recente de Envios / Capturas do Servidor */}
              {notificacoesLog.length > 0 && (
                <div className="bg-[#16181f] border border-[#222530] rounded-xl p-4 space-y-2">
                  <span className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
                    <Database size={13} className="text-emerald-400" /> Log Recente do Servidor
                  </span>
                  <div className="max-h-40 overflow-y-auto space-y-1.5">
                    {notificacoesLog.slice(0, 8).map((log, i) => (
                      <div key={log.id || i} className="p-2.5 rounded-lg bg-[#121318] border border-[#1f2128] text-[11px]">
                        <div className="flex justify-between items-center">
                          <span className="font-semibold text-zinc-200">{log.titulo}</span>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded font-semibold ${log.status === 'enviado' || log.status === 'ok' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'}`}>
                            {log.canal} • {log.status}
                          </span>
                        </div>
                        <p className="text-zinc-400 text-[10px] mt-0.5 line-clamp-2">{log.mensagem}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 6. ABA SEGURANÇA & BACKUP */}
          {abaAtiva === 'seguranca' && (
            <div className="space-y-4">
              <div className="bg-[#16181f] border border-[#222530] rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Lock size={15} className="text-emerald-400"/>
                  <span className="text-xs font-semibold text-zinc-200">Bloqueio de Acesso por PIN (4 dígitos)</span>
                </div>
                <input
                  type="password"
                  maxLength={4}
                  placeholder="Digite 4 números"
                  value={pinTemp}
                  onChange={e => setPinTemp(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className={`${inputCls} text-center text-base tracking-widest font-bold`}
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={pinTemp.length !== 4}
                    onClick={() => onSavePin(pinTemp)}
                    className="flex-1 py-2.5 rounded-xl bg-emerald-600 disabled:opacity-40 text-white text-xs font-semibold"
                  >
                    Ativar / Salvar PIN
                  </button>
                  {savedPin && (
                    <>
                      <button type="button" onClick={onLockNow} className="px-3 py-2.5 rounded-xl bg-[#121318] border border-[#272a34] text-zinc-200 text-xs font-medium">
                        Bloquear
                      </button>
                      <button type="button" onClick={() => { setPinTemp(''); onSavePin(''); }} className="px-3 py-2.5 rounded-xl bg-rose-500/15 text-rose-400 text-xs font-medium">
                        Remover
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="bg-[#16181f] border border-[#222530] rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Download size={15} className="text-emerald-400"/>
                  <span className="text-xs font-semibold text-zinc-200">Exportação e Backup Local</span>
                </div>
                <button
                  type="button"
                  onClick={onExportBackup}
                  className="w-full py-3 rounded-xl bg-[#121318] hover:bg-zinc-800 border border-[#272a34] text-zinc-100 text-xs font-semibold flex items-center justify-center gap-2"
                >
                  <Download size={15} className="text-emerald-400"/> Baixar Backup Completo (.JSON)
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
