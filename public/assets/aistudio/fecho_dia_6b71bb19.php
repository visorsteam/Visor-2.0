<?php
include_once '../dbconnect.php';
include_once '../session.php';
include_once '../conexao.php';
error_reporting(0);
date_default_timezone_set('Africa/Maputo');

$dia = (isset($_GET['dia']) && trim((string)$_GET['dia']) !== '')
  ? trim((string)$_GET['dia'])
  : date('Y-m-d');
$dia2 = (isset($_GET['dia2']) && trim((string)$_GET['dia2']) !== '')
  ? trim((string)$_GET['dia2'])
  : $dia;

if ($dia > $dia2) {
  $tmp = $dia;
  $dia = $dia2;
  $dia2 = $tmp;
}

// Filtro de usuário: usa ?user=... quando informado, senão o utilizador da sessão (exceto admin sem filtro)
$user_filter = null;
if (isset($_GET['user']) && is_numeric($_GET['user']) && (int)$_GET['user'] > 0) {
  $user_filter = (int)$_GET['user'];
} elseif (isset($idUser) && (int)$idUser > 0) {
  $role_lower = isset($_SESSION['role']) ? strtolower((string)$_SESSION['role']) : '';
  if ($role_lower !== 'admin') {
    $user_filter = (int)$idUser;
  }
}

// Dados da empresa (maphezu.sql -> empresa)
$empresa = ['nome' => 'SiVA POS', 'nuit' => '-', 'contacto' => '-', 'address' => '-'];
$res_emp = mysqli_query($mysqli, "SELECT nome, nuit, contacto, address FROM empresa LIMIT 1");
if ($res_emp && ($row_emp = mysqli_fetch_assoc($res_emp))) {
  $empresa = $row_emp;
}

// Nome do operador quando filtrado por utilizador
$operador_nome = 'Todos os Operadores';
if ($user_filter !== null) {
  $stmt_u = $pdo->prepare("SELECT username FROM tbl_user WHERE userid = :uid LIMIT 1");
  $stmt_u->execute([':uid' => $user_filter]);
  if ($u_row = $stmt_u->fetch(PDO::FETCH_ASSOC)) {
    $operador_nome = (string)$u_row['username'];
  }
}

// 1) Faturas do período (tbl_invoice)
$sql_inv = "SELECT invoice_id, mesa, customer_name, order_date, subtotal, total, user FROM tbl_invoice WHERE order_date BETWEEN :d1 AND :d2";
$params = [':d1' => $dia, ':d2' => $dia2];
if ($user_filter !== null) {
  $sql_inv .= " AND user = :uid";
  $params[':uid'] = $user_filter;
}
$sql_inv .= " ORDER BY invoice_id ASC";

$stmt_invs = $pdo->prepare($sql_inv);
$stmt_invs->execute($params);
$invoices = $stmt_invs->fetchAll(PDO::FETCH_ASSOC);

$num_faturas = count($invoices);
$subtotal_faturas = 0.0;
$total_faturas = 0.0;

// 2) Dívidas em aberto (estado = 0) estritamente ligadas às faturas do período
$open_debt_by_invoice = [];
$divida_total = 0.0;
if ($num_faturas > 0) {
  $sql_div = "
    SELECT d.id_invoice, COALESCE(SUM(CAST(d.valor AS DECIMAL(11,2))), 0) AS divida_valor
    FROM tbl_devida d
    INNER JOIN tbl_invoice i ON i.invoice_id = d.id_invoice
    WHERE i.order_date BETWEEN :d1 AND :d2
      AND d.estado = '0'
  ";
  if ($user_filter !== null) {
    $sql_div .= " AND i.user = :uid";
  }
  $sql_div .= " GROUP BY d.id_invoice";

  $stmt_div = $pdo->prepare($sql_div);
  $stmt_div->execute($params);
  while ($drow = $stmt_div->fetch(PDO::FETCH_ASSOC)) {
    $iid = (int)$drow['id_invoice'];
    $dval = max(0.0, (float)$drow['divida_valor']);
    $open_debt_by_invoice[$iid] = $dval;
    $divida_total += $dval;
  }
}

// 3) Pagamentos (tbl_control_payment) ligados às faturas do período (sem duplicações)
$payments_by_invoice = [];
if ($num_faturas > 0) {
  $sql_cp = "
    SELECT cp.id, cp.id_invoice, cp.mpesa, cp.emola, cp.cash, cp.pos, cp.valor_recebido, cp.troco, cp.data
    FROM tbl_control_payment cp
    INNER JOIN tbl_invoice i ON i.invoice_id = cp.id_invoice
    WHERE i.order_date BETWEEN :d1 AND :d2
  ";
  if ($user_filter !== null) {
    $sql_cp .= " AND i.user = :uid";
  }
  $sql_cp .= " ORDER BY cp.id DESC";

  $stmt_cp = $pdo->prepare($sql_cp);
  $stmt_cp->execute($params);
  while ($cp = $stmt_cp->fetch(PDO::FETCH_ASSOC)) {
    $iid = (int)$cp['id_invoice'];
    if (!isset($payments_by_invoice[$iid])) {
      $payments_by_invoice[$iid] = [];
    }
    $payments_by_invoice[$iid][] = $cp;
  }
}

// 4) Reconciliação exata por fatura (evita cash + valor_recebido em dobro, excesso de troco e duplicados)
$cash_total = 0.0;
$mpesa_total = 0.0;
$emola_total = 0.0;
$pos_total = 0.0;
$detalhes_faturas = [];

foreach ($invoices as $inv) {
  $iid = (int)$inv['invoice_id'];
  $sub = max(0.0, (float)$inv['subtotal']);
  $tot = max(0.0, (float)$inv['total']);
  $subtotal_faturas += $sub;
  $total_faturas += $tot;

  $unpaid = isset($open_debt_by_invoice[$iid]) ? $open_debt_by_invoice[$iid] : 0.0;
  $remaining = max(0.0, $tot - $unpaid);

  $inv_cash = 0.0;
  $inv_mpesa = 0.0;
  $inv_emola = 0.0;
  $inv_pos = 0.0;

  if ($remaining > 0.0001 && !empty($payments_by_invoice[$iid])) {
    foreach ($payments_by_invoice[$iid] as $cp_row) {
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

      $inv_cash += $c;
      $inv_mpesa += $m;
      $inv_emola += $e;
      $inv_pos += $p;
      $remaining -= ($c + $m + $e + $p);
    }
  }

  $cash_total += $inv_cash;
  $mpesa_total += $inv_mpesa;
  $emola_total += $inv_emola;
  $pos_total += $inv_pos;

  $detalhes_faturas[] = [
    'invoice_id' => $iid,
    'order_date' => $inv['order_date'],
    'mesa' => $inv['mesa'],
    'customer_name' => $inv['customer_name'],
    'total' => $tot,
    'cash' => $inv_cash,
    'mpesa' => $inv_mpesa,
    'emola' => $inv_emola,
    'pos' => $inv_pos,
    'divida' => $unpaid,
  ];
}

$total_meios = $cash_total + $mpesa_total + $emola_total + $pos_total;
$periodo_label = ($dia === $dia2)
  ? date('d/m/Y', strtotime($dia))
  : date('d/m/Y', strtotime($dia)) . ' a ' . date('d/m/Y', strtotime($dia2));
?>
<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Fecho do Dia &middot; <?php echo htmlspecialchars($periodo_label, ENT_QUOTES, 'UTF-8'); ?></title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&family=Public+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px 16px 40px;
      background: #eef2f7;
      color: #0f172a;
      font-family: 'Public Sans', -apple-system, BlinkMacSystemFont, sans-serif;
    }
    .sheet {
      max-width: 820px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-top: 4px solid #12427a;
      border-radius: 12px;
      padding: 24px 28px;
      box-shadow: 0 4px 18px rgba(15, 23, 42, 0.08);
    }
    .topbar {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      padding-bottom: 16px;
      border-bottom: 2px solid #e2e8f0;
      margin-bottom: 18px;
    }
    .brand {
      font-family: 'Plus Jakarta Sans', sans-serif;
      font-size: 20px;
      font-weight: 800;
      color: #12427a;
      margin: 0 0 4px;
    }
    .meta {
      font-size: 12.5px;
      color: #475569;
      line-height: 1.5;
    }
    .doc-badge {
      text-align: right;
    }
    .doc-title {
      font-family: 'Plus Jakarta Sans', sans-serif;
      font-size: 17px;
      font-weight: 800;
      color: #0f172a;
      margin: 0;
    }
    .mono {
      font-family: 'JetBrains Mono', monospace;
      font-variant-numeric: tabular-nums;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      max-width: 820px;
      margin: 0 auto 14px;
    }
    .btn-print {
      border: none;
      border-radius: 8px;
      padding: 10px 18px;
      background: #12427a;
      color: #ffffff;
      font-family: 'Plus Jakarta Sans', sans-serif;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }
    .btn-print:hover { background: #0d325e; }
    .btn-close {
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 10px 16px;
      background: #ffffff;
      color: #334155;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      margin-bottom: 18px;
    }
    .kpi-box {
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 12px 14px;
      background: #f8fafc;
    }
    .kpi-box.is-navy { background: #12427a; color: #ffffff; border-color: #12427a; }
    .kpi-label {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      opacity: 0.85;
    }
    .kpi-val {
      font-size: 17px;
      font-weight: 700;
      margin-top: 4px;
    }
    .methods-box {
      border: 1px solid #bbf7d0;
      background: #f0fdf4;
      border-radius: 10px;
      padding: 14px 16px;
      margin-bottom: 20px;
    }
    .methods-title {
      font-family: 'Plus Jakarta Sans', sans-serif;
      font-size: 13px;
      font-weight: 800;
      color: #166534;
      text-transform: uppercase;
      margin: 0 0 10px;
    }
    .methods-row {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 10px;
    }
    .method-item {
      background: #ffffff;
      border: 1px solid #dcfce7;
      border-radius: 8px;
      padding: 9px 10px;
    }
    .method-item.is-total {
      background: #16a34a;
      border-color: #15803d;
      color: #ffffff;
    }
    .method-name {
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      opacity: 0.85;
    }
    .method-amount {
      font-size: 14px;
      font-weight: 700;
      margin-top: 3px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
    }
    th {
      background: #f1f5f9;
      color: #334155;
      text-align: left;
      padding: 8px 8px;
      border-bottom: 2px solid #cbd5e1;
      font-weight: 700;
    }
    td {
      padding: 7px 8px;
      border-bottom: 1px solid #e2e8f0;
    }
    .num { text-align: right; }
    tfoot td {
      font-weight: 700;
      background: #f8fafc;
      border-top: 2px solid #94a3b8;
    }
    @media (max-width: 640px) {
      .summary-grid, .methods-row { grid-template-columns: repeat(2, 1fr); }
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .actions { display: none !important; }
      .sheet { border: none; box-shadow: none; padding: 8px; max-width: 100%; }
    }
  </style>
</head>
<body>
  <div class="actions">
    <button type="button" class="btn-close" onclick="window.close()">Fechar</button>
    <button type="button" class="btn-print" onclick="window.print()">Imprimir / Guardar PDF</button>
  </div>

  <div class="sheet">
    <div class="topbar">
      <div>
        <h1 class="brand"><?php echo htmlspecialchars((string)$empresa['nome'], ENT_QUOTES, 'UTF-8'); ?></h1>
        <div class="meta">
          NUIT: <?php echo htmlspecialchars((string)$empresa['nuit'], ENT_QUOTES, 'UTF-8'); ?> &middot;
          Tel: <?php echo htmlspecialchars((string)$empresa['contacto'], ENT_QUOTES, 'UTF-8'); ?><br>
          <?php echo htmlspecialchars((string)$empresa['address'], ENT_QUOTES, 'UTF-8'); ?>
        </div>
      </div>
      <div class="doc-badge">
        <h2 class="doc-title">FECHO DO DIA</h2>
        <div class="meta">
          Período: <strong class="mono"><?php echo htmlspecialchars($periodo_label, ENT_QUOTES, 'UTF-8'); ?></strong><br>
          Operador: <strong><?php echo htmlspecialchars($operador_nome, ENT_QUOTES, 'UTF-8'); ?></strong><br>
          Emitido em: <span class="mono"><?php echo date('d/m/Y H:i:s'); ?></span>
        </div>
      </div>
    </div>

    <div class="summary-grid">
      <div class="kpi-box">
        <div class="kpi-label">Faturas Emitidas</div>
        <div class="kpi-val mono"><?php echo number_format($num_faturas); ?></div>
      </div>
      <div class="kpi-box is-navy">
        <div class="kpi-label">Total Faturado</div>
        <div class="kpi-val mono"><?php echo number_format($total_faturas, 2); ?> MT</div>
      </div>
      <div class="kpi-box">
        <div class="kpi-label">Dívidas em Aberto</div>
        <div class="kpi-val mono" style="color:#dc2626;"><?php echo number_format($divida_total, 2); ?> MT</div>
      </div>
    </div>

    <div class="methods-box">
      <div class="methods-title">Resumo Real por Meios de Pagamento</div>
      <div class="methods-row">
        <div class="method-item">
          <div class="method-name">CASH</div>
          <div class="method-amount mono"><?php echo number_format($cash_total, 2); ?> MT</div>
        </div>
        <div class="method-item">
          <div class="method-name">M-PESA</div>
          <div class="method-amount mono"><?php echo number_format($mpesa_total, 2); ?> MT</div>
        </div>
        <div class="method-item">
          <div class="method-name">E-MOLA</div>
          <div class="method-amount mono"><?php echo number_format($emola_total, 2); ?> MT</div>
        </div>
        <div class="method-item">
          <div class="method-name">POS</div>
          <div class="method-amount mono"><?php echo number_format($pos_total, 2); ?> MT</div>
        </div>
        <div class="method-item is-total">
          <div class="method-name">Total Pago</div>
          <div class="method-amount mono"><?php echo number_format($total_meios, 2); ?> MT</div>
        </div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Fatura</th>
          <th>Data</th>
          <th>Mesa</th>
          <th>Operador</th>
          <th class="num">Total</th>
          <th class="num">CASH</th>
          <th class="num">M-PESA</th>
          <th class="num">E-MOLA</th>
          <th class="num">POS</th>
          <th class="num">Dívida</th>
        </tr>
      </thead>
      <tbody>
        <?php if (empty($detalhes_faturas)) { ?>
          <tr>
            <td colspan="10" style="text-align:center;padding:18px;color:#64748b;">Nenhuma fatura encontrada para este período.</td>
          </tr>
        <?php } else { ?>
          <?php foreach ($detalhes_faturas as $df) { ?>
            <tr>
              <td class="mono">#<?php echo str_pad((string)$df['invoice_id'], 5, '0', STR_PAD_LEFT); ?></td>
              <td class="mono"><?php echo htmlspecialchars((string)$df['order_date'], ENT_QUOTES, 'UTF-8'); ?></td>
              <td><?php echo ((int)$df['mesa'] === 55) ? 'Balcão 55' : 'Mesa ' . htmlspecialchars((string)$df['mesa'], ENT_QUOTES, 'UTF-8'); ?></td>
              <td><?php echo htmlspecialchars((string)$df['customer_name'], ENT_QUOTES, 'UTF-8'); ?></td>
              <td class="num mono"><?php echo number_format($df['total'], 2); ?></td>
              <td class="num mono"><?php echo number_format($df['cash'], 2); ?></td>
              <td class="num mono"><?php echo number_format($df['mpesa'], 2); ?></td>
              <td class="num mono"><?php echo number_format($df['emola'], 2); ?></td>
              <td class="num mono"><?php echo number_format($df['pos'], 2); ?></td>
              <td class="num mono"><?php echo number_format($df['divida'], 2); ?></td>
            </tr>
          <?php } ?>
        <?php } ?>
      </tbody>
      <tfoot>
        <tr>
          <td colspan="4">TOTAIS RECONCILIADOS (MT)</td>
          <td class="num mono"><?php echo number_format($total_faturas, 2); ?></td>
          <td class="num mono"><?php echo number_format($cash_total, 2); ?></td>
          <td class="num mono"><?php echo number_format($mpesa_total, 2); ?></td>
          <td class="num mono"><?php echo number_format($emola_total, 2); ?></td>
          <td class="num mono"><?php echo number_format($pos_total, 2); ?></td>
          <td class="num mono"><?php echo number_format($divida_total, 2); ?></td>
        </tr>
      </tfoot>
    </table>
  </div>
</body>
</html>
