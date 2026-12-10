import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { FileDown, Printer, X } from 'lucide-react';
import type {
  AberturaFechoSheetData,
  DevedorRow,
  DiarioMargensReportData,
  DiarioStockReportData,
  EmpresaInfo,
  FechoDiaReportData,
  FechoUsuarioReportData,
  PeriodicoStockReportData,
  PeriodicoVendasDetalhadoData,
  ProductRecord,
  SafeUser,
  TransferHistoryRow,
} from '../types/siva';
import {
  downloadAberturaFechoPdf,
  downloadDiarioMargensPdf,
  downloadDiarioStockPdf,
  downloadFechoDiaPdf,
  downloadFechoUsuarioPdf,
  downloadListaCodigosPdf,
  downloadListaDevedoresPdf,
  downloadListaProdutosPdf,
  downloadPeriodicoStockPdf,
  downloadPeriodicoVendasPdf,
  downloadTransferHistoryPdf,
  downloadUsuariosPdf,
} from '../utils/pdfReports';

export type PrintReportPayload =
  | { type: 'abertura-fecho'; data: AberturaFechoSheetData }
  | { type: 'fecho-dia'; data: FechoDiaReportData }
  | { type: 'diario-stock'; data: DiarioStockReportData }
  | { type: 'diario-margens'; data: DiarioMargensReportData }
  | { type: 'periodico-stock'; data: PeriodicoStockReportData }
  | { type: 'periodico-vendas'; data: PeriodicoVendasDetalhadoData }
  | { type: 'fecho-usuario'; data: FechoUsuarioReportData }
  | { type: 'lista-codigos'; empresa: EmpresaInfo; products: ProductRecord[] }
  | { type: 'lista-produtos'; empresa: EmpresaInfo; products: ProductRecord[] }
  | {
      type: 'lista-devedores';
      empresa: EmpresaInfo;
      dia1: string;
      dia2: string;
      rows: DevedorRow[];
      total: number;
    }
  | {
      type: 'transfer-history';
      empresa: EmpresaInfo;
      dia1: string;
      dia2: string;
      rows: TransferHistoryRow[];
    }
  | { type: 'usuarios'; empresa: EmpresaInfo; users: SafeUser[] };

interface PrintReportModalProps {
  report: PrintReportPayload | null;
  onClose: () => void;
}

function fmt(val: number): string {
  return Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtIso(iso: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function PrintReportModal({ report, onClose }: PrintReportModalProps) {
  useEffect(() => {
    if (!report) return;
    document.body.classList.add('siva-printing-modal');
    return () => {
      document.body.classList.remove('siva-printing-modal');
    };
  }, [report]);

  if (!report) return null;

  function handleDownloadPdf() {
    if (!report) return;
    switch (report.type) {
      case 'abertura-fecho':
        downloadAberturaFechoPdf(report.data);
        break;
      case 'fecho-dia':
        downloadFechoDiaPdf(report.data);
        break;
      case 'diario-stock':
        downloadDiarioStockPdf(report.data);
        break;
      case 'diario-margens':
        downloadDiarioMargensPdf(report.data);
        break;
      case 'periodico-stock':
        downloadPeriodicoStockPdf(report.data);
        break;
      case 'periodico-vendas':
        downloadPeriodicoVendasPdf(report.data);
        break;
      case 'fecho-usuario':
        downloadFechoUsuarioPdf(report.data);
        break;
      case 'lista-codigos':
        downloadListaCodigosPdf(report.products, report.empresa);
        break;
      case 'lista-produtos':
        downloadListaProdutosPdf(report.products, report.empresa);
        break;
      case 'lista-devedores':
        downloadListaDevedoresPdf(
          report.rows,
          report.total,
          report.dia1,
          report.dia2,
          report.empresa
        );
        break;
      case 'transfer-history':
        downloadTransferHistoryPdf(report.rows, report.dia1, report.dia2, report.empresa);
        break;
      case 'usuarios':
        downloadUsuariosPdf(report.users, report.empresa);
        break;
    }
  }

  const isWide =
    report.type === 'diario-stock' ||
    report.type === 'diario-margens' ||
    report.type === 'periodico-stock' ||
    report.type === 'periodico-vendas' ||
    report.type === 'fecho-usuario' ||
    report.type === 'lista-devedores' ||
    report.type === 'transfer-history';

  const docTitles: Record<PrintReportPayload['type'], string> = {
    'abertura-fecho': `Abertura e Fecho de Caixa #${
      report.type === 'abertura-fecho' ? report.data.caixa_id : ''
    }`,
    'fecho-dia': 'Fecho do Dia',
    'diario-stock': 'Mapa de Controle Diário de Stock',
    'diario-margens': 'Mapa de Controle Diário de Margens',
    'periodico-stock': 'Mapa de Controle de Stock Periódico',
    'periodico-vendas': 'Mapa de Controle de Vendas Periódico',
    'fecho-usuario': 'Relatório Periódico por Operador',
    'lista-codigos': 'Lista de Códigos dos Produtos',
    'lista-produtos': 'Lista de Produtos',
    'lista-devedores': 'Mapa de Controle de Devedores',
    'transfer-history': 'Relatório de Transferências (Armazém → POS)',
    usuarios: 'Lista de Usuários do Sistema',
  };

  return createPortal(
    <div
      id="siva-print-modal-root"
      className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 print:static print:bg-white print:p-0 print:overflow-visible"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`mx-auto space-y-3 print:space-y-0 ${
          isWide ? 'max-w-5xl' : 'max-w-3xl'
        } print:max-w-none`}
      >
        {/* Barra Superior de Acções */}
        <div className="no-print sticky top-2 z-10 flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 shadow-xl">
          <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
            {docTitles[report.type]}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="h-9 px-3.5 rounded-lg bg-[#12427a] hover:bg-[#0d325e] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
            >
              <FileDown className="w-4 h-4" />
              <span>Baixar PDF</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="h-9 px-3.5 rounded-lg bg-emerald-100 hover:bg-emerald-200 border border-emerald-300 text-emerald-900 text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Fechar</span>
            </button>
          </div>
        </div>

        {/* Folha de Impressão */}
        <div className="print-only-sheet bg-white text-slate-900 border border-slate-200 border-t-4 border-t-[#12427a] rounded-xl p-6 sm:p-8 shadow-xl space-y-5 text-xs">
          {report.type === 'abertura-fecho' && (
            <AberturaFechoPreview data={report.data} />
          )}
          {report.type === 'fecho-dia' && <FechoDiaPreview data={report.data} />}
          {report.type === 'diario-stock' && <DiarioStockPreview data={report.data} />}
          {report.type === 'diario-margens' && <DiarioMargensPreview data={report.data} />}
          {report.type === 'periodico-stock' && <PeriodicoStockPreview data={report.data} />}
          {report.type === 'periodico-vendas' && <PeriodicoVendasPreview data={report.data} />}
          {report.type === 'fecho-usuario' && <FechoUsuarioPreview data={report.data} />}
          {report.type === 'lista-codigos' && (
            <ListaCodigosPreview empresa={report.empresa} products={report.products} />
          )}
          {report.type === 'lista-produtos' && (
            <ListaProdutosPreview empresa={report.empresa} products={report.products} />
          )}
          {report.type === 'lista-devedores' && (
            <ListaDevedoresPreview
              empresa={report.empresa}
              dia1={report.dia1}
              dia2={report.dia2}
              rows={report.rows}
              total={report.total}
            />
          )}
          {report.type === 'transfer-history' && (
            <TransferHistoryPreview
              empresa={report.empresa}
              dia1={report.dia1}
              dia2={report.dia2}
              rows={report.rows}
            />
          )}
          {report.type === 'usuarios' && (
            <UsuariosPreview empresa={report.empresa} users={report.users} />
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

function SheetHeader({
  empresa,
  title,
  metaRight,
}: {
  empresa: EmpresaInfo;
  title: string;
  metaRight: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap justify-between items-start gap-4 pb-4 border-b-2 border-slate-200">
      <div>
        <h1 className="font-display text-lg font-extrabold text-[#12427a]">{empresa.nome}</h1>
        <div className="text-[11px] text-slate-600 leading-relaxed">
          NUIT: {empresa.nuit || '—'} · Tel: {empresa.contacto || '—'}
          <br />
          {empresa.address || '—'}
        </div>
      </div>
      <div className="text-right">
        <h2 className="font-display text-base font-extrabold text-slate-900">{title}</h2>
        <div className="text-[11px] text-slate-600 leading-relaxed">{metaRight}</div>
      </div>
    </div>
  );
}

function SheetSignatureFooter({ empresaNome }: { empresaNome: string }) {
  return (
    <div className="pt-6 text-center space-y-4">
      <div className="text-[11px] text-slate-700">{empresaNome}</div>
      <div className="text-[11px] font-bold">O RESPONSÁVEL</div>
      <div className="text-slate-500">_________________________________________</div>
      <div className="pt-3 border-t border-dashed border-slate-300 flex justify-between text-[10px] text-slate-500">
        <span>SiVA Software</span>
        <span>Documento impresso por computador</span>
      </div>
    </div>
  );
}

function AberturaFechoPreview({ data }: { data: AberturaFechoSheetData }) {
  return (
    <div className="space-y-4">
      <SheetHeader
        empresa={data.empresa}
        title={`ABERTURA E FECHO DE CAIXA #${data.caixa_id}`}
        metaRight={
          <>
            Operador: <strong>{data.operador_nome}</strong>
            <br />
            Estado: <strong>{data.estado_caixa === 2 ? 'Fechado' : 'Aberto'}</strong>
            <br />
            Emitido em: <span className="font-mono-tabular">{data.emitido_em}</span>
          </>
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="text-[10px] font-bold uppercase text-slate-500">Abertura</div>
          <div className="font-mono-tabular font-bold text-sm mt-0.5">{fmtIso(data.data_abertura)}</div>
          <div className="font-mono-tabular text-[11px] text-slate-500">{data.hora_abertura}</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="text-[10px] font-bold uppercase text-slate-500">Fecho</div>
          <div className="font-mono-tabular font-bold text-sm mt-0.5">{fmtIso(data.data_fecho)}</div>
          <div className="font-mono-tabular text-[11px] text-slate-500">{data.hora_fecho}</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="text-[10px] font-bold uppercase text-slate-500">Valor Inicial</div>
          <div className="font-mono-tabular font-bold text-sm mt-0.5">{fmt(data.valor_inicial)} MT</div>
          <div className="text-[11px] text-slate-500">{data.num_faturas} fatura(s)</div>
        </div>
        <div className="rounded-lg bg-[#12427a] text-white p-3">
          <div className="text-[10px] font-bold uppercase opacity-85">Total Vendido</div>
          <div className="font-mono-tabular font-bold text-sm mt-0.5">{fmt(data.total_faturas)} MT</div>
          <div className="font-mono-tabular text-[11px] opacity-85">
            Dívida: {fmt(data.divida_total)} MT
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2">
        <div className="flex justify-between text-[11px] font-extrabold uppercase text-emerald-900">
          <span>Meios de Pagamento do Turno</span>
          <span>Reconciliado com as Faturas</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {[
            { k: 'CASH', v: data.cash_total },
            { k: 'M-PESA', v: data.mpesa_total },
            { k: 'E-MOLA', v: data.emola_total },
            { k: 'POS', v: data.pos_total },
          ].map((m) => (
            <div key={m.k} className="rounded-md border border-emerald-200 bg-white p-2">
              <div className="text-[10px] font-bold text-slate-500">{m.k}</div>
              <div className="font-mono-tabular font-bold text-slate-900">{fmt(m.v)} MT</div>
            </div>
          ))}
          <div className="rounded-md bg-emerald-600 text-white p-2">
            <div className="text-[10px] font-bold opacity-90">Total Recebido</div>
            <div className="font-mono-tabular font-bold">{fmt(data.total_meios)} MT</div>
          </div>
        </div>
      </div>

      <div className="flex justify-between items-center rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5">
        <span>
          <strong>Conferência de Gaveta</strong> (Valor Inicial + Pagamentos em CASH)
        </span>
        <strong className="font-mono-tabular text-sm text-[#12427a]">
          {fmt(data.total_gaveta)} MT
        </strong>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="bg-slate-100 border-b-2 border-slate-300 text-slate-700">
              <th className="py-2 px-2 text-left">Fatura</th>
              <th className="py-2 px-2 text-left">Data</th>
              <th className="py-2 px-2 text-left">Mesa</th>
              <th className="py-2 px-2 text-right">Total</th>
              <th className="py-2 px-2 text-right">CASH</th>
              <th className="py-2 px-2 text-right">M-PESA</th>
              <th className="py-2 px-2 text-right">E-MOLA</th>
              <th className="py-2 px-2 text-right">POS</th>
              <th className="py-2 px-2 text-right">Dívida</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 font-mono-tabular">
            {data.detalhes_faturas.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-6 text-center text-slate-400 font-sans">
                  Sem faturas registadas neste turno.
                </td>
              </tr>
            ) : (
              data.detalhes_faturas.map((df) => (
                <tr key={df.invoice_id}>
                  <td className="py-1.5 px-2">#{String(df.invoice_id).padStart(5, '0')}</td>
                  <td className="py-1.5 px-2">{df.order_date}</td>
                  <td className="py-1.5 px-2 font-sans">
                    {Number(df.mesa) === 55 ? 'Balcão 55' : `Mesa ${df.mesa}`}
                  </td>
                  <td className="py-1.5 px-2 text-right">{fmt(df.total)}</td>
                  <td className="py-1.5 px-2 text-right">{fmt(df.cash)}</td>
                  <td className="py-1.5 px-2 text-right">{fmt(df.mpesa)}</td>
                  <td className="py-1.5 px-2 text-right">{fmt(df.emola)}</td>
                  <td className="py-1.5 px-2 text-right">{fmt(df.pos)}</td>
                  <td className="py-1.5 px-2 text-right">{fmt(df.divida)}</td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 border-t-2 border-slate-400 font-bold font-mono-tabular">
              <td colSpan={3} className="py-2 px-2 font-sans">
                TOTAIS DO TURNO (MT)
              </td>
              <td className="py-2 px-2 text-right">{fmt(data.total_faturas)}</td>
              <td className="py-2 px-2 text-right">{fmt(data.cash_total)}</td>
              <td className="py-2 px-2 text-right">{fmt(data.mpesa_total)}</td>
              <td className="py-2 px-2 text-right">{fmt(data.emola_total)}</td>
              <td className="py-2 px-2 text-right">{fmt(data.pos_total)}</td>
              <td className="py-2 px-2 text-right">{fmt(data.divida_total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function FechoDiaPreview({ data }: { data: FechoDiaReportData }) {
  return (
    <div className="space-y-4">
      <SheetHeader
        empresa={data.empresa}
        title="FECHO DO DIA"
        metaRight={
          <>
            Período: <strong className="font-mono-tabular">{data.periodo_label}</strong>
            <br />
            Operador: <strong>{data.operador_nome}</strong>
            <br />
            Emitido em: <span className="font-mono-tabular">{data.emitido_em}</span>
          </>
        }
      />

      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="text-[10px] font-bold uppercase text-slate-500">Faturas Emitidas</div>
          <div className="font-mono-tabular font-bold text-base mt-1">{data.num_faturas}</div>
        </div>
        <div className="rounded-lg bg-[#12427a] text-white p-3">
          <div className="text-[10px] font-bold uppercase opacity-85">Total Faturado</div>
          <div className="font-mono-tabular font-bold text-base mt-1">
            {fmt(data.total_faturas)} MT
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
          <div className="text-[10px] font-bold uppercase text-slate-500">Dívidas em Aberto</div>
          <div className="font-mono-tabular font-bold text-base text-red-600 mt-1">
            {fmt(data.divida_total)} MT
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2">
        <div className="text-[11px] font-extrabold uppercase text-emerald-900">
          Resumo Real por Meios de Pagamento
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {[
            { k: 'CASH', v: data.cash_total },
            { k: 'M-PESA', v: data.mpesa_total },
            { k: 'E-MOLA', v: data.emola_total },
            { k: 'POS', v: data.pos_total },
          ].map((m) => (
            <div key={m.k} className="rounded-md border border-emerald-200 bg-white p-2">
              <div className="text-[10px] font-bold text-slate-500">{m.k}</div>
              <div className="font-mono-tabular font-bold">{fmt(m.v)} MT</div>
            </div>
          ))}
          <div className="rounded-md bg-emerald-600 text-white p-2">
            <div className="text-[10px] font-bold opacity-90">Total Pago</div>
            <div className="font-mono-tabular font-bold">{fmt(data.total_meios)} MT</div>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[11px]">
          <thead>
            <tr className="bg-slate-100 border-b-2 border-slate-300 text-slate-700">
              <th className="py-2 px-2 text-left">Fatura</th>
              <th className="py-2 px-2 text-left">Data</th>
              <th className="py-2 px-2 text-left">Mesa</th>
              <th className="py-2 px-2 text-left">Operador</th>
              <th className="py-2 px-2 text-right">Total</th>
              <th className="py-2 px-2 text-right">CASH</th>
              <th className="py-2 px-2 text-right">M-PESA</th>
              <th className="py-2 px-2 text-right">E-MOLA</th>
              <th className="py-2 px-2 text-right">POS</th>
              <th className="py-2 px-2 text-right">Dívida</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 font-mono-tabular">
            {data.detalhes_faturas.length === 0 ? (
              <tr>
                <td colSpan={10} className="py-6 text-center text-slate-400 font-sans">
                  Nenhuma fatura encontrada para este período.
                </td>
              </tr>
            ) : (
              data.detalhes_faturas.map((df) => (
                <tr key={df.invoice_id}>
                  <td className="py-1.5 px-2">#{String(df.invoice_id).padStart(5, '0')}</td>
                  <td className="py-1.5 px-2">{df.order_date}</td>
                  <td className="py-1.5 px-2 font-sans">
                    {Number(df.mesa) === 55 ? 'Balcão 55' : `Mesa ${df.mesa}`}
                  </td>
                  <td className="py-1.5 px-2 font-sans">{df.customer_name}</td>
                  <td className="py-1.5 px-2 text-right">{fmt(df.total)}</td>
                  <td className="py-1.5 px-2 text-right">{fmt(df.cash)}</td>
                  <td className="py-1.5 px-2 text-right">{fmt(df.mpesa)}</td>
                  <td className="py-1.5 px-2 text-right">{fmt(df.emola)}</td>
                  <td className="py-1.5 px-2 text-right">{fmt(df.pos)}</td>
                  <td className="py-1.5 px-2 text-right">{fmt(df.divida)}</td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 border-t-2 border-slate-400 font-bold font-mono-tabular">
              <td colSpan={4} className="py-2 px-2 font-sans">
                TOTAIS RECONCILIADOS (MT)
              </td>
              <td className="py-2 px-2 text-right">{fmt(data.total_faturas)}</td>
              <td className="py-2 px-2 text-right">{fmt(data.cash_total)}</td>
              <td className="py-2 px-2 text-right">{fmt(data.mpesa_total)}</td>
              <td className="py-2 px-2 text-right">{fmt(data.emola_total)}</td>
              <td className="py-2 px-2 text-right">{fmt(data.pos_total)}</td>
              <td className="py-2 px-2 text-right">{fmt(data.divida_total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function DiarioStockPreview({ data }: { data: DiarioStockReportData }) {
  return (
    <div className="space-y-4">
      <div className="text-center font-display text-sm font-extrabold uppercase text-slate-900">
        MAPA DE CONTROLE DE {data.empresa.nome}, REFERENTE AO DIA {data.data}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[11px] border border-slate-300">
          <thead>
            <tr className="bg-[#cbd1fc] text-slate-900 font-bold">
              <th className="p-2 border border-slate-300 text-left">Produto</th>
              <th className="p-2 border border-slate-300 text-center">Stock Inicial</th>
              <th className="p-2 border border-slate-300 text-center">Entrada</th>
              <th className="p-2 border border-slate-300 text-center">Saída</th>
              <th className="p-2 border border-slate-300 text-center">Ajuste</th>
              <th className="p-2 border border-slate-300 text-center">Stock Final</th>
              <th className="p-2 border border-slate-300 text-right">Preço Unit.</th>
              <th className="p-2 border border-slate-300 text-right">Valor Total</th>
              <th className="p-2 border border-slate-300 text-right">IVA</th>
            </tr>
          </thead>
          <tbody className="font-mono-tabular">
            {data.rows.map((r) => (
              <tr key={r.pid}>
                <td className="p-1.5 border border-slate-200 font-sans font-medium">
                  {r.pname.toUpperCase()}
                </td>
                <td className="p-1.5 border border-slate-200 text-center">{r.stock_inicial}</td>
                <td className="p-1.5 border border-slate-200 text-center">{r.entrada}</td>
                <td className="p-1.5 border border-slate-200 text-center">{r.saida}</td>
                <td className="p-1.5 border border-slate-200 text-center">
                  {r.ajuste === 0 ? '-' : r.ajuste}
                </td>
                <td className="p-1.5 border border-slate-200 text-center">{r.stock_final}</td>
                <td className="p-1.5 border border-slate-200 text-right">{fmt(r.saleprice)}</td>
                <td className="p-1.5 border border-slate-200 text-right">
                  {r.saida < 1 ? '-' : fmt(r.valor_total)}
                </td>
                <td className="p-1.5 border border-slate-200 text-right">{fmt(r.t_iva)}</td>
              </tr>
            ))}
            <tr className="font-bold bg-slate-50">
              <td colSpan={7} className="p-1.5 border border-slate-300 font-sans">
                MERCADORIA ANTERIOR
              </td>
              <td className="p-1.5 border border-slate-300 text-right">
                {fmt(data.summary.mercadoria_anterior)} MT
              </td>
              <td className="p-1.5 border border-slate-300 text-center">-----</td>
            </tr>
            <tr className="font-bold bg-slate-50">
              <td colSpan={7} className="p-1.5 border border-slate-300 font-sans">
                STOCK ANT
              </td>
              <td className="p-1.5 border border-slate-300 text-right">
                {data.summary.stock_ant}
              </td>
              <td className="p-1.5 border border-slate-300 text-center">-----</td>
            </tr>
            <tr className="font-bold bg-slate-50">
              <td colSpan={7} className="p-1.5 border border-slate-300 font-sans">
                TOTAL DE ITENS VENDIDOS
              </td>
              <td className="p-1.5 border border-slate-300 text-right">
                {data.summary.total_itens_vendidos}
              </td>
              <td className="p-1.5 border border-slate-300 text-right">
                {fmt(data.summary.total_iva)} MT
              </td>
            </tr>
            <tr className="font-bold bg-slate-50">
              <td colSpan={7} className="p-1.5 border border-slate-300 font-sans">
                TOTAL VENDIDO (Líquido sem Dívida)
              </td>
              <td className="p-1.5 border border-slate-300 text-right">
                {fmt(data.summary.total_vendido)} ({fmt(data.summary.total_vendido_liquido)}) MT
              </td>
              <td className="p-1.5 border border-slate-300 text-right">
                {fmt(data.summary.total_iva)} MT
              </td>
            </tr>
            <tr className="font-bold bg-slate-50">
              <td colSpan={7} className="p-1.5 border border-slate-300 font-sans">
                TOTAL DÍVIDA
              </td>
              <td className="p-1.5 border border-slate-300 text-right">
                {fmt(data.summary.total_divida)} MT
              </td>
              <td className="p-1.5 border border-slate-300 text-center">-----</td>
            </tr>
            <tr className="font-bold bg-slate-50">
              <td colSpan={7} className="p-1.5 border border-slate-300 font-sans">
                STOCK TOTAL ACTUAL
              </td>
              <td className="p-1.5 border border-slate-300 text-right">
                {data.summary.stock_total_actual}
              </td>
              <td className="p-1.5 border border-slate-300 text-center">-----</td>
            </tr>
            <tr className="font-bold bg-slate-50">
              <td colSpan={7} className="p-1.5 border border-slate-300 font-sans">
                MERCADORIA ACTUAL
              </td>
              <td className="p-1.5 border border-slate-300 text-right">
                {fmt(data.summary.mercadoria_actual)} MT
              </td>
              <td className="p-1.5 border border-slate-300 text-center">-----</td>
            </tr>
          </tbody>
        </table>
      </div>
      <SheetSignatureFooter empresaNome={data.empresa.nome} />
    </div>
  );
}

function DiarioMargensPreview({ data }: { data: DiarioMargensReportData }) {
  return (
    <div className="space-y-4">
      <div className="text-center font-display text-sm font-extrabold uppercase text-slate-900">
        MAPA DE CONTROLE DE {data.empresa.nome} DE MARGENS, REFERENTE AO DIA {data.data}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[11px] border border-slate-300">
          <thead>
            <tr className="bg-[#cbd1fc] text-slate-900 font-bold">
              <th className="p-2 border border-slate-300 text-left">Produto</th>
              <th className="p-2 border border-slate-300 text-right">Preço de Compra</th>
              <th className="p-2 border border-slate-300 text-right">Preço de Venda</th>
              <th className="p-2 border border-slate-300 text-center">Quantidade</th>
              <th className="p-2 border border-slate-300 text-right">Total</th>
              <th className="p-2 border border-slate-300 text-right">Margem</th>
            </tr>
          </thead>
          <tbody className="font-mono-tabular">
            {data.rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-slate-400 font-sans">
                  Sem vendas registadas nesta data.
                </td>
              </tr>
            ) : (
              data.rows.map((r, i) => (
                <tr key={`${r.pid}-${i}`}>
                  <td className="p-1.5 border border-slate-200 font-sans font-medium">
                    {r.pname.toUpperCase()}
                  </td>
                  <td className="p-1.5 border border-slate-200 text-right">{fmt(r.purchaseprice)}</td>
                  <td className="p-1.5 border border-slate-200 text-right">{fmt(r.saleprice)}</td>
                  <td className="p-1.5 border border-slate-200 text-center">{r.qty}</td>
                  <td className="p-1.5 border border-slate-200 text-right">{fmt(r.venda)}</td>
                  <td className="p-1.5 border border-slate-200 text-right font-bold">{fmt(r.margem)}</td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 font-bold font-mono-tabular">
              <td className="p-2 border border-slate-300 font-sans">TOTAL</td>
              <td className="p-2 border border-slate-300 text-right">
                {fmt(data.totals.sum_purchaseprice)}
              </td>
              <td className="p-2 border border-slate-300 text-right">
                {fmt(data.totals.sum_saleprice)}
              </td>
              <td className="p-2 border border-slate-300 text-center">{data.totals.sum_qty}</td>
              <td className="p-2 border border-slate-300 text-right">{fmt(data.totals.net_total)}</td>
              <td className="p-2 border border-slate-300 text-right">{fmt(data.totals.net_lucros)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <SheetSignatureFooter empresaNome={data.empresa.nome} />
    </div>
  );
}

function PeriodicoStockPreview({ data }: { data: PeriodicoStockReportData }) {
  return (
    <div className="space-y-4">
      <SheetHeader
        empresa={data.empresa}
        title="MAPA DE CONTROLE DE STOCK"
        metaRight={
          <>
            Período: <strong className="font-mono-tabular">{data.data1} até {data.data2}</strong>
            <br />
            Emitido em: <span className="font-mono-tabular">{data.emitido_em}</span>
          </>
        }
      />
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[11px] border border-slate-300">
          <thead>
            <tr className="bg-[#cbd1fc] text-slate-900 font-bold">
              <th className="p-2 border border-slate-300 text-left">Produto</th>
              <th className="p-2 border border-slate-300 text-center">Stock Inicial</th>
              <th className="p-2 border border-slate-300 text-center">Entrada</th>
              <th className="p-2 border border-slate-300 text-center">Saída</th>
              <th className="p-2 border border-slate-300 text-center">Ajuste</th>
              <th className="p-2 border border-slate-300 text-center">Stock Final</th>
              <th className="p-2 border border-slate-300 text-right">P. Compra</th>
              <th className="p-2 border border-slate-300 text-right">P. Venda</th>
              <th className="p-2 border border-slate-300 text-right">Valor Total Saída</th>
              <th className="p-2 border border-slate-300 text-right">IVA</th>
            </tr>
          </thead>
          <tbody className="font-mono-tabular">
            {data.rows.map((r) => (
              <tr key={r.pid}>
                <td className="p-1.5 border border-slate-200 font-sans font-medium">
                  {r.pname.toUpperCase()}
                </td>
                <td className="p-1.5 border border-slate-200 text-center">{r.stock_inicial}</td>
                <td className="p-1.5 border border-slate-200 text-center">
                  {r.entrada > 0 ? r.entrada : '-'}
                </td>
                <td className="p-1.5 border border-slate-200 text-center">
                  {r.saida > 0 ? r.saida : '-'}
                </td>
                <td className="p-1.5 border border-slate-200 text-center">
                  {r.ajuste !== 0 ? r.ajuste : '-'}
                </td>
                <td className="p-1.5 border border-slate-200 text-center">{r.stock_final}</td>
                <td className="p-1.5 border border-slate-200 text-right">{fmt(r.purchaseprice)}</td>
                <td className="p-1.5 border border-slate-200 text-right">{fmt(r.saleprice)}</td>
                <td className="p-1.5 border border-slate-200 text-right">
                  {r.valor_total_saida > 0 ? fmt(r.valor_total_saida) : '-'}
                </td>
                <td className="p-1.5 border border-slate-200 text-right">
                  {r.iva_prod > 0 ? fmt(r.iva_prod) : '-'}
                </td>
              </tr>
            ))}
            <tr className="bg-slate-50 font-bold">
              <td colSpan={8} className="p-1.5 border border-slate-300 font-sans">
                TOTAL VENDAS NO PERÍODO
              </td>
              <td className="p-1.5 border border-slate-300 text-right">
                {fmt(data.totals.total_saida_valor)}
              </td>
              <td className="p-1.5 border border-slate-300 text-right">{fmt(data.totals.total_iva)}</td>
            </tr>
            <tr className="bg-slate-50 font-bold">
              <td colSpan={8} className="p-1.5 border border-slate-300 font-sans">
                TOTAL DÍVIDA
              </td>
              <td className="p-1.5 border border-slate-300 text-right">
                {fmt(data.totals.total_divida)} MT
              </td>
              <td className="p-1.5 border border-slate-300 text-center">-----</td>
            </tr>
            <tr className="bg-slate-50 font-bold">
              <td colSpan={8} className="p-1.5 border border-slate-300 font-sans">
                VALOR TOTAL EM STOCK
              </td>
              <td className="p-1.5 border border-slate-300 text-right">
                {fmt(data.totals.valor_total_em_stock)} MT
              </td>
              <td className="p-1.5 border border-slate-300 text-center">-----</td>
            </tr>
          </tbody>
        </table>
      </div>
      <SheetSignatureFooter empresaNome={data.empresa.nome} />
    </div>
  );
}

function PeriodicoVendasPreview({ data }: { data: PeriodicoVendasDetalhadoData }) {
  return (
    <div className="space-y-4">
      <SheetHeader
        empresa={data.empresa}
        title="MAPA DE CONTROLE DE VENDAS"
        metaRight={
          <>
            Período: <strong className="font-mono-tabular">{data.data1} até {data.data2}</strong>
            <br />
            Emitido em: <span className="font-mono-tabular">{data.emitido_em}</span>
          </>
        }
      />
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[11px] border border-slate-300">
          <thead>
            <tr className="bg-[#cbd1fc] text-slate-900 font-bold">
              <th className="p-2 border border-slate-300 text-left">Produto</th>
              <th className="p-2 border border-slate-300 text-right">P. Compra</th>
              <th className="p-2 border border-slate-300 text-right">Total Compra</th>
              <th className="p-2 border border-slate-300 text-right">P. Venda</th>
              <th className="p-2 border border-slate-300 text-right">Qtd</th>
              <th className="p-2 border border-slate-300 text-right">Total Venda</th>
              <th className="p-2 border border-slate-300 text-right">Margem</th>
            </tr>
          </thead>
          <tbody className="font-mono-tabular">
            {data.rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-6 text-center text-slate-400 font-sans">
                  Sem vendas registadas neste período.
                </td>
              </tr>
            ) : (
              data.rows.map((r) => (
                <tr key={r.pname}>
                  <td className="p-1.5 border border-slate-200 font-sans font-medium">
                    {r.pname.toUpperCase()}
                  </td>
                  <td className="p-1.5 border border-slate-200 text-right">
                    {fmt(r.preco_compra_unitario)}
                  </td>
                  <td className="p-1.5 border border-slate-200 text-right">{fmt(r.total_compra)}</td>
                  <td className="p-1.5 border border-slate-200 text-right">
                    {fmt(r.preco_venda_unitario)}
                  </td>
                  <td className="p-1.5 border border-slate-200 text-right">{r.qty}</td>
                  <td className="p-1.5 border border-slate-200 text-right">{fmt(r.total_venda)}</td>
                  <td className="p-1.5 border border-slate-200 text-right font-bold">{fmt(r.margem)}</td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 font-bold font-mono-tabular">
              <td className="p-2 border border-slate-300 font-sans">TOTAL</td>
              <td className="p-2 border border-slate-300 text-right">
                {fmt(data.totals.net_total_compras)}
              </td>
              <td className="p-2 border border-slate-300 text-right">
                {fmt(data.totals.total_compra_sum)}
              </td>
              <td className="p-2 border border-slate-300 text-right">
                {fmt(data.totals.net_total_vendas)}
              </td>
              <td className="p-2 border border-slate-300 text-right">
                {data.totals.net_qtd_vendidas}
              </td>
              <td className="p-2 border border-slate-300 text-right">{fmt(data.totals.net_total)}</td>
              <td className="p-2 border border-slate-300 text-right">
                {fmt(data.totals.net_total_lucros)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <SheetSignatureFooter empresaNome={data.empresa.nome} />
    </div>
  );
}

function FechoUsuarioPreview({ data }: { data: FechoUsuarioReportData }) {
  return (
    <div className="space-y-4">
      <SheetHeader
        empresa={data.empresa}
        title={`RELATÓRIO POR OPERADOR · ${data.operador_nome.toUpperCase()}`}
        metaRight={
          <>
            Período: <strong className="font-mono-tabular">{data.data1} até {data.data2}</strong>
            <br />
            {data.caixa
              ? `Turno #${data.caixa.id} · Inicial: ${fmt(data.caixa.valor_inicial)} MT · Final: ${fmt(
                  data.caixa.valor_final
                )} MT`
              : 'Sem turno fechado neste período'}
          </>
        }
      />
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[11px] border border-slate-300">
          <thead>
            <tr className="bg-slate-100 text-slate-900 font-bold">
              <th className="p-2 border border-slate-300 text-left">Produto</th>
              <th className="p-2 border border-slate-300 text-right">Preço</th>
              <th className="p-2 border border-slate-300 text-center">Quantidade</th>
              <th className="p-2 border border-slate-300 text-right">TOTAL</th>
            </tr>
          </thead>
          <tbody className="font-mono-tabular">
            {data.rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="p-6 text-center text-slate-400 font-sans">
                  Sem itens vendidos por este operador no período.
                </td>
              </tr>
            ) : (
              data.rows.map((r, idx) => (
                <tr key={`${r.product_name}-${idx}`}>
                  <td className="p-1.5 border border-slate-200 font-sans">{r.product_name}</td>
                  <td className="p-1.5 border border-slate-200 text-right">{fmt(r.price)}</td>
                  <td className="p-1.5 border border-slate-200 text-center">{r.qty}</td>
                  <td className="p-1.5 border border-slate-200 text-right font-semibold">
                    {fmt(r.total)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 font-bold font-mono-tabular">
              <td colSpan={3} className="p-2 border border-slate-300 font-sans">
                TOTAL GERAL (MT)
              </td>
              <td className="p-2 border border-slate-300 text-right">{fmt(data.total_geral)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <SheetSignatureFooter empresaNome={data.empresa.nome} />
    </div>
  );
}

function ListaCodigosPreview({
  empresa,
  products,
}: {
  empresa: EmpresaInfo;
  products: ProductRecord[];
}) {
  return (
    <div className="space-y-4">
      <div className="text-center space-y-1">
        <div className="font-display text-base font-extrabold text-slate-900">
          Lista de Códigos dos Produtos
        </div>
        <div className="text-[11px] text-slate-500">{empresa.nome}</div>
      </div>
      <table className="w-full border-collapse text-[11px] border border-slate-300">
        <thead>
          <tr className="bg-slate-100 font-bold">
            <th className="p-2 border border-slate-300 text-left">Código</th>
            <th className="p-2 border border-slate-300 text-left">Produto</th>
            <th className="p-2 border border-slate-300 text-center">Categoria</th>
            <th className="p-2 border border-slate-300 text-right">Preço de Venda</th>
          </tr>
        </thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.pid}>
              <td className="p-1.5 border border-slate-200 font-mono-tabular">{p.pid}</td>
              <td className="p-1.5 border border-slate-200 font-medium">{p.pname}</td>
              <td className="p-1.5 border border-slate-200 text-center">{p.pcategory}</td>
              <td className="p-1.5 border border-slate-200 text-right font-mono-tabular">
                {fmt(p.saleprice)} MT
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <SheetSignatureFooter empresaNome={empresa.nome} />
    </div>
  );
}

function ListaProdutosPreview({
  empresa,
  products,
}: {
  empresa: EmpresaInfo;
  products: ProductRecord[];
}) {
  return (
    <div className="space-y-4">
      <div className="text-center space-y-1">
        <div className="font-display text-base font-extrabold text-slate-900">
          Lista de Produtos
        </div>
        <div className="text-[11px] text-slate-500">{empresa.nome}</div>
      </div>
      <table className="w-full border-collapse text-[11px] border border-slate-300">
        <thead>
          <tr className="bg-slate-100 font-bold">
            <th className="p-2 border border-slate-300 text-left">Produto</th>
            <th className="p-2 border border-slate-300 text-center">Categoria</th>
            <th className="p-2 border border-slate-300 text-right">Preço de Venda</th>
          </tr>
        </thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.pid}>
              <td className="p-1.5 border border-slate-200 font-medium">{p.pname}</td>
              <td className="p-1.5 border border-slate-200 text-center">{p.pcategory}</td>
              <td className="p-1.5 border border-slate-200 text-right font-mono-tabular">
                {fmt(p.saleprice)} MT
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <SheetSignatureFooter empresaNome={empresa.nome} />
    </div>
  );
}

function ListaDevedoresPreview({
  empresa,
  dia1,
  dia2,
  rows,
  total,
}: {
  empresa: EmpresaInfo;
  dia1: string;
  dia2: string;
  rows: DevedorRow[];
  total: number;
}) {
  return (
    <div className="space-y-4">
      <div className="text-center font-display text-sm font-extrabold uppercase text-slate-900">
        MAPA DE CONTROLE DE {empresa.nome} DE DEVEDORES
        {dia1 || dia2 ? ` · REFERENTE AO DIA ${dia1 || 'INÍCIO'} ATÉ ${dia2 || 'HOJE'}` : ''}
      </div>
      <table className="w-full border-collapse text-[11px] border border-slate-300">
        <thead>
          <tr className="bg-slate-100 font-bold">
            <th className="p-2 border border-slate-300 text-center">Ord</th>
            <th className="p-2 border border-slate-300 text-left">Nome</th>
            <th className="p-2 border border-slate-300 text-center">Número</th>
            <th className="p-2 border border-slate-300 text-right">Dívida</th>
            <th className="p-2 border border-slate-300 text-center">Data</th>
            <th className="p-2 border border-slate-300 text-center">Estado</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, idx) => (
            <tr key={r.id}>
              <td className="p-1.5 border border-slate-200 text-center font-mono-tabular">
                {idx + 1}
              </td>
              <td className="p-1.5 border border-slate-200 font-medium">{r.clientName}</td>
              <td className="p-1.5 border border-slate-200 text-center font-mono-tabular">
                {r.celular || '—'}
              </td>
              <td className="p-1.5 border border-slate-200 text-right font-mono-tabular font-bold">
                {fmt(r.valor)}
              </td>
              <td className="p-1.5 border border-slate-200 text-center font-mono-tabular">
                {r.data}
              </td>
              <td className="p-1.5 border border-slate-200 text-center">
                {r.estado === 0 ? 'Não paga' : 'Pago'}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="bg-slate-100 font-bold font-mono-tabular">
            <td colSpan={3} className="p-2 border border-slate-300 font-sans">
              Total
            </td>
            <td className="p-2 border border-slate-300 text-right">{fmt(total)} MT</td>
            <td colSpan={2} className="p-2 border border-slate-300" />
          </tr>
        </tfoot>
      </table>
      <SheetSignatureFooter empresaNome={empresa.nome} />
    </div>
  );
}

function TransferHistoryPreview({
  empresa,
  dia1,
  dia2,
  rows,
}: {
  empresa: EmpresaInfo;
  dia1: string;
  dia2: string;
  rows: TransferHistoryRow[];
}) {
  return (
    <div className="space-y-4">
      <SheetHeader
        empresa={empresa}
        title="TRANSFERÊNCIA DE ARMAZÉM PARA LOJA / BAR / COZINHA"
        metaRight={
          <>
            Período: <strong className="font-mono-tabular">{dia1} até {dia2}</strong>
          </>
        }
      />
      <table className="w-full border-collapse text-[11px] border border-slate-300">
        <thead>
          <tr className="bg-[#308bf3] text-white font-bold">
            <th className="p-2 border border-slate-300 text-center">Ordem</th>
            <th className="p-2 border border-slate-300 text-left">Produto</th>
            <th className="p-2 border border-slate-300 text-right">Inicial</th>
            <th className="p-2 border border-slate-300 text-right">Transferido</th>
            <th className="p-2 border border-slate-300 text-right">Final</th>
            <th className="p-2 border border-slate-300 text-center">Data de Transferência</th>
          </tr>
        </thead>
        <tbody className="font-mono-tabular">
          {rows.length === 0 ? (
            <tr>
              <td colSpan={6} className="p-6 text-center text-slate-400 font-sans">
                Nenhuma transferência registada no período.
              </td>
            </tr>
          ) : (
            rows.map((r, idx) => (
              <tr key={`${r.product_id}-${r.date_transfer}`}>
                <td className="p-1.5 border border-slate-200 text-center">{idx + 1}</td>
                <td className="p-1.5 border border-slate-200 font-sans font-medium">{r.pname}</td>
                <td className="p-1.5 border border-slate-200 text-right">{r.stock_inicial}</td>
                <td className="p-1.5 border border-slate-200 text-right font-bold">
                  {r.total_quantity}
                </td>
                <td className="p-1.5 border border-slate-200 text-right">{r.stock_final}</td>
                <td className="p-1.5 border border-slate-200 text-center">{r.date_transfer}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <SheetSignatureFooter empresaNome={empresa.nome} />
    </div>
  );
}

function UsuariosPreview({ empresa, users }: { empresa: EmpresaInfo; users: SafeUser[] }) {
  return (
    <div className="space-y-4">
      <div className="text-center space-y-1">
        <div className="font-display text-base font-extrabold text-slate-900">
          Lista de Usuários de Sistema
        </div>
        <div className="text-[11px] text-slate-500">{empresa.nome}</div>
      </div>
      <table className="w-full border-collapse text-[11px] border border-slate-300">
        <thead>
          <tr className="bg-slate-100 font-bold">
            <th className="p-2 border border-slate-300 text-left">Nome Completo</th>
            <th className="p-2 border border-slate-300 text-center">Usuário</th>
            <th className="p-2 border border-slate-300 text-center">Senha</th>
            <th className="p-2 border border-slate-300 text-center">Nível de Acesso</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.userid}>
              <td className="p-1.5 border border-slate-200 font-medium">{u.username}</td>
              <td className="p-1.5 border border-slate-200 text-center font-mono-tabular">
                {u.useremail}
              </td>
              <td className="p-1.5 border border-slate-200 text-center font-mono-tabular">
                ********************
              </td>
              <td className="p-1.5 border border-slate-200 text-center">{u.role}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <SheetSignatureFooter empresaNome={empresa.nome} />
    </div>
  );
}
