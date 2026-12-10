<?php
include_once '../dbconnect.php';
include_once '../session.php';
include_once '../conexao.php';
include_once 'funcoes_caixa.php';
error_reporting(0);

// Verificar caixa aberto antes de processar pagamentos
if (!existeCaixaAberto($idUser, $mysqli)) {
  if (session_status() === PHP_SESSION_NONE) {
    session_start();
  }
  $_SESSION['siva_flash_alert'] = [
    'type' => 'warning',
    'title' => 'Caixa Fechado',
    'message' => 'É necessário abrir o caixa antes de registar pagamentos.',
  ];
  header('Location: abrir_caixa.php');
  exit;
}

$idfuncionario = (int)$idUser;
$data = getDataCaixaAberto($idUser, $mysqli);

$mid = isset($_GET['id']) ? trim((string)$_GET['id']) : '55';
$max = isset($_GET['max']) ? (int)$_GET['max'] : 0;

$customer_name = '';
$order_date = $data;
$total = 0.0;
$subtotal = 0.0;
$codemesa = $mid;
$row_invoice_details = [];
$siva_page_alert = null;
$invoice_found = false;

if ($max > 0) {
  $stmt_inv = $pdo->prepare("SELECT * FROM tbl_invoice WHERE invoice_id = :max LIMIT 1");
  $stmt_inv->execute([':max' => $max]);
  if ($row = $stmt_inv->fetch(PDO::FETCH_ASSOC)) {
    $invoice_found = true;
    $customer_name = (string)$row['customer_name'];
    $order_date = date('Y-m-d', strtotime($row['order_date']));
    $total = (float)$row['total'];
    $subtotal = (float)$row['subtotal'];
    $codemesa = (string)$row['mesa'];
  } else {
    $siva_page_alert = [
      'type' => 'error',
      'title' => 'Fatura não encontrada',
      'message' => 'O pedido selecionado não foi localizado na base de dados.',
    ];
  }

  $stmt_det = $pdo->prepare("SELECT * FROM tbl_invoice_details WHERE invoice_id = :max");
  $stmt_det->execute([':max' => $max]);
  $row_invoice_details = $stmt_det->fetchAll(PDO::FETCH_ASSOC);
} else {
  $siva_page_alert = [
    'type' => 'warning',
    'title' => 'Pedido Inválido',
    'message' => 'Selecione uma mesa ou pedido válido antes de abrir o pagamento.',
  ];
}

// Calcular IVA a partir dos detalhes da fatura (evita variável indefinida)
$iva = 0.0;
foreach ($row_invoice_details as $det_item) {
  $iva += isset($det_item['t_iva']) ? (float)$det_item['t_iva'] : 0.0;
}
if ($iva <= 0 && $total > $subtotal) {
  $iva = $total - $subtotal;
}

// Nome do cliente (client_order_detalhes)
$cliente_label = 'Consumidor Final';
$mid_int = (int)$codemesa;
$stmt_cli = $mysqli->prepare("SELECT nome FROM client_order_detalhes WHERE invoice_id = ? OR id_order = ? ORDER BY id DESC LIMIT 1");
if ($stmt_cli) {
  $stmt_cli->bind_param('ii', $max, $mid_int);
  $stmt_cli->execute();
  $res_cli = $stmt_cli->get_result();
  if ($r_cli = $res_cli->fetch_assoc()) {
    if (!empty($r_cli['nome'])) {
      $cliente_label = htmlspecialchars($r_cli['nome'], ENT_QUOTES, 'UTF-8');
    }
  }
  $stmt_cli->close();
}

// Pronto Pagamento -> tbl_control_payment + tbl_devida (estado=1) + tbl_mesa (status=0)
if (isset($_POST['btn_fechar']) && $max > 0 && $invoice_found) {
  $cash = (isset($_POST['txtcash']) && is_numeric($_POST['txtcash'])) ? (float)$_POST['txtcash'] : 0.00;
  $mpesa = (isset($_POST['txtmpesa']) && is_numeric($_POST['txtmpesa'])) ? (float)$_POST['txtmpesa'] : 0.00;
  $emola = (isset($_POST['txtemola']) && is_numeric($_POST['txtemola'])) ? (float)$_POST['txtemola'] : 0.00;
  $pos = (isset($_POST['txtpos']) && is_numeric($_POST['txtpos'])) ? (float)$_POST['txtpos'] : 0.00;
  $recebido = (isset($_POST['txtvalorreceber']) && is_numeric($_POST['txtvalorreceber'])) ? (int)round((float)$_POST['txtvalorreceber']) : 0;
  $troco = (isset($_POST['txttroco']) && is_numeric($_POST['txttroco'])) ? (int)round((float)$_POST['txttroco']) : 0;
  $mesa_estado = isset($_POST['txtmesa']) ? (int)$_POST['txtmesa'] : 0;
  $data_pg = getDataCaixaAberto($idUser, $mysqli);

  if (($cash + $mpesa + $emola + $pos) <= 0 && $recebido <= 0) {
    $siva_page_alert = [
      'type' => 'warning',
      'title' => 'Valor de Pagamento Inválido',
      'message' => 'Informe pelo menos um método de pagamento ou valor recebido maior que zero.',
    ];
  } else {
    $stmt_mesa = $pdo->prepare("UPDATE tbl_mesa SET status = :estado WHERE cod_mesa = :codemesa");
    $stmt_mesa->execute([':estado' => $mesa_estado, ':codemesa' => $codemesa]);

    // Pronto pagamento sem dívida (estado = 1)
    $stmt_dev = $mysqli->prepare("INSERT INTO tbl_devida (id_invoice, celular, valor, data, estado, user) VALUES (?, 0, '0', ?, 1, ?)");
    if ($stmt_dev) {
      $stmt_dev->bind_param('isi', $max, $data_pg, $idfuncionario);
      $stmt_dev->execute();
      $stmt_dev->close();
    }

    $stmt_ctrl = $mysqli->prepare("INSERT INTO tbl_control_payment (id_invoice, mpesa, emola, cash, pos, valor_recebido, troco, data, user) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
    if ($stmt_ctrl) {
      $stmt_ctrl->bind_param('iddddiisi', $max, $mpesa, $emola, $cash, $pos, $recebido, $troco, $data_pg, $idfuncionario);
      if ($stmt_ctrl->execute()) {
        $stmt_ctrl->close();
        $siva_page_alert = [
          'type' => 'success',
          'title' => 'Pagamento Finalizado',
          'message' => 'Fatura #' . str_pad((string)$max, 5, '0', STR_PAD_LEFT) . ' liquidada com sucesso. A abrir talão...',
          'redirectUrl' => 'pagaw.php?id=' . $max,
          'delayMs' => 1100,
        ];
      } else {
        $siva_page_alert = [
          'type' => 'error',
          'title' => 'Falha ao Registar Pagamento',
          'message' => 'Erro na base de dados: ' . $stmt_ctrl->error,
        ];
        $stmt_ctrl->close();
      }
    } else {
      $siva_page_alert = [
        'type' => 'error',
        'title' => 'Erro de Preparação SQL',
        'message' => 'Não foi possível preparar o registo de pagamento.',
      ];
    }
  }
}

// POS Pagamento / Dívida -> tbl_devida (estado=0) + tbl_mesa (status=0)
if (isset($_POST['btn_processar']) && $max > 0 && $invoice_found) {
  $divida_val = isset($_POST['cdivida']) && is_numeric($_POST['cdivida'])
    ? (string)round((float)$_POST['cdivida'], 0)
    : (string)round($total, 0);
  $numero_raw = isset($_POST['cnumero']) ? preg_replace('/\D+/', '', (string)$_POST['cnumero']) : '';
  $numero = $numero_raw !== '' ? (int)$numero_raw : 0;
  $data_div = getDataCaixaAberto($idUser, $mysqli);
  $mesa_estado = isset($_POST['txtmesapos']) ? (int)$_POST['txtmesapos'] : 0;

  if (strlen($numero_raw) < 9) {
    $siva_page_alert = [
      'type' => 'warning',
      'title' => 'Contacto Inválido',
      'message' => 'Introduza um número de celular válido (mínimo 9 dígitos) para registar a dívida.',
    ];
  } else {
    $stmt_mesa = $pdo->prepare("UPDATE tbl_mesa SET status = :estado WHERE cod_mesa = :codemesa");
    $stmt_mesa->execute([':estado' => $mesa_estado, ':codemesa' => $codemesa]);

    $stmt_dev = $mysqli->prepare("INSERT INTO tbl_devida (id_invoice, celular, valor, data, estado, user) VALUES (?, ?, ?, ?, 0, ?)");
    if ($stmt_dev) {
      $stmt_dev->bind_param('iissi', $max, $numero, $divida_val, $data_div, $idfuncionario);
      if ($stmt_dev->execute()) {
        $stmt_dev->close();
        $siva_page_alert = [
          'type' => 'success',
          'title' => 'Dívida Registada',
          'message' => 'Fatura #' . str_pad((string)$max, 5, '0', STR_PAD_LEFT) . ' registada em conta corrente.',
          'redirectUrl' => 'ticketDivida.php?id=' . $max,
          'delayMs' => 1100,
        ];
      } else {
        $siva_page_alert = [
          'type' => 'error',
          'title' => 'Erro ao Registar Dívida',
          'message' => 'Falha ao gravar na tabela tbl_devida: ' . $stmt_dev->error,
        ];
        $stmt_dev->close();
      }
    } else {
      $siva_page_alert = [
        'type' => 'error',
        'title' => 'Erro de Preparação SQL',
        'message' => 'Não foi possível preparar o registo da dívida.',
      ];
    }
  }
}

include_once 'cabecalho_user.php';
if (!empty($siva_page_alert)) {
  echo sivaEmitAlertScript(
    $siva_page_alert['type'],
    $siva_page_alert['title'],
    $siva_page_alert['message'],
    isset($siva_page_alert['redirectUrl']) ? $siva_page_alert['redirectUrl'] : '',
    isset($siva_page_alert['delayMs']) ? (int)$siva_page_alert['delayMs'] : 4500
  );
}
?>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@600;700&family=Public+Sans:wght@400;500;600&display=swap" rel="stylesheet">

<style>
  .siva-pay-wrap {
    --bg-page: #eef2f7;
    --bg-card: #ffffff;
    --bg-subtle: #f8fafc;
    --text-main: #0f172a;
    --text-muted: #64748b;
    --border-line: #e2e8f0;
    --navy: #12427a;
    --navy-hover: #0d325e;
    --amber: #f39c12;
    --amber-hover: #d68910;
    --green: #27ae60;
    font-family: 'Public Sans', -apple-system, BlinkMacSystemFont, sans-serif;
    background-color: var(--bg-page);
    color: var(--text-main);
    min-height: calc(100vh - 100px);
    padding: 1.5rem 1.25rem 3rem;
  }

  body.siva-dark .siva-pay-wrap {
    --bg-page: #020617;
    --bg-card: #0f172a;
    --bg-subtle: #1e293b;
    --text-main: #f8fafc;
    --text-muted: #94a3b8;
    --border-line: #1e293b;
  }

  body.siva-dark .siva-pay-table th { background: #1e293b; color: #e2e8f0; }
  body.siva-dark .siva-pay-table td { border-bottom-color: #1e293b; color: #f1f5f9; }
  body.siva-dark .siva-method-card { background: #020617; border-color: #334155; }
  body.siva-dark .siva-summary-box { background: #1e293b; border-color: #334155; }

  .siva-pay-container {
    max-width: 1240px;
    margin: 0 auto;
  }

  .siva-pay-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1.25rem;
  }

  .siva-pay-title {
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 1.65rem;
    font-weight: 700;
    margin: 0;
  }

  .siva-pay-sub {
    font-size: 1rem;
    color: var(--text-muted);
    margin-top: 0.25rem;
  }

  .siva-metric-row {
    display: grid;
    grid-template-columns: repeat(1, 1fr);
    gap: 1rem;
    margin-bottom: 1.25rem;
  }

  @media (min-width: 768px) {
    .siva-metric-row {
      grid-template-columns: repeat(3, 1fr);
    }
  }

  .siva-metric-card {
    display: flex;
    align-items: center;
    border-radius: 10px;
    overflow: hidden;
    color: #ffffff;
    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.1);
  }

  .siva-metric-card.is-amber { background: #f39c12; }
  .siva-metric-card.is-green { background: #27ae60; }
  .siva-metric-card.is-navy  { background: #12427a; }

  .siva-metric-icon {
    width: 72px;
    min-height: 76px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .siva-metric-card.is-amber .siva-metric-icon { background: #d68910; }
  .siva-metric-card.is-green .siva-metric-icon { background: #1e8449; }
  .siva-metric-card.is-navy .siva-metric-icon  { background: #0d315c; }

  .siva-metric-body { padding: 0.85rem 1.15rem; }

  .siva-metric-label {
    font-size: 0.72rem;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    opacity: 0.92;
  }

  .siva-metric-value {
    font-family: 'JetBrains Mono', monospace;
    font-size: 1.35rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    margin-top: 0.2rem;
  }

  .siva-main-box {
    background: var(--bg-card);
    border: 1px solid var(--border-line);
    border-top: 3px solid var(--amber);
    border-radius: 12px;
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
    overflow: hidden;
  }

  .siva-panel-head {
    background: var(--navy);
    color: #ffffff;
    padding: 0.95rem 1.25rem;
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 1.05rem;
    font-weight: 600;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .siva-pay-table-wrap {
    padding: 1.25rem;
    overflow-x: auto;
  }

  .siva-pay-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.95rem;
  }

  .siva-pay-table th {
    background: #f8fafc;
    color: #334155;
    font-weight: 600;
    text-align: left;
    padding: 0.75rem 0.85rem;
    border-bottom: 1px solid var(--border-line);
    white-space: nowrap;
  }

  .siva-pay-table td {
    padding: 0.75rem 0.85rem;
    border-bottom: 1px solid #f1f5f9;
    vertical-align: middle;
  }

  .siva-mono {
    font-family: 'JetBrains Mono', monospace;
    font-variant-numeric: tabular-nums;
  }

  .siva-pay-footer {
    padding: 1.25rem;
    border-top: 1px solid var(--border-line);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }

  .siva-btn-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
  }

  .siva-btn-primary {
    height: 44px;
    padding: 0 1.5rem;
    border: none;
    border-radius: 8px;
    background: var(--navy);
    color: #ffffff;
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 0.9rem;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    cursor: pointer;
  }

  .siva-btn-primary:hover { background: var(--navy-hover); }

  .siva-btn-amber {
    height: 44px;
    padding: 0 1.5rem;
    border: none;
    border-radius: 8px;
    background: var(--amber);
    color: #ffffff;
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 0.9rem;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    cursor: pointer;
  }

  .siva-btn-amber:hover { background: var(--amber-hover); }

  .siva-method-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0.75rem;
    margin-bottom: 1rem;
  }

  .siva-method-card {
    border: 1px solid var(--border-line);
    border-radius: 10px;
    padding: 0.75rem;
    background: #f8fafc;
  }

  .siva-method-toggle {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-weight: 700;
    font-size: 0.85rem;
    cursor: pointer;
    margin: 0;
  }

  .siva-summary-box {
    border: 1px solid var(--border-line);
    border-radius: 10px;
    padding: 0.85rem 1rem;
    background: #f8fafc;
    margin-bottom: 1rem;
  }
</style>

<div class="content-wrapper siva-pay-wrap">
  <div class="siva-pay-container">
    <header class="siva-pay-header">
      <div>
        <h1 class="siva-pay-title">Pagamento &middot; <?php echo ((int)$codemesa === 55) ? 'Balcão 55' : 'Mesa ' . htmlspecialchars($codemesa, ENT_QUOTES, 'UTF-8'); ?></h1>
        <div class="siva-pay-sub">
          Fatura #<?php echo str_pad((string)$max, 5, '0', STR_PAD_LEFT); ?> &middot;
          Cliente: <strong><?php echo $cliente_label; ?></strong>
        </div>
      </div>
      <div class="siva-btn-row">
        <?php if ($max > 0) { ?>
          <a href="editorder.php?id=<?php echo $max; ?>" class="btn btn-default btn-sm">Detalhes / Editar</a>
        <?php } ?>
        <a href="mesa.php" class="btn btn-default btn-sm">Voltar às Mesas</a>
      </div>
    </header>

    <section class="siva-metric-row">
      <div class="siva-metric-card is-amber">
        <div class="siva-metric-icon">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="19" y1="5" x2="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></svg>
        </div>
        <div class="siva-metric-body">
          <div class="siva-metric-label">IVA (16%)</div>
          <div class="siva-metric-value" id="header-iva"><?php echo number_format($iva, 2); ?> MT</div>
        </div>
      </div>

      <div class="siva-metric-card is-green">
        <div class="siva-metric-icon">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="10" x2="8.01" y2="10"/><line x1="12" y1="10" x2="12.01" y2="10"/><line x1="16" y1="10" x2="16.01" y2="10"/></svg>
        </div>
        <div class="siva-metric-body">
          <div class="siva-metric-label">Subtotal</div>
          <div class="siva-metric-value" id="header-subtotal"><?php echo number_format($subtotal, 2); ?> MT</div>
        </div>
      </div>

      <div class="siva-metric-card is-navy">
        <div class="siva-metric-icon">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2"/></svg>
        </div>
        <div class="siva-metric-body">
          <div class="siva-metric-label">Total</div>
          <div class="siva-metric-value" id="header-total"><?php echo number_format($total, 2); ?> MT</div>
        </div>
      </div>
    </section>

    <section class="siva-main-box">
      <div class="siva-panel-head">
        <span>Itens do Pedido</span>
        <span class="siva-mono"><?php echo count($row_invoice_details); ?> itens</span>
      </div>

      <div class="siva-pay-table-wrap">
        <table class="siva-pay-table" id="producttable">
          <thead>
            <tr>
              <th>#</th>
              <th>Produto</th>
              <th>Preço</th>
              <th>Unidade</th>
              <th>Qtd</th>
              <th style="text-align:right;">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            <?php
            $stmt_prod = $pdo->prepare("SELECT pid, pname, saleprice FROM tbl_product WHERE pid = :pid LIMIT 1");
            foreach ($row_invoice_details as $item_invoice_details) {
              $pid_item = (int)$item_invoice_details['product_id'];
              $stmt_prod->execute([':pid' => $pid_item]);
              $row_product = $stmt_prod->fetch(PDO::FETCH_ASSOC);
              $prod_nome = $row_product ? $row_product['pname'] : $item_invoice_details['product_name'];
              $prod_preco = $row_product ? (float)$row_product['saleprice'] : (float)$item_invoice_details['price'];
              $qty_item = (float)$item_invoice_details['qty'];
              $line_sub = (float)$item_invoice_details['total'];
            ?>
              <tr>
                <td class="siva-mono"><?php echo str_pad((string)$pid_item, 5, '0', STR_PAD_LEFT); ?></td>
                <td><strong><?php echo htmlspecialchars($prod_nome, ENT_QUOTES, 'UTF-8'); ?></strong></td>
                <td class="siva-mono"><?php echo number_format($prod_preco, 2); ?> MT</td>
                <td><?php echo (fmod($qty_item, 1) == 0) ? 'Unidade' : 'Kg'; ?></td>
                <td class="siva-mono"><?php echo (fmod($qty_item, 1) == 0) ? (int)$qty_item : $qty_item; ?></td>
                <td class="siva-mono" style="text-align:right;font-weight:700;"><?php echo number_format($line_sub, 2); ?> MT</td>
              </tr>
            <?php } ?>
          </tbody>
        </table>
      </div>

      <footer class="siva-pay-footer">
        <div>
          <div style="font-size:0.72rem;font-weight:700;color:var(--text-muted);text-transform:uppercase;">Total a Liquidar</div>
          <div class="siva-mono" style="font-size:1.45rem;font-weight:700;"><?php echo number_format($total, 2); ?> MT</div>
        </div>

        <div class="siva-btn-row">
          <button type="button" class="siva-btn-amber" data-toggle="modal" data-target="#dividaModal">
            <i class="fa fa-clock-o" aria-hidden="true"></i>
            <span>POS Pagamento (Dívida)</span>
          </button>
          <button type="button" class="siva-btn-primary" data-toggle="modal" data-target="#exampleModal">
            <i class="fa fa-credit-card" aria-hidden="true"></i>
            <span>Pronto Pagamento</span>
          </button>
        </div>
      </footer>
    </section>
  </div>
</div>

<!-- Modal: Pronto Pagamento (tbl_control_payment) -->
<div class="modal fade" id="exampleModal" tabindex="-1" role="dialog" aria-labelledby="exampleModalLabel" aria-hidden="true">
  <div class="modal-dialog" role="document">
    <div class="modal-content" style="border-radius:14px;overflow:hidden;">
      <div class="modal-header" style="background:linear-gradient(90deg,#0b264a,#12427a);color:#fff;border-bottom:none;">
        <button type="button" class="close" data-dismiss="modal" aria-label="Fechar" style="color:#fff;opacity:0.85;"><span aria-hidden="true">&times;</span></button>
        <h4 class="modal-title" id="exampleModalLabel" style="font-weight:700;">Pronto Pagamento</h4>
      </div>

      <form method="post" id="formProntoPagamento">
        <div class="modal-body" style="padding:20px;">
          <input type="hidden" name="txtmesa" value="0">
          <input type="hidden" name="txttroco" id="trocoInput" value="0">

          <div class="siva-summary-box">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <span style="font-size:12px;font-weight:600;text-transform:uppercase;">Total da Fatura</span>
              <strong class="siva-mono" style="font-size:18px;"><?php echo number_format($total, 2); ?> MT</strong>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <span style="font-size:12px;font-weight:600;text-transform:uppercase;">Troco</span>
              <strong id="troco" class="siva-mono" style="font-size:16px;color:#27ae60;">0.00 MT</strong>
            </div>
            <div id="valorEmFalta" style="display:none;background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:8px 10px;margin-top:10px;color:#991b1b;font-size:12.5px;">
              <strong>Valor em falta: <span id="valorFaltante">0.00</span> MT</strong>
            </div>
          </div>

          <div class="siva-method-grid">
            <div class="siva-method-card">
              <label class="siva-method-toggle">
                <span>CASH</span>
                <input type="checkbox" name="payment-option" id="cash-option" value="cash" checked>
              </label>
              <input type="number" step="0.01" min="0" class="form-control" placeholder="Valor Cash" name="txtcash" id="txtcash" value="<?php echo number_format($total, 2, '.', ''); ?>" style="margin-top:8px;">
            </div>

            <div class="siva-method-card">
              <label class="siva-method-toggle">
                <span>M-PESA</span>
                <input type="checkbox" name="payment-option" id="mpesa-option" value="mpesa">
              </label>
              <input type="number" step="0.01" min="0" class="form-control" placeholder="Valor M-Pesa" name="txtmpesa" id="txtmpesa" value="0" style="display:none;margin-top:8px;">
            </div>

            <div class="siva-method-card">
              <label class="siva-method-toggle">
                <span>E-MOLA</span>
                <input type="checkbox" name="payment-option" id="emola-option" value="emola">
              </label>
              <input type="number" step="0.01" min="0" class="form-control" placeholder="Valor e-Mola" name="txtemola" id="txtemola" value="0" style="display:none;margin-top:8px;">
            </div>

            <div class="siva-method-card">
              <label class="siva-method-toggle">
                <span>POS</span>
                <input type="checkbox" name="payment-option" id="pos-option" value="pos">
              </label>
              <input type="number" step="0.01" min="0" class="form-control" placeholder="Valor POS" name="txtpos" id="txtpos" value="0" style="display:none;margin-top:8px;">
            </div>
          </div>

          <div class="form-group">
            <label for="txtvalorreceber">Valor a Receber (MT)</label>
            <input type="number" step="0.01" min="0" class="form-control" placeholder="Valor entregue pelo cliente" name="txtvalorreceber" id="txtvalorreceber" value="<?php echo round($total, 0); ?>" required>
          </div>

          <div class="form-group" id="numeroPessoa" style="display:none;">
            <label for="txtNumeroPessoa">Contacto de Referência (pagamento parcial)</label>
            <input type="text" id="txtNumeroPessoa" name="txtNumeroPessoa" class="form-control" placeholder="Ex: 84 000 0000">
          </div>
        </div>

        <div class="modal-footer">
          <button type="button" class="btn btn-default" data-dismiss="modal">Fechar</button>
          <button type="submit" class="btn btn-primary" name="btn_fechar" style="background:#12427a;border-color:#12427a;">Finalizar Pagamento</button>
        </div>
      </form>
    </div>
  </div>
</div>

<!-- Modal: POS Pagamento / Dívida (tbl_devida) -->
<div class="modal fade" id="dividaModal" tabindex="-1" role="dialog" aria-labelledby="dividaModalLabel" aria-hidden="true">
  <div class="modal-dialog" role="document">
    <div class="modal-content" style="border-radius:14px;overflow:hidden;">
      <div class="modal-header" style="background:#f39c12;color:#fff;border-bottom:none;">
        <button type="button" class="close" data-dismiss="modal" aria-label="Fechar" style="color:#fff;opacity:0.9;"><span aria-hidden="true">&times;</span></button>
        <h4 class="modal-title" id="dividaModalLabel" style="font-weight:700;">POS Pagamento &middot; Registar Dívida</h4>
      </div>

      <form method="post" id="formDivida">
        <div class="modal-body" style="padding:20px;">
          <input type="hidden" name="cdivida" value="<?php echo round($total, 0); ?>">
          <input type="hidden" name="txtmesapos" value="0">

          <div class="siva-summary-box" style="display:flex;justify-content:space-between;align-items:center;">
            <span style="font-size:12px;font-weight:600;text-transform:uppercase;">Valor da Dívida</span>
            <strong class="siva-mono" style="font-size:18px;color:#d68910;"><?php echo number_format($total, 2); ?> MT</strong>
          </div>

          <div class="form-group" style="margin-bottom:0;">
            <label for="cnumero">Número de Celular do Cliente</label>
            <input type="number" class="form-control" id="cnumero" name="cnumero" placeholder="Ex: 841234567" required>
          </div>
        </div>

        <div class="modal-footer">
          <button type="button" class="btn btn-default" data-dismiss="modal">Fechar</button>
          <button type="submit" class="btn btn-warning" name="btn_processar" style="background:#f39c12;border-color:#f39c12;color:#fff;">Processar Dívida</button>
        </div>
      </form>
    </div>
  </div>
</div>

<script>
  $(document).ready(function () {
    var totalFatura = <?php echo json_encode((float)$total); ?>;

    function atualizarCalculos() {
      var cash = $('#cash-option').is(':checked') ? (parseFloat($('#txtcash').val()) || 0) : 0;
      var mpesa = $('#mpesa-option').is(':checked') ? (parseFloat($('#txtmpesa').val()) || 0) : 0;
      var emola = $('#emola-option').is(':checked') ? (parseFloat($('#txtemola').val()) || 0) : 0;
      var pos = $('#pos-option').is(':checked') ? (parseFloat($('#txtpos').val()) || 0) : 0;
      var somaMeios = cash + mpesa + emola + pos;

      var valorReceber = parseFloat($('#txtvalorreceber').val());
      if (isNaN(valorReceber)) {
        valorReceber = somaMeios;
      }

      var baseRecebido = Math.max(valorReceber, somaMeios);
      var diff = baseRecebido - totalFatura;

      if (diff >= 0) {
        $('#troco').text(diff.toFixed(2) + ' MT').css('color', '#27ae60');
        $('#trocoInput').val(Math.round(diff));
        $('#valorEmFalta').hide();
        $('#numeroPessoa').hide();
      } else {
        var falta = Math.abs(diff);
        $('#troco').text('0.00 MT').css('color', '#64748b');
        $('#trocoInput').val('0');
        $('#valorFaltante').text(falta.toFixed(2));
        $('#valorEmFalta').show();
        $('#numeroPessoa').show();
      }
    }

    $("input[name='payment-option']").on('change', function () {
      var key = $(this).val();
      var input = $('#txt' + key);
      if ($(this).is(':checked')) {
        input.show();
      } else {
        input.val('0').hide();
      }

      var soma = 0;
      if ($('#cash-option').is(':checked')) soma += parseFloat($('#txtcash').val()) || 0;
      if ($('#mpesa-option').is(':checked')) soma += parseFloat($('#txtmpesa').val()) || 0;
      if ($('#emola-option').is(':checked')) soma += parseFloat($('#txtemola').val()) || 0;
      if ($('#pos-option').is(':checked')) soma += parseFloat($('#txtpos').val()) || 0;

      if (soma > 0) {
        $('#txtvalorreceber').val(Math.round(soma));
      }
      atualizarCalculos();
    });

    $('#txtcash, #txtmpesa, #txtemola, #txtpos').on('input keyup change', function () {
      var soma = 0;
      if ($('#cash-option').is(':checked')) soma += parseFloat($('#txtcash').val()) || 0;
      if ($('#mpesa-option').is(':checked')) soma += parseFloat($('#txtmpesa').val()) || 0;
      if ($('#emola-option').is(':checked')) soma += parseFloat($('#txtemola').val()) || 0;
      if ($('#pos-option').is(':checked')) soma += parseFloat($('#txtpos').val()) || 0;
      $('#txtvalorreceber').val(Math.round(soma));
      atualizarCalculos();
    });

    $('#txtvalorreceber').on('input keyup change', atualizarCalculos);

    $('#formProntoPagamento').on('submit', function (e) {
      var cash = $('#cash-option').is(':checked') ? (parseFloat($('#txtcash').val()) || 0) : 0;
      var mpesa = $('#mpesa-option').is(':checked') ? (parseFloat($('#txtmpesa').val()) || 0) : 0;
      var emola = $('#emola-option').is(':checked') ? (parseFloat($('#txtemola').val()) || 0) : 0;
      var pos = $('#pos-option').is(':checked') ? (parseFloat($('#txtpos').val()) || 0) : 0;
      var recebido = parseFloat($('#txtvalorreceber').val()) || 0;
      if ((cash + mpesa + emola + pos) <= 0 && recebido <= 0) {
        e.preventDefault();
        if (window.sivaAlert) {
          window.sivaAlert({
            type: 'warning',
            title: 'Pagamento Incompleto',
            message: 'Selecione um método e informe um valor superior a zero para finalizar.',
          });
        }
      }
    });

    $('#formDivida').on('submit', function (e) {
      var num = ($('#cnumero').val() || '').replace(/D+/g, '');
      if (num.length < 9) {
        e.preventDefault();
        if (window.sivaAlert) {
          window.sivaAlert({
            type: 'warning',
            title: 'Contacto Obrigatório',
            message: 'Introduza um número de celular válido com pelo menos 9 dígitos.',
          });
        }
        $('#cnumero').focus();
      }
    });

    atualizarCalculos();
  });
</script>

<?php include_once 'footer.php'; ?>
