<?php
include_once '../dbconnect.php';
include_once '../session.php';
include_once '../conexao.php';
include_once 'funcoes_caixa.php';
error_reporting(0);

include_once 'cabecalho_user.php';

$data = getDataCaixaAberto($idUser, $mysqli);
$selected_date = (isset($_POST['date_1']) && trim((string)$_POST['date_1']) !== '')
  ? trim((string)$_POST['date_1'])
  : $data;

// Subtotal, Total com IVA e contagem das faturas do dia/usuário
$select = $pdo->prepare("SELECT COALESCE(SUM(subtotal), 0) AS total, COALESCE(SUM(total), 0) AS total_com_iva, COUNT(invoice_id) AS invoice FROM tbl_invoice WHERE order_date = :fromdate AND customer_name = :nome AND user = :iduser");
$select->execute([
  ':fromdate' => $selected_date,
  ':nome' => $Nome,
  ':iduser' => $idUser,
]);
$row = $select->fetch(PDO::FETCH_OBJ);
$net_total = $row ? (float)$row->total : 0.0;
$net_total1 = $row ? (float)$row->total_com_iva : 0.0;
$invoice = $row ? (int)$row->invoice : 0;

// Dívida em aberto das faturas do dia/usuário
$dividatotal = 0.0;
$open_debt_by_invoice = [];
$stmt_div = $pdo->prepare("
  SELECT d.id_invoice, COALESCE(SUM(CAST(d.valor AS DECIMAL(11,2))), 0) AS divida_valor
  FROM tbl_devida d
  INNER JOIN tbl_invoice i ON i.invoice_id = d.id_invoice
  WHERE i.order_date = :fromdate
    AND i.customer_name = :nome
    AND i.user = :iduser
    AND d.estado = '0'
  GROUP BY d.id_invoice
");
$stmt_div->execute([
  ':fromdate' => $selected_date,
  ':nome' => $Nome,
  ':iduser' => $idUser,
]);
while ($drow = $stmt_div->fetch(PDO::FETCH_ASSOC)) {
  $inv_id_d = (int)$drow['id_invoice'];
  $val_d = max(0.0, (float)$drow['divida_valor']);
  $open_debt_by_invoice[$inv_id_d] = $val_d;
  $dividatotal += $val_d;
}

// Cálculo exato dos meios de pagamento (CASH, M-PESA, E-MOLA, POS)
// - Vinculado estritamente às faturas da busca (evita valores de outros dias/dívidas antigas)
// - Não soma cash + (valor_recebido - troco) em duplicado
// - Deduplica múltiplos registos na mesma fatura e limita ao valor real pago da fatura
$cash_real = 0.0;
$mpesa_total = 0.0;
$emola_total = 0.0;
$pos_total = 0.0;

$stmt_invs = $pdo->prepare("
  SELECT invoice_id, total
  FROM tbl_invoice
  WHERE order_date = :fromdate
    AND customer_name = :nome
    AND user = :iduser
");
$stmt_invs->execute([
  ':fromdate' => $selected_date,
  ':nome' => $Nome,
  ':iduser' => $idUser,
]);
$day_invoices = $stmt_invs->fetchAll(PDO::FETCH_ASSOC);

if (!empty($day_invoices)) {
  $stmt_cp = $pdo->prepare("
    SELECT cp.id, cp.id_invoice, cp.mpesa, cp.emola, cp.cash, cp.pos, cp.valor_recebido, cp.troco
    FROM tbl_control_payment cp
    INNER JOIN tbl_invoice i ON i.invoice_id = cp.id_invoice
    WHERE i.order_date = :fromdate
      AND i.customer_name = :nome
      AND i.user = :iduser
    ORDER BY cp.id DESC
  ");
  $stmt_cp->execute([
    ':fromdate' => $selected_date,
    ':nome' => $Nome,
    ':iduser' => $idUser,
  ]);

  $payments_by_invoice = [];
  while ($cp = $stmt_cp->fetch(PDO::FETCH_ASSOC)) {
    $inv_k = (int)$cp['id_invoice'];
    if (!isset($payments_by_invoice[$inv_k])) {
      $payments_by_invoice[$inv_k] = [];
    }
    $payments_by_invoice[$inv_k][] = $cp;
  }

  foreach ($day_invoices as $inv_item) {
    $inv_id_k = (int)$inv_item['invoice_id'];
    $inv_total_k = max(0.0, (float)$inv_item['total']);
    $unpaid_k = isset($open_debt_by_invoice[$inv_id_k]) ? $open_debt_by_invoice[$inv_id_k] : 0.0;
    $remaining = max(0.0, $inv_total_k - $unpaid_k);

    if ($remaining <= 0.0001 || empty($payments_by_invoice[$inv_id_k])) {
      continue;
    }

    foreach ($payments_by_invoice[$inv_id_k] as $cp_row) {
      if ($remaining <= 0.0001) {
        break;
      }

      $m = max(0.0, (float)$cp_row['mpesa']);
      $e = max(0.0, (float)$cp_row['emola']);
      $p = max(0.0, (float)$cp_row['pos']);
      $digital = $m + $e + $p;

      $raw_cash = max(0.0, (float)$cp_row['cash']);
      $vr_net = max(0.0, (float)$cp_row['valor_recebido'] - (float)$cp_row['troco']);

      if ($raw_cash > 0.0) {
        $c = $raw_cash;
      } elseif ($vr_net > 0.0) {
        $c = ($digital <= 0.0001) ? $vr_net : max(0.0, min($vr_net, $remaining - $digital));
      } else {
        $c = 0.0;
      }

      $line_sum = $c + $m + $e + $p;
      if ($line_sum <= 0.0001) {
        continue;
      }

      if ($line_sum > $remaining) {
        $factor = $remaining / $line_sum;
        $c *= $factor;
        $m *= $factor;
        $e *= $factor;
        $p *= $factor;
      }

      $cash_real += $c;
      $mpesa_total += $m;
      $emola_total += $e;
      $pos_total += $p;
      $remaining -= ($c + $m + $e + $p);
    }
  }
}

$total_meios = $cash_real + $mpesa_total + $emola_total + $pos_total;

if (isset($_POST['btndatefilter'])) {
  if ($invoice > 0) {
    echo sivaEmitAlertScript('success', 'Relatório Carregado', $invoice . ' venda(s) encontrada(s) para ' . date('d/m/Y', strtotime($selected_date)) . '.');
  } else {
    echo sivaEmitAlertScript('info', 'Sem Movimentos', 'Não existem vendas registadas para a data ' . date('d/m/Y', strtotime($selected_date)) . '.');
  }
}
?>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@600;700&family=Public+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">

<style>
  .siva-diario-wrap {
    --bg-page: #eef2f7;
    --bg-surface: #ffffff;
    --bg-subtle: #f8fafc;
    --text-main: #0f172a;
    --text-muted: #475569;
    --border-line: #e2e8f0;
    --navy: #12427a;
    font-family: 'Public Sans', -apple-system, BlinkMacSystemFont, sans-serif;
    background-color: var(--bg-page);
    color: var(--text-main);
    min-height: calc(100vh - 102px);
    padding: 1.5rem 1.25rem 3rem;
  }

  body.siva-dark .siva-diario-wrap {
    --bg-page: #020617;
    --bg-surface: #0f172a;
    --bg-subtle: #1e293b;
    --text-main: #f8fafc;
    --text-muted: #94a3b8;
    --border-line: #1e293b;
  }

  body.siva-dark .siva-diario-input { background: #020617; color: #f8fafc; border-color: #334155; }
  body.siva-dark .siva-diario-table th { background: #1e293b; color: #e2e8f0; }
  body.siva-dark .siva-diario-table td { border-bottom-color: #1e293b; color: #f1f5f9; }
  body.siva-dark .dataTables_wrapper .dataTables_length select,
  body.siva-dark .dataTables_wrapper .dataTables_filter input {
    background: #020617; color: #f8fafc; border: 1px solid #334155; border-radius: 6px; padding: 4px 8px;
  }

  .siva-diario-container { max-width: 1340px; margin: 0 auto; }

  .siva-diario-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1.25rem;
  }

  .siva-diario-title {
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 1.65rem;
    font-weight: 700;
    margin: 0;
  }

  .siva-diario-sub {
    font-size: 0.95rem;
    color: var(--text-muted);
    margin-top: 0.25rem;
  }

  .siva-diario-filter-card {
    background: var(--bg-surface);
    border: 1px solid var(--border-line);
    border-top: 3px solid #f39c12;
    border-radius: 12px;
    padding: 1.25rem;
    margin-bottom: 1.25rem;
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05);
  }

  .siva-diario-filter-row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 0.85rem;
  }

  .siva-diario-input {
    height: 44px;
    padding: 0 0.95rem;
    border: 1px solid var(--border-line);
    border-radius: 8px;
    background: var(--bg-subtle);
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.95rem;
    font-weight: 600;
    min-width: 220px;
  }

  .siva-btn-buscar {
    height: 44px;
    padding: 0 1.4rem;
    border: none;
    border-radius: 8px;
    background: #16a34a;
    color: #ffffff;
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 0.92rem;
    font-weight: 700;
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
  }

  .siva-btn-buscar:hover { background: #15803d; }

  .siva-diario-kpis {
    display: grid;
    grid-template-columns: repeat(1, 1fr);
    gap: 1rem;
    margin-bottom: 1.35rem;
  }

  @media (min-width: 640px) {
    .siva-diario-kpis { grid-template-columns: repeat(2, 1fr); }
  }

  @media (min-width: 1024px) {
    .siva-diario-kpis { grid-template-columns: repeat(3, 1fr); }
  }

  .siva-d-card {
    display: flex;
    align-items: stretch;
    border-radius: 12px;
    overflow: hidden;
    color: #ffffff;
    box-shadow: 0 2px 8px rgba(15, 23, 42, 0.1);
  }

  .siva-d-card.is-blue   { background: #0284c7; }
  .siva-d-card.is-amber  { background: #d97706; }
  .siva-d-card.is-navy   { background: #12427a; }
  .siva-d-card.is-indigo { background: #1d4ed8; }
  .siva-d-card.is-green  { background: #16a34a; }
  .siva-d-card.is-red    { background: #dc2626; }

  .siva-d-icon {
    width: 72px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(0, 0, 0, 0.18);
    font-size: 1.5rem;
    font-weight: 700;
    flex-shrink: 0;
  }

  .siva-d-body {
    padding: 0.95rem 1.15rem;
    flex: 1;
    min-width: 0;
  }

  .siva-d-label {
    font-size: 0.78rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    opacity: 0.92;
  }

  .siva-d-val {
    font-family: 'JetBrains Mono', monospace;
    font-size: 1.4rem;
    font-weight: 700;
    margin-top: 0.2rem;
    font-variant-numeric: tabular-nums;
  }

  .siva-d-link {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    margin-top: 0.45rem;
    padding: 0.35rem 0.75rem;
    border-radius: 6px;
    background: rgba(255, 255, 255, 0.18);
    color: #ffffff;
    font-size: 0.82rem;
    font-weight: 700;
    text-decoration: none;
  }

  .siva-d-link:hover { background: rgba(255, 255, 255, 0.28); color: #ffffff; text-decoration: none; }

  .siva-methods-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0.35rem 0.75rem;
    margin-top: 0.35rem;
    font-size: 0.84rem;
    font-family: 'JetBrains Mono', monospace;
  }

  .siva-table-card {
    background: var(--bg-surface);
    border: 1px solid var(--border-line);
    border-radius: 12px;
    overflow: hidden;
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05);
  }

  .siva-table-head {
    background: var(--navy);
    color: #ffffff;
    padding: 0.9rem 1.25rem;
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 1rem;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .siva-table-body {
    padding: 1.15rem;
    overflow-x: auto;
  }

  .siva-diario-table {
    width: 100% !important;
    border-collapse: collapse;
    font-size: 0.92rem;
  }

  .siva-diario-table th {
    background: #f8fafc;
    color: #334155;
    font-weight: 700;
    padding: 0.75rem 0.7rem;
    border-bottom: 1px solid var(--border-line);
    white-space: nowrap;
  }

  .siva-diario-table td {
    padding: 0.72rem 0.7rem;
    border-bottom: 1px solid #f1f5f9;
    vertical-align: middle;
  }

  .siva-badge {
    display: inline-flex;
    align-items: center;
    padding: 0.28rem 0.65rem;
    border-radius: 6px;
    font-size: 0.8rem;
    font-weight: 700;
    font-family: 'JetBrains Mono', monospace;
    white-space: nowrap;
  }

  .siva-badge.is-ok   { background: #16a34a; color: #ffffff; }
  .siva-badge.is-debt { background: #dc2626; color: #ffffff; }

  .siva-action-pill {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.38rem 0.72rem;
    border-radius: 6px;
    font-size: 0.8rem;
    font-weight: 700;
    color: #ffffff;
    text-decoration: none;
    white-space: nowrap;
  }

  .siva-action-pill.is-print   { background: #12427a; }
  .siva-action-pill.is-detail  { background: #0284c7; }
  .siva-action-pill.is-restore { background: #d97706; }
  .siva-action-pill:hover { opacity: 0.92; color: #ffffff; text-decoration: none; }
</style>

<div class="content-wrapper siva-diario-wrap">
  <div class="siva-diario-container">
    <header class="siva-diario-header">
      <div>
        <h1 class="siva-diario-title">Relatório Diário</h1>
        <div class="siva-diario-sub">
          Movimento do dia: <strong><?php echo htmlspecialchars(date('d/m/Y', strtotime($selected_date)), ENT_QUOTES, 'UTF-8'); ?></strong>
        </div>
      </div>
      <a href="mesa.php" class="btn btn-default" style="font-weight:600;">Voltar às Mesas</a>
    </header>

    <section class="siva-diario-filter-card">
      <form action="" method="post" name="frmDiario">
        <div class="siva-diario-filter-row">
          <div>
            <label for="datepicker1" style="display:block;font-size:0.82rem;font-weight:700;text-transform:uppercase;color:var(--text-muted);margin-bottom:0.35rem;">Data da Consulta</label>
            <input
              type="date"
              class="siva-diario-input"
              id="datepicker1"
              name="date_1"
              data-date-format="AAAA-MM-DD"
              value="<?php echo htmlspecialchars($selected_date, ENT_QUOTES, 'UTF-8'); ?>"
            >
          </div>
          <button type="submit" name="btndatefilter" value="Buscar" class="siva-btn-buscar">
            <i class="fa fa-search" aria-hidden="true"></i>
            <span>Buscar</span>
          </button>
        </div>
      </form>
    </section>

    <section class="siva-diario-kpis" aria-label="Resumo financeiro do dia">
      <div class="siva-d-card is-blue">
        <div class="siva-d-icon"><i class="fa fa-shopping-cart" aria-hidden="true"></i></div>
        <div class="siva-d-body">
          <div class="siva-d-label">Total de Vendas</div>
          <div class="siva-d-val"><?php echo number_format($invoice); ?></div>
        </div>
      </div>

      <div class="siva-d-card is-amber">
        <div class="siva-d-icon">MT</div>
        <div class="siva-d-body">
          <div class="siva-d-label">Total</div>
          <div class="siva-d-val"><?php echo number_format($net_total, 2); ?> MT</div>
        </div>
      </div>

      <div class="siva-d-card is-navy">
        <div class="siva-d-icon">MT</div>
        <div class="siva-d-body">
          <div class="siva-d-label">Total com Imposto</div>
          <div class="siva-d-val"><?php echo number_format($net_total1, 2); ?> MT</div>
        </div>
      </div>

      <div class="siva-d-card is-indigo">
        <div class="siva-d-icon"><i class="fa fa-pie-chart" aria-hidden="true"></i></div>
        <div class="siva-d-body">
          <div class="siva-d-label">Relatório Resumido</div>
          <div style="margin-top:0.3rem;">
            <a class="siva-d-link" href="../recibos/diario_bar.php?dia=<?php echo urlencode($selected_date); ?>" target="_blank">
              <i class="fa fa-file-pdf-o" aria-hidden="true"></i>
              <span>Abrir Relatório Diário</span>
            </a>
          </div>
        </div>
      </div>

      <div class="siva-d-card is-green">
        <div class="siva-d-icon">
          <a href="../recibos/fecho_dia.php?dia=<?php echo urlencode($selected_date); ?>" target="_blank" style="color:#fff;" title="Fecho do Dia: <?php echo number_format($total_meios, 2); ?>">
            <i class="fa fa-print" aria-hidden="true"></i>
          </a>
        </div>
        <div class="siva-d-body">
          <div class="siva-d-label" style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
            <span>Meios de Pagamento</span>
            <span style="font-family:'JetBrains Mono',monospace;font-size:0.78rem;opacity:0.95;"><?php echo number_format($total_meios, 2); ?> MT</span>
          </div>
          <div class="siva-methods-grid">
            <span>CASH: <strong><?php echo number_format($cash_real, 2); ?></strong></span>
            <span>M-PESA: <strong><?php echo number_format($mpesa_total, 2); ?></strong></span>
            <span>E-MOLA: <strong><?php echo number_format($emola_total, 2); ?></strong></span>
            <span>POS: <strong><?php echo number_format($pos_total, 2); ?></strong></span>
          </div>
        </div>
      </div>

      <div class="siva-d-card is-red">
        <div class="siva-d-icon"><i class="fa fa-exclamation-circle" aria-hidden="true"></i></div>
        <div class="siva-d-body">
          <div class="siva-d-label">Total de Dívida</div>
          <div class="siva-d-val"><?php echo number_format($dividatotal, 2); ?> MT</div>
        </div>
      </div>
    </section>

    <section class="siva-table-card">
      <div class="siva-table-head">
        <span>Vendas Registadas</span>
        <span style="font-family:'JetBrains Mono',monospace;font-size:0.88rem;"><?php echo $invoice; ?> faturas</span>
      </div>
      <div class="siva-table-body">
        <table id="salesreporttable" class="table siva-diario-table">
          <thead>
            <tr>
              <th>Data</th>
              <th>Usuário</th>
              <th>Cliente</th>
              <th>Subtotal</th>
              <th>Total</th>
              <th style="text-align:center;">Reimprimir</th>
              <th style="text-align:center;">Conteúdo</th>
              <th>Dívida</th>
              <th style="text-align:center;">Restaurar</th>
            </tr>
          </thead>
          <tbody>
            <?php
            $select = $pdo->prepare("SELECT * FROM tbl_invoice WHERE order_date=:fromdate and customer_name='$Nome' and user='$idUser'");
            $select->bindParam(':fromdate', $selected_date);
            $select->execute();

            while ($row = $select->fetch(PDO::FETCH_OBJ)) {
              $id_invoice = (int)$row->invoice_id;

              $seach = mysqli_query($mysqli, "SELECT * FROM tbl_devida WHERE id_invoice = $id_invoice and user='$idUser'");
              $ver = $seach ? mysqli_fetch_array($seach) : null;

              $seachCliente = mysqli_query($mysqli, "SELECT * FROM client_order_detalhes WHERE invoice_id = $id_invoice");
              $verCliente = $seachCliente ? mysqli_fetch_array($seachCliente) : null;

              $seachPayment = mysqli_query($mysqli, "SELECT * FROM tbl_control_payment WHERE id_invoice = $id_invoice");
              $verPayment = $seachPayment ? mysqli_fetch_array($seachPayment) : null;

              $cli_nome = ($verCliente && !empty($verCliente['nome']))
                ? htmlspecialchars($verCliente['nome'], ENT_QUOTES, 'UTF-8')
                : 'Consumidor Final';
            ?>
              <tr>
                <td style="font-family:'JetBrains Mono',monospace;"><?php echo htmlspecialchars($row->order_date, ENT_QUOTES, 'UTF-8'); ?></td>
                <td><strong><?php echo htmlspecialchars($row->customer_name, ENT_QUOTES, 'UTF-8'); ?></strong></td>
                <td><?php echo $cli_nome; ?></td>
                <td><span class="siva-badge is-ok"><?php echo number_format((float)$row->subtotal, 2); ?> MT</span></td>
                <td><span class="siva-badge is-ok"><?php echo number_format((float)$row->total, 2); ?> MT</span></td>
                <td style="text-align:center;">
                  <a href="../recibo1/pdf.php?id=<?php echo $id_invoice; ?>" target="_blank" class="siva-action-pill is-print" title="Imprimir recibo da venda">
                    <i class="fa fa-print" aria-hidden="true"></i>
                    <span>Recibo</span>
                  </a>
                </td>
                <td style="text-align:center;">
                  <a href="detalhe_bar.php?id=<?php echo $id_invoice; ?>" class="siva-action-pill is-detail" title="Ver conteúdo da venda">
                    <i class="fa fa-plus" aria-hidden="true"></i>
                    <span>Itens</span>
                  </a>
                </td>
                <td>
                  <?php if ($ver && (int)$ver['estado'] === 0) { ?>
                    <span class="siva-badge is-debt"><?php echo htmlspecialchars($ver['valor'], ENT_QUOTES, 'UTF-8'); ?> MT</span>
                    <a href="control_devida.php?id=<?php echo $id_invoice; ?>&id_divida=<?php echo urlencode((string)$ver[0]); ?>" class="siva-action-pill is-restore" style="margin-left:4px;" title="Processar pagamento">
                      <i class="fa fa-money" aria-hidden="true"></i> Liquidar
                    </a>
                  <?php } elseif ($ver && (int)$ver['estado'] === 1) { ?>
                    <span class="siva-badge is-ok">Paga</span>
                  <?php } else { ?>
                    <span>-</span>
                  <?php } ?>
                </td>
                <td style="text-align:center;">
                  <?php if (!$verPayment || ($verPayment['cash'] == 0 && $verPayment['mpesa'] == 0 && $verPayment['emola'] == 0 && $verPayment['pos'] == 0)) { ?>
                    <a href="editorder.php?id=<?php echo $id_invoice; ?>&restaurar=1" class="siva-action-pill is-restore" title="Restaurar venda - editar e reprocessar">
                      <i class="fa fa-refresh" aria-hidden="true"></i> Restaurar
                    </a>
                  <?php } else { ?>
                    <span class="siva-badge is-ok">OK</span>
                  <?php } ?>
                </td>
              </tr>
            <?php } ?>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</div>

<script type="text/javascript">
  $(document).ready(function () {
    $('#salesreporttable').DataTable({
      order: [[0, 'desc']]
    });
  });
</script>

<?php
if (file_exists(__DIR__ . '/footer.php')) {
  include_once 'footer.php';
} else {
  include_once '../venda/footer.php';
}
?>
