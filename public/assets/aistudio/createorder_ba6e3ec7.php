<?php
include_once '../dbconnect.php';
include_once '../session.php';
include_once '../conexao.php';
include_once 'funcoes_caixa.php';
error_reporting(1);

// Verificar caixa aberto antes de permitir vendas
$caixa_aberto = existeCaixaAberto($idUser, $mysqli);
if (!$caixa_aberto) {
  if (session_status() === PHP_SESSION_NONE) { session_start(); }
  $_SESSION['siva_flash_alert'] = [
    'type' => 'warning',
    'title' => 'Caixa fechado',
    'message' => 'Abra um caixa antes de iniciar pedidos nas mesas ou balcão.'
  ];
  header('Location: abrir_caixa.php');
  exit;
}

$data = getDataCaixaAberto($idUser, $mysqli);
$siva_page_alert = null;

// Preservar cod_mesa com zero à esquerda (ex: '01') para tbl_mesa/tbl_invoice e inteiro para client_order_detalhes.id_order
$mid_raw = isset($_GET['id']) ? trim((string)$_GET['id']) : '55';
if ($mid_raw === '') {
  $mid_raw = '55';
}
$mid_int = (int)$mid_raw;

$select = $pdo->prepare("SELECT * FROM tbl_mesa WHERE cod_mesa = :mid OR CAST(cod_mesa AS UNSIGNED) = :mid_num LIMIT 1");
$select->execute([':mid' => $mid_raw, ':mid_num' => $mid_int]);
$row = $select->fetch(PDO::FETCH_ASSOC);
$codemesa = $row ? (string)$row['cod_mesa'] : $mid_raw;

$id_client_order = 0;
$nome_cliente_db = htmlspecialchars($codemesa, ENT_QUOTES, 'UTF-8');
$stmt_cli = $mysqli->prepare("SELECT id, nome FROM client_order_detalhes WHERE id = (SELECT MAX(id) FROM client_order_detalhes WHERE id_order = ?)");
if ($stmt_cli) {
  $stmt_cli->bind_param('i', $mid_int);
  $stmt_cli->execute();
  $res_cli = $stmt_cli->get_result();
  if ($res = $res_cli->fetch_assoc()) {
    $id_client_order = (int)$res['id'];
    if (!empty($res['nome'])) {
      $nome_cliente_db = htmlspecialchars($res['nome'], ENT_QUOTES, 'UTF-8');
    }
  }
  $stmt_cli->close();
}

// tbl_invoice.customer_name guarda o nome do operador ($Nome) conforme exigido por diario.php
$operador_raw = isset($Nome) && $Nome !== ''
  ? (string)$Nome
  : (isset($_SESSION['username']) ? (string)$_SESSION['username'] : '');

if (isset($_POST['btnsaveorder'])) {
  $arr_productid = isset($_POST['productid']) ? $_POST['productid'] : [];
  if (count($arr_productid) === 0) {
    $siva_page_alert = [
      'type' => 'warning',
      'title' => 'Nenhum item selecionado',
      'message' => 'Adicione pelo menos um produto à lista antes de processar o pedido.'
    ];
  } else {
    try {
      $customer_name = isset($_POST['txtcustomer']) ? trim((string)$_POST['txtcustomer']) : $operador_raw;
      $order_date = $data;
      $total = isset($_POST['txttotal']) ? (float)$_POST['txttotal'] : 0.0;
      $sub_total = isset($_POST['txt_subtotal']) ? (float)$_POST['txt_subtotal'] : 0.0;
      $mesa = isset($_POST['txt_mesa']) ? trim((string)$_POST['txt_mesa']) : $codemesa;
      $mesa_status = isset($_POST['txtmesa']) ? (int)$_POST['txtmesa'] : 1;

      $arr_productname = isset($_POST['productname']) ? $_POST['productname'] : [];
      $arr_stock = isset($_POST['stock']) ? $_POST['stock'] : [];
      $arr_qty = isset($_POST['qty']) ? $_POST['qty'] : [];
      $arr_price = isset($_POST['price']) ? $_POST['price'] : [];
      $arr_total = isset($_POST['total']) ? $_POST['total'] : [];
      $arr_t_iva = isset($_POST['totaliva']) ? $_POST['totaliva'] : [];

      if ($mid_int !== 55) {
        $update_mesa = $pdo->prepare("UPDATE tbl_mesa SET status = :estado WHERE cod_mesa = :mid");
        $update_mesa->execute([':estado' => $mesa_status, ':mid' => $codemesa]);
      }

      $mesa_val = ($mid_int === 55) ? '55' : $mesa;
      $insert = $pdo->prepare("INSERT INTO tbl_invoice (mesa, customer_name, order_date, subtotal, total, user) VALUES (:mesa, :cust, :orderdate, :subtotal, :total, :user)");
      $insert->execute([
        ':mesa' => $mesa_val,
        ':cust' => $customer_name,
        ':orderdate' => $order_date,
        ':subtotal' => $sub_total,
        ':total' => $total,
        ':user' => (int)$idUser,
      ]);

      $invoice_id = (int)$pdo->lastInsertId();
      if ($invoice_id > 0) {
        $update_prod = $pdo->prepare("UPDATE tbl_product SET pstock = :stock WHERE pid = :pid");
        $insert_det = $pdo->prepare("INSERT INTO tbl_invoice_details (invoice_id, product_id, product_name, qty, price, total, t_iva, order_date) VALUES (:invid, :pid, :pname, :qty, :price, :total, :t_iva, :orderdate)");

        for ($i = 0; $i < count($arr_productid); $i++) {
          $pid_val = (int)$arr_productid[$i];
          $pname_val = isset($arr_productname[$i]) ? (string)$arr_productname[$i] : '';
          $stock_val = isset($arr_stock[$i]) ? (float)$arr_stock[$i] : 0.0;
          $qty_val = isset($arr_qty[$i]) ? (float)$arr_qty[$i] : 0.0;
          $price_val = isset($arr_price[$i]) ? (float)$arr_price[$i] : 0.0;
          $line_total = isset($arr_total[$i]) ? (float)$arr_total[$i] : ($qty_val * $price_val);
          $iva_value = (isset($arr_t_iva[$i]) && is_numeric($arr_t_iva[$i])) ? (float)$arr_t_iva[$i] : 0.0;

          $rem_qty = max(0, (int)round($stock_val - $qty_val));
          $update_prod->execute([':stock' => $rem_qty, ':pid' => $pid_val]);

          $insert_det->execute([
            ':invid' => $invoice_id,
            ':pid' => $pid_val,
            ':pname' => $pname_val,
            ':qty' => $qty_val,
            ':price' => $price_val,
            ':total' => $line_total,
            ':t_iva' => $iva_value,
            ':orderdate' => $order_date,
          ]);
        }

        if ($id_client_order > 0) {
          $stmt_up_cli = $mysqli->prepare("UPDATE client_order_detalhes SET invoice_id = ? WHERE id = ?");
          if ($stmt_up_cli) {
            $stmt_up_cli->bind_param('ii', $invoice_id, $id_client_order);
            $stmt_up_cli->execute();
            $stmt_up_cli->close();
          }
        }

        if (session_status() === PHP_SESSION_NONE) { session_start(); }
        $_SESSION['siva_flash_alert'] = [
          'type' => 'success',
          'title' => 'Pedido processado com sucesso',
          'message' => ($mid_int === 55)
            ? 'Fatura #' . str_pad((string)$invoice_id, 5, '0', STR_PAD_LEFT) . ' pronta para liquidação no balcão.'
            : 'Mesa ' . $codemesa . ' atualizada com a fatura #' . str_pad((string)$invoice_id, 5, '0', STR_PAD_LEFT) . '.'
        ];

        if ($mid_int === 55) {
          header('location:pagar.php?id=55&op=det&max=' . $invoice_id);
        } else {
          header('location:mesa.php');
        }
        exit;
      } else {
        $siva_page_alert = [
          'type' => 'error',
          'title' => 'Erro ao registar fatura',
          'message' => 'Não foi possível gerar o número da fatura em tbl_invoice.'
        ];
      }
    } catch (Exception $e) {
      $siva_page_alert = [
        'type' => 'error',
        'title' => 'Falha ao processar pedido',
        'message' => 'Ocorreu um erro ao gravar o pedido: ' . $e->getMessage()
      ];
    }
  }
}

$product_query = "SELECT * FROM tbl_product WHERE pstock > 0 ORDER BY pname";
$product_result = mysqli_query($mysqli, $product_query);
$all_products = [];
if ($product_result) {
  while ($p = mysqli_fetch_assoc($product_result)) {
    $all_products[] = $p;
  }
}
$products_per_page = 6;
$total_pages = max(1, (int)ceil(count($all_products) / $products_per_page));

include_once 'cabecalho_user.php';
?>
<?php if (!empty($siva_page_alert)) {
  echo sivaEmitAlertScript($siva_page_alert['type'], $siva_page_alert['title'], $siva_page_alert['message']);
} ?>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@600;700&family=Public+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">

<style>
  .siva-pos-wrap {
    --bg-page: #eef2f7;
    --bg-card: #ffffff;
    --bg-panel: #ffffff;
    --text-main: #0f172a;
    --text-muted: #64748b;
    --border-line: #e2e8f0;
    --navy: #12427a;
    --navy-hover: #0d325e;
    --amber: #f39c12;
    --green: #27ae60;
    --green-hover: #1e9450;
    font-family: 'Public Sans', -apple-system, BlinkMacSystemFont, sans-serif;
    background-color: var(--bg-page);
    color: var(--text-main);
    min-height: calc(100vh - 102px);
    padding: 1.5rem 1.25rem 3rem;
  }

  body.siva-dark .siva-pos-wrap {
    --bg-page: #020617;
    --bg-card: #0f172a;
    --bg-panel: #0f172a;
    --text-main: #f8fafc;
    --text-muted: #94a3b8;
    --border-line: #1e293b;
  }

  body.siva-dark .siva-pos-client { color: #cbd5e1; }
  body.siva-dark .siva-panel,
  body.siva-dark .siva-prod-card { background: #0f172a; border-color: #1e293b; }
  body.siva-dark .siva-prod-price { color: #f8fafc; }
  body.siva-dark .siva-search-input { background: #020617; color: #f8fafc; border-color: #334155; }
  body.siva-dark .siva-search-btn { background: #1e293b; color: #cbd5e1; border-color: #334155; }
  body.siva-dark .siva-table th { background: #1e293b; color: #e2e8f0; }
  body.siva-dark .siva-table td { border-bottom-color: #1e293b; color: #f1f5f9; }
  body.siva-dark .siva-cell-input,
  body.siva-dark .siva-cell-select { background: #020617; color: #f8fafc; border-color: #334155; }
  body.siva-dark .siva-cell-locked { background: #1e293b !important; color: #cbd5e1 !important; border-color: #334155 !important; }

  .siva-pos-container {
    max-width: 1340px;
    margin: 0 auto;
  }

  .siva-pos-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1.25rem;
  }

  .siva-pos-title {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 1.55rem;
    font-weight: 700;
    margin: 0;
  }

  .siva-pos-client {
    font-size: 1.08rem;
    font-weight: 500;
    color: #475569;
  }

  /* 3 Cards Coloridos do Topo */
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
    width: 76px;
    min-height: 82px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .siva-metric-card.is-amber .siva-metric-icon { background: #d68910; }
  .siva-metric-card.is-green .siva-metric-icon { background: #1e8449; }
  .siva-metric-card.is-navy .siva-metric-icon  { background: #0d315c; }

  .siva-metric-body {
    padding: 0.9rem 1.2rem;
  }

  .siva-metric-label {
    font-size: 0.8rem;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    opacity: 0.95;
  }

  .siva-metric-value {
    font-family: 'JetBrains Mono', monospace;
    font-size: 1.5rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    margin-top: 0.22rem;
  }

  /* Container Principal com borda superior âmbar */
  .siva-main-box {
    background: var(--bg-card);
    border: 1px solid var(--border-line);
    border-top: 3px solid var(--amber);
    border-radius: 12px;
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
    padding: 1.35rem;
  }

  .siva-split-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 1.25rem;
  }

  @media (min-width: 1024px) {
    .siva-split-grid {
      grid-template-columns: 1fr 1fr;
    }
  }

  .siva-panel {
    border: 1px solid var(--border-line);
    border-radius: 10px;
    overflow: hidden;
    background: var(--bg-panel);
    display: flex;
    flex-direction: column;
  }

  .siva-panel-head {
    background: var(--navy);
    color: #ffffff;
    padding: 0.85rem 1.1rem;
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 0.98rem;
    font-weight: 700;
  }

  .siva-panel-body {
    padding: 1.1rem;
    flex: 1;
  }

  /* Pesquisa */
  .siva-search-group {
    display: flex;
    margin-bottom: 1rem;
  }

  .siva-search-input {
    flex: 1;
    height: 44px;
    padding: 0 0.95rem;
    border: 1px solid var(--border-line);
    border-right: none;
    border-radius: 8px 0 0 8px;
    font-size: 0.95rem;
    outline: none;
  }

  .siva-search-input:focus {
    border-color: var(--navy);
  }

  .siva-search-btn {
    width: 46px;
    height: 44px;
    border: 1px solid var(--border-line);
    border-radius: 0 8px 8px 0;
    background: #f8fafc;
    color: #475569;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0.95rem;
  }

  /* Cards de Produtos — Nomes e Preços maiores e em NEGRITO */
  .siva-products-grid {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0.85rem;
  }

  @media (min-width: 640px) {
    .siva-products-grid {
      grid-template-columns: repeat(3, 1fr);
    }
  }

  .siva-prod-card {
    border: 1px solid var(--border-line);
    border-radius: 9px;
    padding: 0.85rem;
    background: #ffffff;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }

  .siva-prod-name {
    font-weight: 700;
    font-size: 0.98rem;
    line-height: 1.3;
    color: var(--text-main);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .siva-prod-price {
    font-family: 'JetBrains Mono', monospace;
    font-weight: 700;
    font-size: 1.1rem;
    color: #0f172a;
    margin-top: 0.3rem;
  }

  .siva-prod-stock {
    font-size: 0.84rem;
    font-weight: 500;
    color: var(--text-muted);
    margin: 0.25rem 0 0.75rem;
  }

  .siva-btn-add {
    width: 100%;
    height: 38px;
    border: none;
    border-radius: 7px;
    background: var(--green);
    color: #ffffff;
    font-size: 0.88rem;
    font-weight: 700;
    cursor: pointer;
  }

  .siva-btn-add:hover {
    background: var(--green-hover);
  }

  /* Tabela Itens Selecionados */
  .siva-table-wrap {
    overflow-x: auto;
  }

  .siva-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.9rem;
  }

  .siva-table th {
    background: #f8fafc;
    color: #334155;
    font-size: 0.88rem;
    font-weight: 700;
    text-align: left;
    padding: 0.7rem 0.55rem;
    border-bottom: 1px solid var(--border-line);
    white-space: nowrap;
  }

  .siva-table td {
    padding: 0.65rem 0.55rem;
    border-bottom: 1px solid #f1f5f9;
    vertical-align: middle;
    font-size: 0.92rem;
  }

  .siva-table td .siva-item-name {
    font-weight: 700;
    font-size: 0.95rem;
  }

  .siva-btn-remove {
    width: 32px;
    height: 32px;
    border: none;
    border-radius: 6px;
    background: #ef4444;
    color: #ffffff;
    font-size: 1rem;
    font-weight: 700;
    cursor: pointer;
  }

  .siva-cell-input, .siva-cell-select {
    height: 36px;
    padding: 0 0.5rem;
    border: 1px solid var(--border-line);
    border-radius: 6px;
    font-size: 0.88rem;
    background: #f8fafc;
  }

  .siva-cell-input.price,
  .siva-cell-input.total {
    font-family: 'JetBrains Mono', monospace;
    font-weight: 700;
  }

  .siva-cell-locked {
    background: #e2e8f0 !important;
    color: #334155 !important;
    cursor: not-allowed !important;
    pointer-events: none !important;
    user-select: none !important;
    text-align: center;
  }

  .siva-pos-footer {
    margin-top: 1.35rem;
    padding-top: 1.1rem;
    border-top: 1px solid var(--border-line);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }

  .siva-total-label {
    font-size: 0.8rem;
    font-weight: 700;
    color: var(--text-muted);
    letter-spacing: 0.04em;
  }

  .siva-total-due {
    font-family: 'JetBrains Mono', monospace;
    font-size: 1.55rem;
    font-weight: 700;
    color: var(--text-main);
  }

  .siva-btn-process {
    height: 46px;
    padding: 0 2.1rem;
    border: none;
    border-radius: 8px;
    background: var(--navy);
    color: #ffffff;
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 0.98rem;
    font-weight: 700;
    cursor: pointer;
  }

  .siva-btn-process:hover {
    background: var(--navy-hover);
  }
</style>

<div class="content-wrapper siva-pos-wrap">
  <div class="siva-pos-container">
    <header class="siva-pos-header">
      <div class="siva-pos-title">
        <span><?php echo ($mid_int === 55) ? 'Caixa' : 'Mesa ' . htmlspecialchars($codemesa, ENT_QUOTES, 'UTF-8'); ?></span>
        <span class="siva-pos-client">Nome do cliente: <strong><?php echo $nome_cliente_db; ?></strong></span>
      </div>
      <a href="mesa.php" class="btn btn-default" style="font-size:0.88rem;font-weight:600;">Voltar às Mesas</a>
    </header>

    <section class="siva-metric-row">
      <div class="siva-metric-card is-amber">
        <div class="siva-metric-icon">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="19" y1="5" x2="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></svg>
        </div>
        <div class="siva-metric-body">
          <div class="siva-metric-label">IVA (16%)</div>
          <div class="siva-metric-value" id="header-iva">0.00 MT</div>
        </div>
      </div>

      <div class="siva-metric-card is-green">
        <div class="siva-metric-icon">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="10" x2="8.01" y2="10"/><line x1="12" y1="10" x2="12.01" y2="10"/><line x1="16" y1="10" x2="16.01" y2="10"/><line x1="8" y1="14" x2="8.01" y2="14"/><line x1="12" y1="14" x2="12.01" y2="14"/><line x1="16" y1="14" x2="16.01" y2="14"/></svg>
        </div>
        <div class="siva-metric-body">
          <div class="siva-metric-label">Subtotal</div>
          <div class="siva-metric-value" id="header-subtotal">0.00 MT</div>
        </div>
      </div>

      <div class="siva-metric-card is-navy">
        <div class="siva-metric-icon">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2"/></svg>
        </div>
        <div class="siva-metric-body">
          <div class="siva-metric-label">Total</div>
          <div class="siva-metric-value" id="header-total">0.00 MT</div>
        </div>
      </div>
    </section>

    <form action="" method="post" id="sivaOrderForm" class="siva-main-box">
      <input type="hidden" name="txt_mesa" value="<?php echo htmlspecialchars($codemesa, ENT_QUOTES, 'UTF-8'); ?>">
      <input type="hidden" name="txtcustomer" value="<?php echo htmlspecialchars($operador_raw, ENT_QUOTES, 'UTF-8'); ?>">
      <input type="hidden" name="txtmesa" value="1">
      <input type="hidden" name="txtiva" id="txtiva" value="0.00">
      <input type="hidden" name="txt_subtotal" id="txt_subtotal" value="0.00">
      <input type="hidden" name="txttotal" id="txttotal" value="0.00">

      <div class="siva-split-grid">
        <section class="siva-panel">
          <div class="siva-panel-head">Produtos Disponíveis</div>
          <div class="siva-panel-body">
            <div class="siva-search-group">
              <input type="text" id="product-search" class="siva-search-input" placeholder="Pesquisar produto por nome ou categoria...">
              <span class="siva-search-btn"><i class="fa fa-search"></i></span>
            </div>

            <div class="siva-products-grid">
              <?php foreach ($all_products as $idx => $product) {
                $page = (int)floor($idx / $products_per_page) + 1;
                $pid = (int)$product['pid'];
                $pname = htmlspecialchars($product['pname'], ENT_QUOTES, 'UTF-8');
                $price = (float)$product['saleprice'];
                $stock = (float)$product['pstock'];
                $cat = htmlspecialchars(isset($product['pcategory']) ? $product['pcategory'] : 'Sem Categoria', ENT_QUOTES, 'UTF-8');
                $iva = isset($product['iva']) ? (float)$product['iva'] : 0;
              ?>
                <div class="siva-prod-card product-item" data-page="<?php echo $page; ?>" <?php echo $page > 1 ? 'style="display:none;"' : ''; ?>
                  data-id="<?php echo $pid; ?>"
                  data-name="<?php echo $pname; ?>"
                  data-price="<?php echo $price; ?>"
                  data-stock="<?php echo $stock; ?>"
                  data-category="<?php echo $cat; ?>"
                  data-iva="<?php echo $iva; ?>">
                  <div>
                    <div class="siva-prod-name" title="<?php echo $pname; ?>"><?php echo $pname; ?></div>
                    <div class="siva-prod-price"><?php echo number_format($price, 2); ?> MT</div>
                    <div class="siva-prod-stock">Stock: <?php echo $stock; ?></div>
                  </div>
                  <button type="button" class="siva-btn-add btn-add-product">Add</button>
                </div>
              <?php } ?>
            </div>

            <?php if ($total_pages > 1) { ?>
              <div class="product-pagination" style="display:flex;align-items:center;justify-content:center;gap:0.75rem;margin-top:1.1rem;">
                <button type="button" class="btn btn-default btn-sm btn-prev" disabled>Anterior</button>
                <span style="font-size:0.88rem;font-weight:500;">Página <span class="current-page">1</span> de <?php echo $total_pages; ?></span>
                <button type="button" class="btn btn-default btn-sm btn-next">Próximo</button>
              </div>
            <?php } ?>
          </div>
        </section>

        <section class="siva-panel">
          <div class="siva-panel-head">Itens Selecionados</div>
          <div class="siva-panel-body siva-table-wrap">
            <table class="siva-table" id="producttable">
              <thead>
                <tr>
                  <th>Ação</th>
                  <th>Produto</th>
                  <th>Stock</th>
                  <th>Preço</th>
                  <th>Unidade</th>
                  <th>Qtd</th>
                  <th>Subtotal</th>
                </tr>
              </thead>
              <tbody></tbody>
            </table>
          </div>
        </section>
      </div>

      <footer class="siva-pos-footer">
        <div>
          <div class="siva-total-label">TOTAL A PAGAR</div>
          <div class="siva-total-due" id="footer-total">0.00 MT</div>
        </div>
        <button type="submit" name="btnsaveorder" class="siva-btn-process">Processar</button>
      </footer>
    </form>
  </div>
</div>

<script>
  $(document).ready(function () {
    var currentPage = 1;
    var totalPages = <?php echo $total_pages; ?>;

    function notify(type, title, message) {
      if (window.sivaAlert) {
        window.sivaAlert({ type: type, title: title, message: message });
      }
    }

    function changePage(page) {
      $('.product-item').hide();
      $('.product-item[data-page="' + page + '"]').show();
      $('.current-page').text(page);
      $('.btn-prev').prop('disabled', page === 1);
      $('.btn-next').prop('disabled', page === totalPages);
      currentPage = page;
    }

    $('.btn-prev').on('click', function () {
      if (currentPage > 1) changePage(currentPage - 1);
    });

    $('.btn-next').on('click', function () {
      if (currentPage < totalPages) changePage(currentPage + 1);
    });

    $('#product-search').on('input', function () {
      var q = $(this).val().toLowerCase().trim();
      if (!q) {
        changePage(1);
        return;
      }
      $('.product-item').each(function () {
        var name = String($(this).data('name')).toLowerCase();
        var cat = String($(this).data('category')).toLowerCase();
        $(this).toggle(name.indexOf(q) !== -1 || cat.indexOf(q) !== -1);
      });
    });

    function calculate() {
      var subtotal = 0;
      var iva = 0;
      $('#producttable tbody tr').each(function () {
        subtotal += parseFloat($(this).find('.total').val() || 0);
        iva += parseFloat($(this).find('.totaliva').val() || 0);
      });
      var netTotal = subtotal + iva;
      $('#txt_subtotal').val(subtotal.toFixed(2));
      $('#txtiva').val(iva.toFixed(2));
      $('#txttotal').val(netTotal.toFixed(2));
      $('#header-iva').text(iva.toFixed(2) + ' MT');
      $('#header-subtotal').text(subtotal.toFixed(2) + ' MT');
      $('#header-total').text(netTotal.toFixed(2) + ' MT');
      $('#footer-total').text(netTotal.toFixed(2) + ' MT');
    }

    function playBeep() {
      if (!window.SIVA_PREFS || !window.SIVA_PREFS.sound_feedback) return;
      try {
        var Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        var ctx = new Ctx();
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(660, ctx.currentTime);
        gain.gain.setValueAtTime(0.05, ctx.currentTime);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.08);
      } catch (e) {}
    }

    $(document).on('click', '.btn-add-product', function () {
      var card = $(this).closest('.product-item');
      var pid = card.data('id');
      var pname = card.data('name');
      var price = parseFloat(card.data('price'));
      var stock = parseFloat(card.data('stock'));
      var ivaRate = parseFloat(card.data('iva') || 0);
      var defUnit = (window.SIVA_PREFS && window.SIVA_PREFS.default_unit === 'kg') ? 'kg' : 'un';

      var found = false;
      $('#producttable tbody tr').each(function () {
        if ($(this).find('.productid').val() == pid) {
          var qtyInput = $(this).find('.qty');
          var nextQty = parseFloat(qtyInput.val()) + 1;
          if (nextQty <= stock) {
            qtyInput.val(nextQty).trigger('change');
            playBeep();
          } else {
            notify('warning', 'Limite de stock atingido', 'A quantidade máxima em stock para "' + pname + '" (' + stock + ') já foi atingida.');
          }
          found = true;
          return false;
        }
      });

      if (!found) {
        var lineIva = (price * ivaRate) / 100;
        var html = '<tr>' +
          '<td><button type="button" class="siva-btn-remove btnremove">&times;</button></td>' +
          '<td><span class="siva-item-name">' + pname + '</span><input type="hidden" name="productname[]" value="' + pname + '"><input type="hidden" class="productid" name="productid[]" value="' + pid + '"><input type="hidden" class="ivarate" value="' + ivaRate + '"></td>' +
          '<td><input type="number" class="siva-cell-input siva-cell-locked stock" name="stock[]" value="' + stock + '" readonly tabindex="-1" aria-readonly="true" style="width:62px;"></td>' +
          '<td><input type="text" class="siva-cell-input siva-cell-locked price" name="price[]" value="' + price.toFixed(2) + '" readonly tabindex="-1" aria-readonly="true" style="width:76px;"></td>' +
          '<td><select class="siva-cell-select unidade" name="unidade[]"><option value="un"' + (defUnit === 'un' ? ' selected' : '') + '>Unidade</option><option value="kg"' + (defUnit === 'kg' ? ' selected' : '') + '>Kg</option></select></td>' +
          '<td><input type="number" min="' + (defUnit === 'kg' ? '0.01' : '1') + '" step="' + (defUnit === 'kg' ? '0.01' : '1') + '" max="' + stock + '" class="siva-cell-input qty" name="qty[]" value="1" style="width:68px;"></td>' +
          '<td><input type="text" class="siva-cell-input siva-cell-locked total" name="total[]" value="' + price.toFixed(2) + '" readonly tabindex="-1" aria-readonly="true" style="width:82px;"><input type="hidden" class="totaliva" name="totaliva[]" value="' + lineIva.toFixed(2) + '"></td>' +
          '</tr>';
        $('#producttable tbody').append(html);
        calculate();
        playBeep();
      }
    });

    $(document).on('click', '.btnremove', function () {
      var btn = $(this);
      if (window.SIVA_PREFS && window.SIVA_PREFS.confirm_remove && !btn.data('armed')) {
        btn.data('armed', true).text('OK?').css('background', '#d97706');
        notify('info', 'Confirmar remoção', 'Clique novamente em OK? para remover o item selecionado.');
        setTimeout(function () {
          btn.data('armed', false).html('&times;').css('background', '#ef4444');
        }, 2500);
        return;
      }
      var itemNome = btn.closest('tr').find('.siva-item-name').text();
      btn.closest('tr').remove();
      calculate();
      notify('info', 'Item removido', '"' + itemNome + '" foi retirado do pedido.');
    });

    $(document).on('change', '.unidade', function () {
      var tr = $(this).closest('tr');
      var qty = tr.find('.qty');
      if ($(this).val() === 'kg') {
        qty.attr({ step: '0.01', min: '0.01' });
      } else {
        qty.attr({ step: '1', min: '1' });
        qty.val(Math.max(1, Math.round(parseFloat(qty.val() || 1))));
      }
      qty.trigger('change');
    });

    $(document).on('change keyup', '.qty', function () {
      var tr = $(this).closest('tr');
      var stock = parseFloat(tr.find('.stock').val());
      var pname = tr.find('.siva-item-name').text();
      var q = parseFloat($(this).val() || 0);
      if (q > stock) {
        notify('warning', 'Stock insuficiente', 'A quantidade solicitada para "' + pname + '" excede o disponível (' + stock + ').');
        q = 1;
        $(this).val(1);
      }
      var price = parseFloat(tr.find('.price').val());
      var ivaRate = parseFloat(tr.find('.ivarate').val() || 0);
      var lineTotal = q * price;
      tr.find('.total').val(lineTotal.toFixed(2));
      tr.find('.totaliva').val(((lineTotal * ivaRate) / 100).toFixed(2));
      calculate();
    });

    $('#sivaOrderForm').on('submit', function (e) {
      if ($('#producttable tbody tr').length === 0) {
        e.preventDefault();
        notify('warning', 'Pedido vazio', 'Adicione pelo menos um produto antes de processar o pedido.');
      }
    });
  });
</script>

<?php include_once 'footer.php'; ?>
