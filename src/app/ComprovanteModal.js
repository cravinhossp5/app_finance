"use client";

import { useState } from 'react';
import {
  X, Camera, FileText, Mail, Landmark, Sparkles, CheckCircle, Loader2, Bookmark, RefreshCw, Upload
} from 'lucide-react';
import { detectarCategoriaAuto, aplicarRegraLugarNoTexto } from './SettingsModal';

export default function ComprovanteModal({
  onClose,
  bancos = [],
  regrasLugares = [],
  onConfirmarLancamento,
  onSaveRegraRapida,
  onSyncGmailManual,
  onSyncOpenFinance,
  textoInicial = '',
  showToast
}) {
  const hojeISO = new Date().toISOString().split('T')[0];
  const [aba, setAba] = useState('comprovante'); // 'comprovante' | 'gmail' | 'openfinance'

  // Estado Comprovante (Imagem / PDF / Texto)
  const [arquivoNome, setArquivoNome] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [textoLivre, setTextoLivre] = useState(textoInicial || '');
  const [analisando, setAnalisando] = useState(false);
  const [dadosExtraidos, setDadosExtraidos] = useState(null);
  const [salvarRegra, setSalvarRegra] = useState(false);

  // Estado Open Finance (Pluggy)
  const [pluggyClientId, setPluggyClientId] = useState('');
  const [pluggyClientSecret, setPluggyClientSecret] = useState('');
  const [pluggyItemId, setPluggyItemId] = useState('');
  const [syncLoading, setSyncLoading] = useState(false);

  const inputCls =
    'w-full bg-[#181a20] border border-[#272a34] rounded-xl p-3 text-xs font-medium text-zinc-100 outline-none focus:border-emerald-500/50';

  const aplicarRegrasNoResultado = (res) => {
    const descBruta = res.descricao || res.estabelecimento || 'Pagamento Comprovante';
    const regraHit = aplicarRegraLugarNoTexto(descBruta, regrasLugares);
    const catAuto = regraHit?.categoria || res.categoria || detectarCategoriaAuto(descBruta, regrasLugares);
    return {
      descricao: regraHit?.nomeExibicao || descBruta,
      razaoSocialOriginal: descBruta,
      valor: Number(res.valor) || 0,
      data: res.dataISO || hojeISO,
      tipo:
        regraHit?.tipoLancamento && regraHit.tipoLancamento !== 'Padrao'
          ? regraHit.tipoLancamento
          : (res.tipo || 'Pix / Débito'),
      categoria: catAuto || 'Geral',
      banco: res.banco || bancos[0]?.nome || bancos[0] || 'Pix / Conta',
      status: res.status || 'Pago'
    };
  };

  const analisarTextoLocal = (txt) => {
    const clean = String(txt || '').trim();
    const mVal = clean.match(/R\$\s*([0-9.]+,[0-9]{2}|[0-9]+\.[0-9]{2}|[0-9]+)/i) ||
      clean.match(/([0-9]{1,3}(?:\.[0-9]{3})*,[0-9]{2})/);
    let valor = 0;
    if (mVal) {
      let s = mVal[1];
      if (s.includes('.') && s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
      else if (s.includes(',')) s = s.replace(',', '.');
      valor = parseFloat(s) || 0;
    }

    const mData = clean.match(/\b(\d{2})\/(\d{2})\/(\d{2,4})\b/);
    let dataISO = hojeISO;
    if (mData) {
      const ano = mData[3].length === 2 ? `20${mData[3]}` : mData[3];
      dataISO = `${ano}-${mData[2]}-${mData[1]}`;
    }

    let estab = '';
    const mPara = clean.match(/(?:para|recebedor|benefici[aá]rio|estabelecimento|destino|favorecido|em)\s*[:\-]?\s*([A-Za-z0-9À-ÿ\s.&*\-\/]{3,45})/i);
    if (mPara && mPara[1]) {
      estab = mPara[1].split(/\n|CPF|CNPJ|R\$|Banco|Institui/i)[0].trim();
    }
    if (!estab) {
      estab = clean.split('\n').find((l) => l.trim().length >= 3 && !/^R\$|^\d/.test(l.trim()))?.trim().slice(0, 45) || 'Comprovante Pix/Boleto';
    }

    const norm = clean.toLowerCase();
    const isCartao = /cr[eé]dito|fatura|mastercard|visa|elo|compra aprovada/.test(norm);
    const isBoleto = /boleto|c[oó]digo de barras|vencimento/.test(norm);

    return aplicarRegrasNoResultado({
      descricao: estab,
      valor,
      dataISO,
      tipo: isCartao ? 'Avulso' : (isBoleto ? 'Conta Fixa' : 'Pix / Débito'),
      status: isCartao ? 'Pendente' : 'Pago'
    });
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setArquivoNome(file.name);
    setAnalisando(true);

    try {
      if (file.type.startsWith('image/')) {
        setPreviewUrl(URL.createObjectURL(file));
      } else {
        setPreviewUrl('');
      }

      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          resolve(result.includes(',') ? result.split(',')[1] : result);
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base64,
          mimeType: file.type || 'image/jpeg',
          fileName: file.name,
          textoExtra: textoLivre
        })
      }).then((r) => r.json());

      if (res?.success && res.dados) {
        setDadosExtraidos(aplicarRegrasNoResultado(res.dados));
        showToast('Comprovante lido! Confira os campos abaixo.');
      } else {
        const fallback = analisarTextoLocal(res?.textoExtraido || textoLivre || file.name);
        setDadosExtraidos(fallback);
        showToast(res?.message || 'Preencha ou ajuste os campos extraídos do comprovante.', 'error');
      }
    } catch (_) {
      setDadosExtraidos(analisarTextoLocal(textoLivre || file.name));
      showToast('Não foi possível ler a imagem automaticamente; ajuste manualmente abaixo.', 'error');
    } finally {
      setAnalisando(false);
    }
  };

  const handleAnalisarTexto = async () => {
    if (!textoLivre.trim()) return;
    setAnalisando(true);
    try {
      const res = await fetch('/api/receipt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ textoExtra: textoLivre })
      }).then((r) => r.json()).catch(() => null);

      if (res?.success && res.dados) {
        setDadosExtraidos(aplicarRegrasNoResultado(res.dados));
      } else {
        setDadosExtraidos(analisarTextoLocal(textoLivre));
      }
    } finally {
      setAnalisando(false);
    }
  };

  const handleSalvarComprovante = async () => {
    if (!dadosExtraidos || dadosExtraidos.valor <= 0) return;

    if (salvarRegra && onSaveRegraRapida && dadosExtraidos.razaoSocialOriginal) {
      await onSaveRegraRapida({
        id: `reg_${Date.now()}`,
        termo: dadosExtraidos.razaoSocialOriginal.toLowerCase().trim(),
        nomeExibicao: dadosExtraidos.descricao.trim(),
        categoria: dadosExtraidos.categoria.trim() || 'Geral',
        tipoLancamento:
          ['Parcela Imóvel', 'Juros de Obra', 'Conta Fixa'].includes(dadosExtraidos.tipo)
            ? dadosExtraidos.tipo
            : 'Padrao',
        dividaId: ''
      });
    }

    const dBR = dadosExtraidos.data.split('-').reverse().join('/');
    await onConfirmarLancamento(
      [
        dBR,
        dadosExtraidos.tipo,
        Number(dadosExtraidos.valor),
        dadosExtraidos.descricao.trim(),
        dadosExtraidos.categoria.trim() || 'Geral',
        dadosExtraidos.banco,
        dadosExtraidos.status,
        `${dBR} [AUTO]`
      ],
      'comprovante'
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-[315] flex items-end md:items-center justify-center p-2 md:p-4">
      <div className="bg-[#121318] border border-[#1f2128] rounded-2xl w-full max-w-lg max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#1f2128] flex justify-between items-center bg-[#0d0e13]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
              <Camera size={18} />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">Captura Inteligente (Sem MacroDroid)</h3>
              <p className="text-[11px] text-zinc-400">Print/PDF de Comprovante, E-mails do Gmail e Open Finance</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg bg-[#181a20] text-zinc-400 hover:text-white">
            <X size={17} />
          </button>
        </div>

        {/* Sub-abas */}
        <div className="flex gap-1 px-4 pt-3 pb-2 border-b border-[#1f2128] bg-[#0d0e13]">
          {[
            { id: 'comprovante', label: 'Print / PDF', icon: <Camera size={13} /> },
            { id: 'gmail', label: 'E-mails Bancários', icon: <Mail size={13} /> },
            { id: 'openfinance', label: 'Open Finance', icon: <Landmark size={13} /> }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setAba(t.id)}
              className={`flex-1 py-2 px-2 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-all ${
                aba === t.id ? 'bg-emerald-600 text-white' : 'text-zinc-400 hover:bg-[#181a20]'
              }`}
            >
              {t.icon} {t.label}
            </button>
          ))}
        </div>

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {aba === 'comprovante' && (
            <>
              <div className="bg-[#16181f] border border-[#222530] rounded-xl p-4 space-y-3">
                <p className="text-[11px] text-zinc-400">
                  Envie uma <strong>foto/print do comprovante Pix, Boleto ou PDF</strong> — ou cole o texto copiado do banco. Suas <strong>Regras de Lugares</strong> são aplicadas na hora.
                </p>

                <label className="w-full py-4 px-4 rounded-xl border border-dashed border-emerald-500/40 bg-emerald-500/5 hover:bg-emerald-500/10 text-emerald-400 text-xs font-semibold flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-all">
                  {analisando ? (
                    <>
                      <Loader2 size={20} className="animate-spin" />
                      <span>Lendo comprovante...</span>
                    </>
                  ) : (
                    <>
                      <Upload size={20} />
                      <span>{arquivoNome ? `Arquivo: ${arquivoNome}` : 'Selecionar Print, Foto ou PDF do Comprovante'}</span>
                      <span className="text-[10px] text-zinc-400 font-normal">JPG, PNG, WEBP ou PDF</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>

                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt="Prévia do comprovante"
                    className="max-h-36 mx-auto rounded-xl border border-[#272a34] object-contain"
                  />
                )}

                <div className="space-y-2">
                  <textarea
                    rows={3}
                    placeholder="Ou cole aqui o texto copiado do comprovante Pix / Boleto / Notificação..."
                    value={textoLivre}
                    onChange={(e) => setTextoLivre(e.target.value)}
                    className={`${inputCls} text-[11px]`}
                  />
                  <button
                    type="button"
                    disabled={analisando || !textoLivre.trim()}
                    onClick={handleAnalisarTexto}
                    className="w-full py-2.5 rounded-xl bg-[#121318] border border-[#272a34] hover:border-emerald-500/40 text-zinc-200 text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-40"
                  >
                    <Sparkles size={14} className="text-emerald-400" /> Extrair Dados do Texto
                  </button>
                </div>
              </div>

              {dadosExtraidos && (
                <div className="bg-[#16181f] border border-emerald-500/30 rounded-xl p-4 space-y-3">
                  <span className="text-xs font-semibold text-emerald-400 block">
                    Dados Identificados (edite se necessário)
                  </span>

                  <input
                    type="text"
                    value={dadosExtraidos.descricao}
                    onChange={(e) => setDadosExtraidos({ ...dadosExtraidos, descricao: e.target.value })}
                    placeholder="Descrição / Estabelecimento"
                    className={inputCls}
                  />

                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="number"
                      step="any"
                      value={dadosExtraidos.valor}
                      onChange={(e) => setDadosExtraidos({ ...dadosExtraidos, valor: Number(e.target.value) || 0 })}
                      placeholder="Valor R$"
                      className={inputCls}
                    />
                    <input
                      type="date"
                      value={dadosExtraidos.data}
                      onChange={(e) => setDadosExtraidos({ ...dadosExtraidos, data: e.target.value })}
                      className={inputCls}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={dadosExtraidos.categoria}
                      onChange={(e) => setDadosExtraidos({ ...dadosExtraidos, categoria: e.target.value })}
                      placeholder="Categoria"
                      className={inputCls}
                    />
                    <select
                      value={dadosExtraidos.tipo}
                      onChange={(e) => setDadosExtraidos({ ...dadosExtraidos, tipo: e.target.value })}
                      className={inputCls}
                    >
                      <option value="Pix / Débito">Pix / Débito</option>
                      <option value="Avulso">Cartão de Crédito</option>
                      <option value="Conta Fixa">Conta Fixa / Boleto</option>
                      <option value="Parcela Imóvel">Parcela Imóvel</option>
                      <option value="Juros de Obra">Juros de Obra</option>
                    </select>
                  </div>

                  <select
                    value={dadosExtraidos.banco}
                    onChange={(e) => setDadosExtraidos({ ...dadosExtraidos, banco: e.target.value })}
                    className={inputCls}
                  >
                    {bancos.map((b, idx) => (
                      <option key={idx} value={b.nome || b}>
                        {b.nome || b}
                      </option>
                    ))}
                    <option value="Pix / Conta">Pix / Conta</option>
                    <option value="Boleto / Débito">Boleto / Débito</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setSalvarRegra(!salvarRegra)}
                    className={`w-full py-2 px-3 rounded-xl text-[11px] font-medium border flex items-center justify-center gap-1.5 ${
                      salvarRegra
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                        : 'bg-[#121318] border-[#1f2128] text-zinc-400'
                    }`}
                  >
                    <Bookmark size={13} />
                    {salvarRegra
                      ? `✓ Pré-salvar "${dadosExtraidos.razaoSocialOriginal}" para próximas vezes`
                      : 'Pré-salvar esta razão social como regra fixa?'}
                  </button>

                  <button
                    type="button"
                    onClick={handleSalvarComprovante}
                    className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle size={15} /> Confirmar e Lançar no Supabase
                  </button>
                </div>
              )}
            </>
          )}

          {aba === 'gmail' && (
            <div className="space-y-3">
              <div className="bg-[#16181f] border border-[#222530] rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Mail size={16} className="text-emerald-400" />
                  <span className="text-xs font-semibold text-zinc-100">
                    Captura Automática via E-mails dos Bancos (Gmail)
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Um robô na nuvem (rodando a cada 15 min no servidor do Google) lê automaticamente os e-mails de <strong>boletos (ex: Pafil Empreendimentos), compras, Pix e faturas</strong> de Nubank, Itaú, Inter, C6 e Caixa, grava no Supabase sem duplicar e envia um <strong>Push Nativo</strong> no seu celular.
                </p>
                <button
                  type="button"
                  disabled={syncLoading}
                  onClick={async () => {
                    if (!onSyncGmailManual) return;
                    setSyncLoading(true);
                    try {
                      await onSyncGmailManual();
                    } finally {
                      setSyncLoading(false);
                    }
                  }}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <RefreshCw size={14} className={syncLoading ? 'animate-spin' : ''} />
                  {syncLoading ? 'Verificando e-mails...' : 'Sincronizar E-mails Bancários Agora'}
                </button>
              </div>
            </div>
          )}

          {aba === 'openfinance' && (
            <div className="space-y-3">
              <div className="bg-[#16181f] border border-[#222530] rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Landmark size={16} className="text-emerald-400" />
                  <span className="text-xs font-semibold text-zinc-100">
                    Conector Open Finance Brasil (Pluggy)
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  Conecte suas contas reais (Itaú, Nubank, Inter, C6, Caixa) via <strong>Open Finance (Pluggy API)</strong> para sincronizar saldos reais e transações direto no Supabase.
                </p>

                <input
                  type="text"
                  placeholder="Pluggy Client ID"
                  value={pluggyClientId}
                  onChange={(e) => setPluggyClientId(e.target.value)}
                  className={inputCls}
                />
                <input
                  type="password"
                  placeholder="Pluggy Client Secret"
                  value={pluggyClientSecret}
                  onChange={(e) => setPluggyClientSecret(e.target.value)}
                  className={inputCls}
                />
                <input
                  type="text"
                  placeholder="Pluggy Item ID (da conta conectada)"
                  value={pluggyItemId}
                  onChange={(e) => setPluggyItemId(e.target.value)}
                  className={inputCls}
                />

                <button
                  type="button"
                  disabled={syncLoading || !pluggyClientId || !pluggyClientSecret || !pluggyItemId}
                  onClick={async () => {
                    if (!onSyncOpenFinance) return;
                    setSyncLoading(true);
                    try {
                      await onSyncOpenFinance({
                        clientId: pluggyClientId.trim(),
                        clientSecret: pluggyClientSecret.trim(),
                        itemId: pluggyItemId.trim()
                      });
                    } finally {
                      setSyncLoading(false);
                    }
                  }}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <RefreshCw size={14} className={syncLoading ? 'animate-spin' : ''} />
                  {syncLoading ? 'Sincronizando Open Finance...' : 'Sincronizar Contas & Transações via Pluggy'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
