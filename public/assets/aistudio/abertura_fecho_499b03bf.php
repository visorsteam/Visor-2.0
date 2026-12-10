<?php
include_once '../dbconnect.php';
include_once '../session.php';
include_once '../conexao.php';
error_reporting(0);
date_default_timezone_set('Africa/Maputo');

$ref = isset($_GET['id']) ? (int)$_GET['id'] : 0;

// Carregar registo do caixa solicitado (ou último caixa do utilizador)
if ($ref > 0) {
  $stmt_cx = $pdo->prepare("SELECT * FROM tbl_caixa WHERE id = :id LIMIT 1");
  $stmt_cx->execute([':id' => $ref]);
} else {
  $uid_sess = isset($idUser) ? (int)$idUser : 0;
  $stmt_cx = $pdo->prepare("SELECT * FROM tbl_caixa WHERE id_user = :uid ORDER BY id DESC LIMIT 1");
  $stmt_cx->execute([':uid' => $uid_sess]);
}
$caixa = $stmt_cx->fetch(PDO::FETCH_ASSOC);

// Dados da empresa
$empresa = ['nome' => 'SiVA POS', 'nuit' => '-', 'contacto' => '-', 'address' => '-'];
$res_emp = mysqli_query($mysqli, "SELECT nome, nuit, contacto, address FROM empresa LIMIT 1");
if ($res_emp && ($row_emp = mysqli_fetch_assoc($res_emp))) {
  $empresa = $row_emp;
}

$caixa_id = $caixa ? (int)$caixa['id'] : 0;
$caixa_user = $caixa ? (int)$caixa['id_user'] : (isset($idUser) ? (int)$idUser : 0);
$valor_inicial = $caixa ? (float)$caixa['valor_inicial'] : 0.0;
$valor_final_db = $caixa ? (float)$caixa['valor_final'] : 0.0;
$data_abertura = $caixa ? (string)$caixa['data'] : date('Y-m-d');
$hora_abertura = $caixa ? (string)$caixa['hora'] : '00:00:00';
$data_fecho = ($caixa && !empty($caixa['data_final']) && $caixa['data_final'] !== '0000-00-00')
  ? (string)$caixa['data_final']
  : date('Y-m-d');
$hora_fecho = ($caixa && !empty($caixa['hora_final']) && $caixa['hora_final'] !== '00:00:00')
  ? (string)$caixa['hora_final']
  : date('H:i:s');
$estado_caixa = $caixa ? (int)$caixa['estado'] : 1;

// Nome do operador
$operador_nome = 'Operador #' . $caixa_user;
$stmt_u = $pdo->prepare("SELECT username FROM tbl_user WHERE userid = :uid LIMIT 1");
$stmt_u->execute([':uid' => $caixa_user]);
if ($u_row = $stmt_u->fetch(PDO::FETCH_ASSOC)) {
  $operador_nome = (string)$u_row['username'];
}

// Isolamento do turno: identificar exatamente as faturas pertencentes a este caixa
// (evita misturar vendas de outro caixa aberto/fechado na mesma data de fronteira)
$shift_invoices = [];
if ($caixa_id > 0) {
  $stmt_all_cx = $pdo->prepare("SELECT id, valor_final, data, data_final FROM tbl_caixa WHERE id_user = :uid ORDER BY id ASC");
  $stmt_all_cx->execute([':uid' => $caixa_user]);
  $all_user_caixas = $stmt_all_cx->fetchAll(PDO::FETCH_ASSOC);

  $overlaps = [];
  foreach ($all_user_caixas as $other) {
    if ((int)$other['id'] === $caixa_id) {
      continue;
    }
    $od_ini = (string)$other['data'];
    $od_end = (!empty($other['data_final']) && $other['data_final'] !== '0000-00-00') ? (string)$other['data_final'] : $od_ini;
    if (!($od_end < $data_abertura || $od_ini > $data_fecho)) {
      $overlaps[] = $other;
    }
  }

  $stmt_range = $pdo->prepare("
    SELECT invoice_id, mesa, customer_name, order_date, subtotal, total
    FROM tbl_invoice
    WHERE user = :uid
      AND order_date BETWEEN :d1 AND :d2
    ORDER BY invoice_id ASC
  ");
  $stmt_range->execute([
    ':uid' => $caixa_user,
    ':d1' => $data_abertura,
    ':d2' => $data_fecho,
  ]);
  $range_invs = $stmt_range->fetchAll(PDO::FETCH_ASSOC);

  if (empty($overlaps)) {
    $shift_invoices = $range_invs;
  } else {
    // 1) Se todas as faturas com order_date = data_abertura somam exatamente valor_final, usar esse conjunto
    $open_day_invs = [];
    $open_sub = 0.0;
    $open_tot = 0.0;
    foreach ($range_invs as $ri) {
      if ($ri['order_date'] === $data_abertura) {
        $open_day_invs[] = $ri;
        $open_sub += (float)$ri['subtotal'];
        $open_tot += (float)$ri['total'];
      }
    }

    if ($valor_final_db > 0.0 && (abs($open_sub - $valor_final_db) < 0.01 || abs($open_tot - $valor_final_db) < 0.01)) {
      $shift_invoices = $open_day_invs;
    } elseif ($valor_final_db <= 0.0001) {
      $same_day_has_sales = false;
      foreach ($overlaps as $ov) {
        if ($ov['data'] === $data_abertura && (float)$ov['valor_final'] > 0.0) {
          $same_day_has_sales = true;
          break;
        }
      }
      $shift_invoices = $same_day_has_sales ? [] : $range_invs;
    } else {
      $has_prev_overlap = false;
      foreach ($overlaps as $ov) {
        if ((int)$ov['id'] < $caixa_id) {
          $has_prev_overlap = true;
          break;
        }
      }

      $matched = false;
      if (!$has_prev_overlap) {
        $acc = 0.0;
        $slice = [];
        foreach ($range_invs as $ri) {
          $acc += (float)$ri['subtotal'];
          $slice[] = $ri;
          if (abs($acc - $valor_final_db) < 0.01) {
            $shift_invoices = $slice;
            $matched = true;
            break;
          }
        }
      } else {
        $acc = 0.0;
        $slice = [];
        for ($k = count($range_invs) - 1; $k >= 0; $k--) {
          $acc += (float)$range_invs[$k]['subtotal'];
          array_unshift($slice, $range_invs[$k]);
          if (abs($acc - $valor_final_db) < 0.01) {
            $shift_invoices = $slice;
            $matched = true;
            break;
          }
        }
      }

      if (!$matched) {
        $shift_invoices = $range_invs;
      }
    }
  }
}

$num_faturas = count($shift_invoices);
$subtotal_faturas = 0.0;
$total_faturas = 0.0;
$cash_total = 0.0;
$mpesa_total = 0.0;
$emola_total = 0.0;
$pos_total = 0.0;
$divida_total = 0.0;
$detalhes_faturas = [];

if ($num_faturas > 0) {
  $inv_ids = [];
  foreach ($shift_invoices as $si) {
    $inv_ids[] = (int)$si['invoice_id'];
  }
  $placeholders = implode(',', array_fill(0, count($inv_ids), '?'));

  // Dívidas em aberto das faturas deste turno
  $open_debt_by_invoice = [];
  $stmt_div = $pdo->prepare("
    SELECT id_invoice, COALESCE(SUM(CAST(valor AS DECIMAL(11,2))), 0) AS divida_valor
    FROM tbl_devida
    WHERE id_invoice IN ($placeholders)
      AND estado = '0'
    GROUP BY id_invoice
  ");
  $stmt_div->execute($inv_ids);
  while ($drow = $stmt_div->fetch(PDO::FETCH_ASSOC)) {
    $iid = (int)$drow['id_invoice'];
    $dval = max(0.0, (float)$drow['divida_valor']);
    $open_debt_by_invoice[$iid] = $dval;
    $divida_total += $dval;
  }

  // Pagamentos das faturas deste turno (sem duplicação nem soma cruzada de cash + valor_recebido)
  $payments_by_invoice = [];
  $stmt_cp = $pdo->prepare("
    SELECT id, id_invoice, mpesa, emola, cash, pos, valor_recebido, troco
    FROM tbl_control_payment
    WHERE id_invoice IN ($placeholders)
    ORDER BY id DESC
  ");
  $stmt_cp->execute($inv_ids);
  while ($cp = $stmt_cp->fetch(PDO::FETCH_ASSOC)) {
    $iid = (int)$cp['id_invoice'];
    if (!isset($payments_by_invoice[$iid])) {
      $payments_by_invoice[$iid] = [];
    }
    $payments_by_invoice[$iid][] = $cp;
  }

  foreach ($shift_invoices as $inv) {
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
      'total' => $tot,
      'cash' => $inv_cash,
      'mpesa' => $inv_mpesa,
      'emola' => $inv_emola,
      'pos' => $inv_pos,
      'divida' => $unpaid,
    ];
  }
}

$total_meios = $cash_total + $mpesa_total + $emola_total + $pos_total;
$total_gaveta = $valor_inicial + $cash_total;
?>
<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Abertura e Fecho de Caixa #<?php echo $caixa_id; ?></title>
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
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      max-width: 780px;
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
    .sheet {
      max-width: 780px;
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
    .doc-title {
      font-family: 'Plus Jakarta Sans', sans-serif;
      font-size: 17px;
      font-weight: 800;
      color: #0f172a;
      margin: 0;
      text-align: right;
    }
    .mono {
      font-family: 'JetBrains Mono', monospace;
      font-variant-numeric: tabular-nums;
    }
    .shift-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 10px;
      margin-bottom: 18px;
    }
    .shift-card {
      border: 1px solid #e2e8f0;
      background: #f8fafc;
      border-radius: 10px;
      padding: 11px 12px;
    }
    .shift-card.is-navy {
      background: #12427a;
      border-color: #12427a;
      color: #ffffff;
    }
    .shift-label {
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      opacity: 0.85;
    }
    .shift-val {
      font-size: 15px;
      font-weight: 700;
      margin-top: 4px;
    }
    .shift-sub {
      font-size: 11px;
      opacity: 0.8;
      margin-top: 2px;
    }
    .methods-box {
      border: 1px solid #bbf7d0;
      background: #f0fdf4;
      border-radius: 10px;
      padding: 14px 16px;
      margin-bottom: 16px;
    }
    .methods-title {
      font-family: 'Plus Jakarta Sans', sans-serif;
      font-size: 13px;
      font-weight: 800;
      color: #166534;
      text-transform: uppercase;
      margin: 0 0 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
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
    .gaveta-bar {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
      border-radius: 10px;
      padding: 12px 16px;
      margin-bottom: 18px;
      font-size: 13px;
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
      .shift-grid, .methods-row { grid-template-columns: repeat(2, 1fr); }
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
      <div>
        <h2 class="doc-title">ABERTURA E FECHO DE CAIXA #<?php echo $caixa_id; ?></h2>
        <div class="meta" style="text-align:right;">
          Operador: <strong><?php echo htmlspecialchars($operador_nome, ENT_QUOTES, 'UTF-8'); ?></strong><br>
          Estado: <strong><?php echo ($estado_caixa === 2) ? 'Fechado' : 'Aberto'; ?></strong><br>
          Emitido em: <span class="mono"><?php echo date('d/m/Y H:i:s'); ?></span>
        </div>
      </div>
    </div>

    <div class="shift-grid">
      <div class="shift-card">
        <div class="shift-label">Abertura</div>
        <div class="shift-val mono"><?php echo date('d/m/Y', strtotime($data_abertura)); ?></div>
        <div class="shift-sub mono"><?php echo htmlspecialchars($hora_abertura, ENT_QUOTES, 'UTF-8'); ?></div>
      </div>
      <div class="shift-card">
        <div class="shift-label">Fecho</div>
        <div class="shift-val mono"><?php echo date('d/m/Y', strtotime($data_fecho)); ?></div>
        <div class="shift-sub mono"><?php echo htmlspecialchars($hora_fecho, ENT_QUOTES, 'UTF-8'); ?></div>
      </div>
      <div class="shift-card">
        <div class="shift-label">Valor Inicial</div>
        <div class="shift-val mono"><?php echo number_format($valor_inicial, 2); ?> MT</div>
        <div class="shift-sub"><?php echo $num_faturas; ?> fatura(s)</div>
      </div>
      <div class="shift-card is-navy">
        <div class="shift-label">Total Vendido</div>
        <div class="shift-val mono"><?php echo number_format($total_faturas, 2); ?> MT</div>
        <div class="shift-sub mono">Dívida: <?php echo number_format($divida_total, 2); ?> MT</div>
      </div>
    </div>

    <div class="methods-box">
      <div class="methods-title">
        <span>Meios de Pagamento do Turno</span>
        <span class="mono" style="font-size:12px;">Reconciliado com as Faturas</span>
      </div>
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
          <div class="method-name">Total Recebido</div>
          <div class="method-amount mono"><?php echo number_format($total_meios, 2); ?> MT</div>
        </div>
      </div>
    </div>

    <div class="gaveta-bar">
      <span><strong>Conferência de Gaveta</strong> (Valor Inicial + Pagamentos em CASH)</span>
      <strong class="mono" style="font-size:15px;color:#12427a;"><?php echo number_format($total_gaveta, 2); ?> MT</strong>
    </div>

    <table>
      <thead>
        <tr>
          <th>Fatura</th>
          <th>Data</th>
          <th>Mesa</th>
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
            <td colspan="9" style="text-align:center;padding:18px;color:#64748b;">Sem faturas registadas neste turno.</td>
          </tr>
        <?php } else { ?>
          <?php foreach ($detalhes_faturas as $df) { ?>
            <tr>
              <td class="mono">#<?php echo str_pad((string)$df['invoice_id'], 5, '0', STR_PAD_LEFT); ?></td>
              <td class="mono"><?php echo htmlspecialchars((string)$df['order_date'], ENT_QUOTES, 'UTF-8'); ?></td>
              <td><?php echo ((int)$df['mesa'] === 55) ? 'Balcão 55' : 'Mesa ' . htmlspecialchars((string)$df['mesa'], ENT_QUOTES, 'UTF-8'); ?></td>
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
          <td colspan="3">TOTAIS DO TURNO (MT)</td>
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
