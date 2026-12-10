import React from 'react';
import { ArrowLeft, FileDown, Printer } from 'lucide-react';
import type { ReceiptPayload } from '../../types/siva';
import { downloadReciboPdf } from '../../utils/pdfReports';
import { formatInvoiceNum, formatMt } from './api';

interface ReceiptViewProps {
  receipt: ReceiptPayload;
  onBackToMesas: () => void;
}

export function ReceiptView({ receipt, onBackToMesas }: ReceiptViewProps) {
  const titleMap: Record<ReceiptPayload['kind'], string> = {
    venda: 'Recibo de Venda Finalizada',
    conta: 'Pré-Conta de Mesa',
    divida: 'Comprovativo de Conta Corrente (Dívida)',
    fecho: 'Comprovativo de Fecho de Caixa',
  };

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="no-print flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-0.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#12427a] dark:text-sky-400">
            Documento de Caixa
          </p>
          <h1 className="font-display text-2xl sm:text-[26px] font-extrabold text-slate-900 dark:text-white tracking-tight">
            {titleMap[receipt.kind]}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Emitido em <span className="font-mono-tabular font-medium">{receipt.issuedAt}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => downloadReciboPdf(receipt)}
            className="h-9 px-4 rounded-xl bg-sky-100 hover:bg-sky-200 border border-sky-300 text-[#0b264a] dark:bg-sky-900/45 dark:hover:bg-sky-900/75 dark:border-sky-700 dark:text-sky-100 text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-xs cursor-pointer whitespace-nowrap transition-colors"
          >
            <FileDown className="w-4 h-4" />
            <span>Baixar PDF</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-4 rounded-xl bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-900 dark:bg-emerald-900/45 dark:hover:bg-emerald-900/75 dark:border-emerald-700 dark:text-emerald-100 text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-xs cursor-pointer whitespace-nowrap transition-colors"
          >
            <Printer className="w-4 h-4" />
            <span>Imprimir Recibo</span>
          </button>
          <button
            type="button"
            onClick={onBackToMesas}
            className="h-9 px-3.5 rounded-xl bg-sky-100 hover:bg-sky-200 border border-sky-300 text-[#0b264a] dark:bg-sky-900/45 dark:hover:bg-sky-900/75 dark:border-sky-700 dark:text-sky-100 text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-xs cursor-pointer whitespace-nowrap transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar às Mesas</span>
          </button>
        </div>
      </div>

      {/* Folha de Impressão (80mm / A4 compatível) */}
      <div className="print-only-sheet mx-auto max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white text-slate-900 p-6 shadow-md space-y-4">
        <div className="text-center border-b border-dashed border-slate-300 pb-4 space-y-1">
          <div className="font-display text-xl font-extrabold tracking-tight">
            {receipt.empresa.nome}
          </div>
          <div className="font-mono-tabular text-xs text-slate-600">
            NUIT: {receipt.empresa.nuit || '—'} · Tel: {receipt.empresa.contacto || '—'}
          </div>
          <div className="text-xs text-slate-600">{receipt.empresa.address}</div>
          <div className="pt-2 font-display text-xs font-bold uppercase tracking-wider text-[#12427a]">
            {titleMap[receipt.kind]}
          </div>
        </div>

        {receipt.kind === 'fecho' && receipt.caixa && receipt.fechoStats ? (
          <div className="space-y-3 text-sm">
            <div className="space-y-1 text-xs font-mono-tabular">
              <div className="flex justify-between">
                <span>Turno Caixa:</span>
                <strong>#{receipt.caixa.id}</strong>
              </div>
              <div className="flex justify-between">
                <span>Operador:</span>
                <strong>{receipt.operatorName}</strong>
              </div>
              <div className="flex justify-between">
                <span>Abertura:</span>
                <span>
                  {receipt.caixa.data} {receipt.caixa.hora}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Fecho:</span>
                <span>
                  {receipt.caixa.data_final} {receipt.caixa.hora_final}
                </span>
              </div>
            </div>

            <div className="border-t border-dashed border-slate-300 pt-3 space-y-1.5 font-mono-tabular text-xs">
              <div className="flex justify-between">
                <span>Fundo Inicial:</span>
                <span>{formatMt(receipt.caixa.valor_inicial)}</span>
              </div>
              <div className="flex justify-between">
                <span>Nº de Vendas:</span>
                <span>{receipt.fechoStats.salesCount}</span>
              </div>
              <div className="flex justify-between">
                <span>CASH:</span>
                <span>{formatMt(receipt.fechoStats.cashTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>M-PESA:</span>
                <span>{formatMt(receipt.fechoStats.mpesaTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>E-MOLA:</span>
                <span>{formatMt(receipt.fechoStats.emolaTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>POS:</span>
                <span>{formatMt(receipt.fechoStats.posTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Dívida em Aberto:</span>
                <span>{formatMt(receipt.fechoStats.dividaTotal)}</span>
              </div>
              <div className="flex justify-between border-t border-dashed border-slate-300 pt-2 text-sm font-bold">
                <span>Valor Final Apurado:</span>
                <span>{formatMt(receipt.caixa.valor_final)}</span>
              </div>
            </div>
          </div>
        ) : (
          receipt.invoice && (
            <div className="space-y-3 text-sm">
              <div className="space-y-1 text-xs font-mono-tabular">
                <div className="flex justify-between">
                  <span>Fatura:</span>
                  <strong>#{formatInvoiceNum(receipt.invoice.invoice_id)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Data do Caixa:</span>
                  <span>{receipt.invoice.order_date}</span>
                </div>
                <div className="flex justify-between">
                  <span>Mesa / Balcão:</span>
                  <span>
                    {receipt.invoice.mesa === '55' ? 'Balcão (55)' : `Mesa ${receipt.invoice.mesa}`}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Cliente:</span>
                  <span>{receipt.clientName || 'Consumidor Final'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Operador:</span>
                  <span>{receipt.operatorName}</span>
                </div>
              </div>

              <div className="border-t border-b border-dashed border-slate-300 py-3">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-1 text-left">Item</th>
                      <th className="py-1 text-right">Qtd</th>
                      <th className="py-1 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono-tabular">
                    {(receipt.details ?? []).map((d) => (
                      <tr key={d.id}>
                        <td className="py-1.5 pr-2 font-sans">{d.product_name}</td>
                        <td className="py-1.5 text-right">{d.qty}</td>
                        <td className="py-1.5 text-right">{d.total.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-1 text-xs font-mono-tabular">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>{formatMt(receipt.invoice.subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span>IVA:</span>
                  <span>{formatMt(receipt.ivaTotal ?? 0)}</span>
                </div>
                <div className="flex justify-between text-base font-bold pt-1">
                  <span>TOTAL:</span>
                  <span>{formatMt(receipt.invoice.total)}</span>
                </div>
              </div>

              {receipt.payment && (
                <div className="border-t border-dashed border-slate-300 pt-2 space-y-1 text-xs font-mono-tabular">
                  {receipt.payment.cash > 0 && (
                    <div className="flex justify-between">
                      <span>Pago CASH:</span>
                      <span>{formatMt(receipt.payment.cash)}</span>
                    </div>
                  )}
                  {receipt.payment.mpesa > 0 && (
                    <div className="flex justify-between">
                      <span>Pago M-PESA:</span>
                      <span>{formatMt(receipt.payment.mpesa)}</span>
                    </div>
                  )}
                  {receipt.payment.emola > 0 && (
                    <div className="flex justify-between">
                      <span>Pago E-MOLA:</span>
                      <span>{formatMt(receipt.payment.emola)}</span>
                    </div>
                  )}
                  {receipt.payment.pos > 0 && (
                    <div className="flex justify-between">
                      <span>Pago POS:</span>
                      <span>{formatMt(receipt.payment.pos)}</span>
                    </div>
                  )}
                  {receipt.payment.valor_recebido > 0 && (
                    <div className="flex justify-between">
                      <span>Valor Recebido:</span>
                      <span>{formatMt(receipt.payment.valor_recebido)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold">
                    <span>Troco:</span>
                    <span>{formatMt(receipt.payment.troco)}</span>
                  </div>
                </div>
              )}

              {receipt.kind === 'divida' && receipt.debt && (
                <div className="border-t border-dashed border-slate-300 pt-2 space-y-1 text-xs font-mono-tabular">
                  <div className="flex justify-between">
                    <span>Celular Associado:</span>
                    <strong>{receipt.debt.celular || '—'}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Estado da Dívida:</span>
                    <strong>{receipt.debt.estado === 1 ? 'Pago / Liquidada' : 'Em Aberto'}</strong>
                  </div>
                  <div className="flex justify-between font-bold">
                    <span>Saldo Devedor:</span>
                    <span>{formatMt(receipt.debt.valor)}</span>
                  </div>
                </div>
              )}
            </div>
          )
        )}

        <div className="text-center border-t border-dashed border-slate-300 pt-3 text-[11px] text-slate-500 space-y-0.5">
          <div>Este talão é apenas comprovativo de pagamento, não substitui recibo.</div>
          <div className="font-semibold text-slate-600">
            Obrigado pela preferência · Volte Sempre!
          </div>
        </div>
      </div>
    </div>
  );
}
