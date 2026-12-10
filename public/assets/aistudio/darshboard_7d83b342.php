<?php
//session_start();
include_once '../dbconnect.php';
include_once '../session.php';
include_once '../conexao.php';
error_reporting(1);

include_once 'header.php';

// 1. Consultas originais alinhadas com maphezu.sql
$select = $pdo->prepare("SELECT COUNT(username) AS u FROM tbl_user");
$select->execute();
$row = $select->fetch(PDO::FETCH_OBJ);
$total_user = $row ? (int)$row->u : 0;

$select = $pdo->prepare("SELECT COUNT(pid) AS p FROM tbl_product WHERE pstock = 0");
$select->execute();
$row = $select->fetch(PDO::FETCH_OBJ);
$stock_0 = $row ? (int)$row->p : 0;

$select = $pdo->prepare("SELECT COALESCE(SUM(purchaseprice * pstock), 0) AS compra FROM tbl_product");
$select->execute();
$row = $select->fetch(PDO::FETCH_OBJ);
$total_compras = $row ? (float)$row->compra : 0.0;

$select = $pdo->prepare("SELECT COALESCE(SUM(total), 0) AS t, COUNT(invoice_id) AS inv FROM tbl_invoice");
$select->execute();
$row = $select->fetch(PDO::FETCH_OBJ);
$total_order = $row ? (int)$row->inv : 0;
$net_total = $row ? (float)$row->t : 0.0;

$select = $pdo->prepare("SELECT COUNT(pname) AS p FROM tbl_product");
$select->execute();
$row = $select->fetch(PDO::FETCH_OBJ);
$total_produto = $row ? (int)$row->p : 0;

$select = $pdo->prepare("SELECT COALESCE(SUM(pstock), 0) AS p FROM tbl_product");
$select->execute();
$row = $select->fetch(PDO::FETCH_OBJ);
$total_stock = $row ? (int)$row->p : 0;

$select = $pdo->prepare("SELECT COALESCE(SUM(saleprice * pstock), 0) AS vendas FROM tbl_product");
$select->execute();
$row = $select->fetch(PDO::FETCH_OBJ);
$total_vendas = $row ? (float)$row->vendas : 0.0;

$select = $pdo->prepare("SELECT COUNT(id) AS devedores FROM tbl_devida WHERE estado = '0'");
$select->execute();
$row = $select->fetch(PDO::FETCH_OBJ);
$total_devedores = $row ? (int)$row->devedores : 0;

// 2. Gráfico de receita diária (mês atual com fallback para últimos dias registados)
$hoje = date('Y-m-d');
$chart_period_label = 'Mês Atual';
$select = $pdo->prepare("
  SELECT
    order_date,
    COALESCE(SUM(total), 0) AS total
  FROM tbl_invoice
  WHERE MONTH(order_date) = MONTH(:hoje)
    AND YEAR(order_date) = YEAR(:hoje)
  GROUP BY order_date
  ORDER BY order_date ASC
  LIMIT 30
");
$select->bindParam(':hoje', $hoje);
$select->execute();

$ttl = [];
$date = [];
$dateLabels = [];
while ($row = $select->fetch(PDO::FETCH_ASSOC)) {
  $ttl[] = (float)$row['total'];
  $date[] = $row['order_date'];
  $ts = strtotime($row['order_date']);
  $dateLabels[] = $ts ? date('d/m', $ts) : (string)$row['order_date'];
}

if (empty($date)) {
  $selectLast = $pdo->prepare("
    SELECT
      order_date,
      COALESCE(SUM(total), 0) AS total
    FROM tbl_invoice
    WHERE order_date IS NOT NULL
      AND order_date <> '0000-00-00'
    GROUP BY order_date
    ORDER BY order_date DESC
    LIMIT 15
  ");
  $selectLast->execute();
  $fallbackRows = array_reverse($selectLast->fetchAll(PDO::FETCH_ASSOC));
  foreach ($fallbackRows as $frow) {
    $ttl[] = (float)$frow['total'];
    $date[] = $frow['order_date'];
    $ts = strtotime($frow['order_date']);
    $dateLabels[] = $ts ? date('d/m', $ts) : (string)$frow['order_date'];
  }
  if (!empty($date)) {
    $chart_period_label = 'Últimos Dias Registados';
  }
}

$month_total = array_sum($ttl);
?>

<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&family=Public+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">

<style>
  .siva-adm-dash {
    --dash-bg: #ecf0f5;
    --dash-surface: #ffffff;
    --dash-subtle: #f8fafc;
    --dash-text: #0f172a;
    --dash-muted: #64748b;
    --dash-border: #dce3ec;
    font-family: 'Public Sans', -apple-system, BlinkMacSystemFont, sans-serif;
    background-color: var(--dash-bg);
    color: var(--dash-text);
    min-height: calc(100vh - 102px);
    padding: 1.15rem 1.25rem 2.75rem;
  }

  body.siva-dark .siva-adm-dash {
    --dash-bg: #020617;
    --dash-surface: #0f172a;
    --dash-subtle: #162033;
    --dash-text: #f8fafc;
    --dash-muted: #94a3b8;
    --dash-border: #1e293b;
  }

  .siva-adm-container {
    max-width: 1420px;
    margin: 0 auto;
  }

  /* Cabeçalho refinado mantendo estilo clássico + breadcrumb */
  .siva-adm-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin-bottom: 1.1rem;
    padding: 0.75rem 1rem;
    background: var(--dash-surface);
    border: 1px solid var(--dash-border);
    border-radius: 10px;
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
  }

  .siva-adm-header h1 {
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 1.38rem;
    font-weight: 800;
    margin: 0;
    color: var(--dash-text);
    display: flex;
    align-items: center;
    gap: 0.6rem;
  }

  .siva-adm-header h1 .siva-h1-badge {
    width: 34px;
    height: 34px;
    border-radius: 8px;
    background: linear-gradient(135deg, #0b264a, #12427a);
    color: #ffffff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0.95rem;
  }

  .siva-adm-breadcrumb {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    font-size: 0.82rem;
    color: var(--dash-muted);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .siva-adm-breadcrumb a {
    color: #0284c7;
    font-weight: 600;
    text-decoration: none;
  }
  body.siva-dark .siva-adm-breadcrumb a { color: #38bdf8; }

  /* 8 Cards Small-Box com cores vibrantes originais refinadas */
  .siva-smallbox-grid {
    display: grid;
    grid-template-columns: repeat(1, minmax(0, 1fr));
    gap: 0.95rem;
    margin-bottom: 1.1rem;
  }

  @media (min-width: 576px) {
    .siva-smallbox-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (min-width: 1080px) {
    .siva-smallbox-grid {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }

  .siva-small-box {
    position: relative;
    border-radius: 10px;
    overflow: hidden;
    color: #ffffff;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    box-shadow: 0 4px 12px rgba(15, 23, 42, 0.12);
    transition: transform 160ms ease, box-shadow 160ms ease;
  }

  .siva-small-box:hover {
    transform: translateY(-2px);
    box-shadow: 0 8px 20px rgba(15, 23, 42, 0.18);
  }

  .siva-small-box.is-blue   { background: linear-gradient(135deg, #0073b7 0%, #0284c7 100%); }
  .siva-small-box.is-red    { background: linear-gradient(135deg, #c0392b 0%, #e11d48 100%); }
  .siva-small-box.is-yellow { background: linear-gradient(135deg, #d97706 0%, #f59e0b 100%); }
  .siva-small-box.is-green  { background: linear-gradient(135deg, #008d4c 0%, #16a34a 100%); }
  .siva-small-box.is-orange { background: linear-gradient(135deg, #d35400 0%, #f39c12 100%); }
  .siva-small-box.is-teal   { background: linear-gradient(135deg, #0f766e 0%, #14b8a6 100%); }
  .siva-small-box.is-emerald{ background: linear-gradient(135deg, #15803d 0%, #22c55e 100%); }
  .siva-small-box.is-crimson{ background: linear-gradient(135deg, #b91c1c 0%, #ef4444 100%); }

  .siva-sb-inner {
    position: relative;
    z-index: 2;
    padding: 0.9rem 1rem 0.75rem;
    padding-right: 4rem;
  }

  .siva-sb-inner h3 {
    font-family: 'JetBrains Mono', monospace;
    font-size: 1.55rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    margin: 0 0 0.2rem;
    color: #ffffff;
    line-height: 1.2;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  body[data-siva-scale="large"] .siva-sb-inner h3 {
    font-size: 1.72rem;
  }

  .siva-sb-inner p {
    margin: 0;
    font-size: 0.88rem;
    font-weight: 600;
    color: rgba(255, 255, 255, 0.94);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .siva-sb-icon {
    position: absolute;
    top: 10px;
    right: 14px;
    z-index: 1;
    font-size: 3.1rem;
    color: rgba(0, 0, 0, 0.16);
    line-height: 1;
    transition: transform 200ms ease;
    pointer-events: none;
  }

  .siva-small-box:hover .siva-sb-icon {
    transform: scale(1.08);
  }

  .siva-sb-footer {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
    padding: 0.42rem 0.75rem;
    background: rgba(0, 0, 0, 0.14);
    color: rgba(255, 255, 255, 0.94) !important;
    font-size: 0.8rem;
    font-weight: 600;
    text-decoration: none !important;
    transition: background-color 140ms ease;
  }

  .siva-sb-footer:hover {
    background: rgba(0, 0, 0, 0.24);
    color: #ffffff !important;
  }

  /* Box padrão refinado (Gráfico compacto + Tabelas) */
  .siva-box {
    background: var(--dash-surface);
    border: 1px solid var(--dash-border);
    border-top: 3px solid #00c0ef;
    border-radius: 10px;
    box-shadow: 0 1px 4px rgba(15, 23, 42, 0.05);
    overflow: hidden;
  }

  .siva-box.is-navy-top {
    border-top-color: #12427a;
  }

  .siva-box-header {
    padding: 0.65rem 1rem;
    border-bottom: 1px solid var(--dash-border);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.65rem;
  }

  .siva-box-title {
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 0.98rem;
    font-weight: 700;
    margin: 0;
    color: var(--dash-text);
    display: flex;
    align-items: center;
    gap: 0.45rem;
  }

  .siva-box-title i {
    color: #0284c7;
  }

  .siva-chart-meta {
    display: inline-flex;
    align-items: center;
    gap: 0.65rem;
    flex-wrap: wrap;
  }

  .siva-chart-total {
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.82rem;
    font-weight: 700;
    color: #16a34a;
    background: rgba(22, 163, 74, 0.1);
    padding: 3px 9px;
    border-radius: 6px;
  }
  body.siva-dark .siva-chart-total {
    color: #4ade80;
    background: rgba(74, 222, 128, 0.14);
  }

  .siva-seg-group {
    display: inline-flex;
    padding: 2px;
    border-radius: 6px;
    background: var(--dash-subtle);
    border: 1px solid var(--dash-border);
  }

  .siva-seg-btn {
    border: none;
    background: transparent;
    color: var(--dash-muted);
    font-size: 0.76rem;
    font-weight: 600;
    padding: 3px 9px;
    border-radius: 4px;
    cursor: pointer;
  }

  .siva-seg-btn.is-active {
    background: #12427a;
    color: #ffffff;
  }

  /* Gráfico compacto — altura reduzida para não ocupar muita área */
  .siva-chart-section {
    margin-bottom: 1.1rem;
  }

  .siva-chart-body {
    padding: 0.75rem 1rem 0.8rem;
  }

  .siva-chart-canvas-wrap {
    position: relative;
    height: 170px;
    width: 100%;
  }

  /* Grelha 2 colunas para Tabelas */
  .siva-tables-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 1.05rem;
  }

  @media (min-width: 992px) {
    .siva-tables-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .siva-table-body {
    padding: 0.85rem 1rem 1rem;
    overflow-x: auto;
  }

  .siva-dash-table {
    width: 100% !important;
    border-collapse: collapse;
    font-size: 0.87rem;
  }

  .siva-dash-table thead th {
    background: var(--dash-subtle);
    color: var(--dash-muted);
    font-weight: 700;
    font-size: 0.78rem;
    text-transform: uppercase;
    padding: 0.62rem 0.65rem;
    border-bottom: 1px solid var(--dash-border) !important;
    white-space: nowrap;
  }

  .siva-dash-table tbody td {
    padding: 0.58rem 0.65rem;
    border-bottom: 1px solid var(--dash-border);
    color: var(--dash-text);
    vertical-align: middle;
  }

  .siva-dash-table tbody tr:nth-of-type(odd) {
    background-color: rgba(148, 163, 184, 0.04);
  }

  .siva-dash-table tbody tr:hover {
    background-color: rgba(2, 132, 199, 0.06);
  }

  .siva-num {
    font-family: 'JetBrains Mono', monospace;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .siva-pill-info {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 5px;
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.78rem;
    font-weight: 700;
    background: #00c0ef;
    color: #ffffff;
  }

  .siva-pill-success {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 5px;
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.78rem;
    font-weight: 700;
    background: #00a65a;
    color: #ffffff;
    white-space: nowrap;
  }

  .siva-pill-danger {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 5px;
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.78rem;
    font-weight: 700;
    background: #dd4b39;
    color: #ffffff;
    white-space: nowrap;
  }

  .siva-inv-link {
    font-family: 'JetBrains Mono', monospace;
    font-weight: 700;
    color: #0284c7;
    text-decoration: none !important;
  }
  .siva-inv-link:hover { text-decoration: underline !important; }
  body.siva-dark .siva-inv-link { color: #38bdf8; }

  /* DataTables Light/Dark */
  .siva-adm-dash .dataTables_wrapper .dataTables_filter input,
  .siva-adm-dash .dataTables_wrapper .dataTables_length select {
    background: var(--dash-subtle);
    color: var(--dash-text);
    border: 1px solid var(--dash-border);
    border-radius: 6px;
    padding: 3px 8px;
    font-size: 0.82rem;
  }

  .siva-adm-dash .dataTables_wrapper .dataTables_info,
  .siva-adm-dash .dataTables_wrapper .dataTables_length,
  .siva-adm-dash .dataTables_wrapper .dataTables_filter {
    color: var(--dash-muted);
    font-size: 0.8rem;
  }

  .siva-adm-dash .pagination > li > a,
  .siva-adm-dash .pagination > li > span {
    background: var(--dash-surface);
    border-color: var(--dash-border);
    color: var(--dash-text);
  }

  .siva-adm-dash .pagination > .active > a,
  .siva-adm-dash .pagination > .active > span {
    background: #12427a;
    border-color: #12427a;
    color: #ffffff;
  }
</style>

<div class="content-wrapper siva-adm-dash">
  <div class="siva-adm-container">
    <!-- Cabeçalho -->
    <section class="siva-adm-header">
      <h1>
        <span class="siva-h1-badge"><i class="fa fa-tachometer" aria-hidden="true"></i></span>
        <span>Painel de Administrador</span>
      </h1>
      <ol class="siva-adm-breadcrumb">
        <li><a href="darshboard"><i class="fa fa-dashboard" aria-hidden="true"></i> Início</a></li>
        <li aria-hidden="true">/</li>
        <li>Dashboard</li>
      </ol>
    </section>

    <!-- 8 Cards Small-Box com as cores e ligações originais -->
    <section class="siva-smallbox-grid" aria-label="Indicadores principais">
      <!-- 1. Usuários existentes -->
      <div class="siva-small-box is-blue">
        <div class="siva-sb-inner">
          <h3><?php echo number_format($total_user); ?></h3>
          <p>Usuários existentes</p>
        </div>
        <div class="siva-sb-icon"><i class="ion ion-person-add"></i></div>
        <a href="registration.php" class="siva-sb-footer">Detalhes <i class="fa fa-arrow-circle-right" aria-hidden="true"></i></a>
      </div>

      <!-- 2. Producto com Stock 0 -->
      <div class="siva-small-box is-red">
        <div class="siva-sb-inner">
          <h3><?php echo number_format($stock_0); ?></h3>
          <p>Producto com Stock 0</p>
        </div>
        <div class="siva-sb-icon"><i class="ion ion-stats-bars"></i></div>
        <a href="ListStock0.php" class="siva-sb-footer">Detalhes <i class="fa fa-arrow-circle-right" aria-hidden="true"></i></a>
      </div>

      <!-- 3. Total de compras -->
      <div class="siva-small-box is-yellow">
        <div class="siva-sb-inner">
          <h3><?php echo number_format($total_compras, 2); ?> MT</h3>
          <p>Total de compras</p>
        </div>
        <div class="siva-sb-icon"><i class="fa fa-shopping-bag"></i></div>
        <a href="productlist.php" class="siva-sb-footer">Detalhes <i class="fa fa-arrow-circle-right" aria-hidden="true"></i></a>
      </div>

      <!-- 4. Total vendido -->
      <div class="siva-small-box is-green">
        <div class="siva-sb-inner">
          <h3><?php echo number_format($net_total, 2); ?> MT</h3>
          <p>Total vendido (<?php echo number_format($total_order); ?>)</p>
        </div>
        <div class="siva-sb-icon"><i class="ion ion-cash"></i></div>
        <a href="diariovendas" class="siva-sb-footer">Detalhes <i class="fa fa-arrow-circle-right" aria-hidden="true"></i></a>
      </div>

      <!-- 5. Listagem de Produtos -->
      <div class="siva-small-box is-orange">
        <div class="siva-sb-inner">
          <h3><?php echo number_format($total_produto); ?></h3>
          <p>Listagem de Produtos</p>
        </div>
        <div class="siva-sb-icon"><i class="fa fa-cubes"></i></div>
        <a href="productlist.php" class="siva-sb-footer">Detalhes <i class="fa fa-arrow-circle-right" aria-hidden="true"></i></a>
      </div>

      <!-- 6. Stock Geral -->
      <div class="siva-small-box is-teal">
        <div class="siva-sb-inner">
          <h3><?php echo number_format($total_stock); ?></h3>
          <p>Stock Geral</p>
        </div>
        <div class="siva-sb-icon"><i class="ion ion-pie-graph"></i></div>
        <a href="actualiza_stock.php" class="siva-sb-footer">Detalhes <i class="fa fa-arrow-circle-right" aria-hidden="true"></i></a>
      </div>

      <!-- 7. Total de vendas -->
      <div class="siva-small-box is-emerald">
        <div class="siva-sb-inner">
          <h3><?php echo number_format($total_vendas, 2); ?> MT</h3>
          <p>Total de vendas</p>
        </div>
        <div class="siva-sb-icon"><i class="fa fa-line-chart"></i></div>
        <a href="lucro.php" class="siva-sb-footer">Detalhes <i class="fa fa-arrow-circle-right" aria-hidden="true"></i></a>
      </div>

      <!-- 8. Devedores -->
      <div class="siva-small-box is-crimson">
        <div class="siva-sb-inner">
          <h3><?php echo number_format($total_devedores); ?></h3>
          <p>Devedores</p>
        </div>
        <div class="siva-sb-icon"><i class="fa fa-user-times"></i></div>
        <a href="devedoreslist.php" class="siva-sb-footer">Detalhes <i class="fa fa-arrow-circle-right" aria-hidden="true"></i></a>
      </div>
    </section>

    <!-- Gráfico Compacto (Earning By Date) -->
    <section class="siva-box siva-chart-section" aria-label="Receita por Data">
      <div class="siva-box-header">
        <h3 class="siva-box-title">
          <i class="fa fa-bar-chart" aria-hidden="true"></i>
          <span>Receita por Data (<?php echo htmlspecialchars($chart_period_label, ENT_QUOTES, 'UTF-8'); ?>)</span>
        </h3>
        <div class="siva-chart-meta">
          <span class="siva-chart-total">Total: <?php echo number_format($month_total, 2); ?> MT</span>
          <div class="siva-seg-group" role="group" aria-label="Estilo do gráfico">
            <button type="button" class="siva-seg-btn is-active" data-chart-type="peaks">Picos</button>
            <button type="button" class="siva-seg-btn" data-chart-type="pie">Pizza</button>
          </div>
        </div>
      </div>

      <div class="siva-chart-body">
        <div class="chart siva-chart-canvas-wrap" style="position:relative;height:175px;width:100%;">
          <canvas id="earningbydate" height="175" style="width:100%;height:175px;display:block;"></canvas>
        </div>
        <?php if (empty($date)) { ?>
          <div style="text-align:center;margin-top:6px;color:var(--dash-muted);font-size:0.82rem;">
            Sem vendas registadas na tabela de faturas para exibir no gráfico.
          </div>
        <?php } ?>
      </div>
    </section>

    <!-- 2 Tabelas lado a lado (Best Selling Product + Recent Orders) -->
    <section class="siva-tables-grid" aria-label="Listagens analíticas">
      <!-- Best Selling Product -->
      <div class="siva-box is-navy-top">
        <div class="siva-box-header">
          <h3 class="siva-box-title">
            <i class="fa fa-star" aria-hidden="true"></i>
            <span>Produtos Mais Vendidos</span>
          </h3>
        </div>
        <div class="siva-table-body">
          <table id="bestsellingproductlist" class="table siva-dash-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Produto</th>
                <th class="text-center">Qtd</th>
                <th class="text-right">Preço</th>
                <th class="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              <?php
              $select = $pdo->prepare("
                SELECT
                  product_id,
                  MAX(product_name) AS product_name,
                  MAX(price) AS price,
                  COALESCE(SUM(qty), 0) AS q,
                  COALESCE(SUM(qty * price), 0) AS total
                FROM tbl_invoice_details
                GROUP BY product_id
                ORDER BY SUM(qty) DESC
                LIMIT 15
              ");
              $select->execute();

              while ($row = $select->fetch(PDO::FETCH_OBJ)) {
                $pid_fmt = str_pad((string)(int)$row->product_id, 5, '0', STR_PAD_LEFT);
              ?>
                <tr>
                  <td class="siva-num"><?php echo htmlspecialchars($pid_fmt, ENT_QUOTES, 'UTF-8'); ?></td>
                  <td style="font-weight:600;"><?php echo htmlspecialchars((string)$row->product_name, ENT_QUOTES, 'UTF-8'); ?></td>
                  <td class="text-center"><span class="siva-pill-info"><?php echo number_format((float)$row->q); ?></span></td>
                  <td class="text-right"><span class="siva-pill-success"><?php echo number_format((float)$row->price, 2); ?> MT</span></td>
                  <td class="text-right"><span class="siva-pill-danger"><?php echo number_format((float)$row->total, 2); ?> MT</span></td>
                </tr>
              <?php } ?>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Recent Orders -->
      <div class="siva-box is-navy-top">
        <div class="siva-box-header">
          <h3 class="siva-box-title">
            <i class="fa fa-clock-o" aria-hidden="true"></i>
            <span>Pedidos Recentes</span>
          </h3>
        </div>
        <div class="siva-table-body">
          <table id="orderlisttable" class="table siva-dash-table">
            <thead>
              <tr>
                <th>Fatura</th>
                <th>Usuário</th>
                <th>Data</th>
                <th class="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              <?php
              $select = $pdo->prepare("SELECT invoice_id, customer_name, order_date, total FROM tbl_invoice ORDER BY invoice_id DESC LIMIT 15");
              $select->execute();

              while ($row = $select->fetch(PDO::FETCH_OBJ)) {
                $inv_id = (int)$row->invoice_id;
                $inv_fmt = '#' . str_pad((string)$inv_id, 5, '0', STR_PAD_LEFT);
                $ts_ord = strtotime((string)$row->order_date);
                $date_fmt = $ts_ord ? date('d/m/Y', $ts_ord) : (string)$row->order_date;
              ?>
                <tr>
                  <td>
                    <a href="editorder.php?id=<?php echo $inv_id; ?>" class="siva-inv-link"><?php echo htmlspecialchars($inv_fmt, ENT_QUOTES, 'UTF-8'); ?></a>
                  </td>
                  <td style="font-weight:600;"><?php echo htmlspecialchars((string)$row->customer_name, ENT_QUOTES, 'UTF-8'); ?></td>
                  <td class="siva-num"><?php echo htmlspecialchars($date_fmt, ENT_QUOTES, 'UTF-8'); ?></td>
                  <td class="text-right"><span class="siva-pill-danger"><?php echo number_format((float)$row->total, 2); ?> MT</span></td>
                </tr>
              <?php } ?>
            </tbody>
          </table>
        </div>
      </div>
    </section>
  </div>
</div>

<script>
  (function () {
    var labels = <?php echo json_encode(array_values($dateLabels), JSON_UNESCAPED_UNICODE); ?> || [];
    var values = <?php echo json_encode(array_values($ttl)); ?> || [];
    var chartInstance = null;
    var activeChartType = 'peaks';

    var PIE_PALETTE = [
      '#12427a', '#0284c7', '#16a34a', '#d97706',
      '#e11d48', '#7c3aed', '#0d9488', '#4f46e5'
    ];

    function getThemePalette() {
      var dark = document.body.classList.contains('siva-dark');
      return {
        surface: dark ? '#0f172a' : '#ffffff',
        text: dark ? '#cbd5e1' : '#475569',
        grid: dark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.07)',
        peakLine: dark ? '#38bdf8' : '#0284c7',
        peakGradTop: dark ? 'rgba(56, 189, 248, 0.42)' : 'rgba(2, 132, 199, 0.36)',
        peakGradBottom: dark ? 'rgba(56, 189, 248, 0.02)' : 'rgba(2, 132, 199, 0.02)',
        pointBg: dark ? '#0f172a' : '#ffffff',
        tooltipBg: dark ? '#1e293b' : '#0b264a'
      };
    }

    function buildPieDataset() {
      if (!labels.length) {
        return { labels: ['Sem registo'], values: [1], colors: ['#94a3b8'], empty: true };
      }
      if (labels.length <= 8) {
        return {
          labels: labels.slice(),
          values: values.slice(),
          colors: labels.map(function (_, idx) { return PIE_PALETTE[idx % PIE_PALETTE.length]; }),
          empty: false
        };
      }
      var pairs = labels.map(function (lbl, idx) {
        return { label: lbl, value: Number(values[idx] || 0) };
      }).sort(function (a, b) { return b.value - a.value; });

      var top = pairs.slice(0, 7);
      var restSum = pairs.slice(7).reduce(function (acc, p) { return acc + p.value; }, 0);
      if (restSum > 0) top.push({ label: 'Outros', value: restSum });

      return {
        labels: top.map(function (p) { return p.label; }),
        values: top.map(function (p) { return p.value; }),
        colors: top.map(function (_, idx) { return PIE_PALETTE[idx % PIE_PALETTE.length]; }),
        empty: false
      };
    }

    function drawCanvasFallback(canvas, type, pal) {
      if (!canvas || !canvas.getContext) return;
      var wrap = canvas.parentElement;
      var w = (wrap && wrap.clientWidth) ? wrap.clientWidth : 640;
      var h = 175;
      canvas.width = w;
      canvas.height = h;
      var ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, w, h);

      if (type === 'pie') {
        var pieData = buildPieDataset();
        var totalSum = pieData.values.reduce(function (a, b) { return a + b; }, 0) || 1;
        var radius = Math.min(h * 0.41, 68);
        var cx = Math.min(w * 0.28, 140);
        var cy = h / 2;
        var angle = -Math.PI / 2;

        for (var s = 0; s < pieData.values.length; s++) {
          var sliceAngle = (pieData.values[s] / totalSum) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.arc(cx, cy, radius, angle, angle + sliceAngle);
          ctx.closePath();
          ctx.fillStyle = pieData.colors[s];
          ctx.fill();
          ctx.lineWidth = 2;
          ctx.strokeStyle = pal.surface;
          ctx.stroke();
          angle += sliceAngle;
        }

        ctx.beginPath();
        ctx.arc(cx, cy, radius * 0.52, 0, Math.PI * 2);
        ctx.fillStyle = pal.surface;
        ctx.fill();

        var legX = cx + radius + 28;
        ctx.font = '11px monospace';
        ctx.textAlign = 'left';
        for (var l = 0; l < Math.min(pieData.labels.length, 6); l++) {
          var ly = 24 + l * 22;
          ctx.fillStyle = pieData.colors[l];
          ctx.fillRect(legX, ly - 8, 10, 10);
          ctx.fillStyle = pal.text;
          var pct = pieData.empty ? '0%' : Math.round((pieData.values[l] / totalSum) * 100) + '%';
          ctx.fillText(pieData.labels[l] + ' (' + pct + ')', legX + 16, ly);
        }
        return;
      }

      var padL = 56, padR = 18, padT = 18, padB = 26;
      var plotW = Math.max(w - padL - padR, 40);
      var plotH = Math.max(h - padT - padB, 30);

      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      for (var g = 0; g <= 3; g++) {
        var gy = padT + (plotH / 3) * g;
        ctx.beginPath();
        ctx.moveTo(padL, gy);
        ctx.lineTo(w - padR, gy);
        ctx.stroke();
      }

      if (!labels.length) {
        ctx.fillStyle = pal.text;
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('0.00 MT', w / 2, h / 2);
        return;
      }

      var maxVal = Math.max.apply(null, values.concat([1]));
      ctx.fillStyle = pal.text;
      ctx.font = '11px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(Math.round(maxVal).toLocaleString('en-US'), padL - 6, padT + 8);
      ctx.fillText('0', padL - 6, padT + plotH);

      var step = plotW / Math.max(labels.length - 1, 1);
      var pts = values.map(function (val, i) {
        return {
          x: labels.length === 1 ? padL + plotW / 2 : padL + step * i,
          y: padT + plotH - (val / maxVal) * plotH
        };
      });

      var grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
      grad.addColorStop(0, pal.peakGradTop);
      grad.addColorStop(1, pal.peakGradBottom);

      ctx.beginPath();
      ctx.moveTo(pts[0].x, padT + plotH);
      for (var p = 0; p < pts.length; p++) {
        ctx.lineTo(pts[p].x, pts[p].y);
      }
      ctx.lineTo(pts[pts.length - 1].x, padT + plotH);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      for (var p2 = 0; p2 < pts.length; p2++) {
        if (p2 === 0) ctx.moveTo(pts[p2].x, pts[p2].y);
        else ctx.lineTo(pts[p2].x, pts[p2].y);
      }
      ctx.strokeStyle = pal.peakLine;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      for (var k = 0; k < pts.length; k++) {
        ctx.beginPath();
        ctx.arc(pts[k].x, pts[k].y, 4, 0, Math.PI * 2);
        ctx.fillStyle = pal.pointBg;
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = pal.peakLine;
        ctx.stroke();

        ctx.fillStyle = pal.text;
        ctx.font = '10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(String(labels[k]), pts[k].x, h - 8);
      }
    }

    function renderEarningChart(type) {
      var canvas = document.getElementById('earningbydate');
      if (!canvas) return;
      var pal = getThemePalette();

      if (typeof Chart === 'undefined') {
        drawCanvasFallback(canvas, type, pal);
        return;
      }

      try {
        var ctx = canvas.getContext('2d');
        if (chartInstance) {
          chartInstance.destroy();
        }

        if (type === 'pie') {
          var pieData = buildPieDataset();
          chartInstance = new Chart(ctx, {
            type: 'doughnut',
            data: {
              labels: pieData.labels,
              datasets: [{
                data: pieData.values,
                backgroundColor: pieData.colors,
                borderColor: pal.surface,
                borderWidth: 2,
                hoverBorderWidth: 3
              }]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              cutoutPercentage: 54,
              legend: {
                display: true,
                position: 'right',
                labels: {
                  boxWidth: 11,
                  padding: 10,
                  fontColor: pal.text,
                  fontFamily: 'JetBrains Mono, monospace',
                  fontSize: 11
                }
              },
              tooltips: {
                backgroundColor: pal.tooltipBg,
                callbacks: {
                  label: function (tooltipItem, data) {
                    if (pieData.empty) return ' Sem vendas registadas';
                    var lbl = data.labels[tooltipItem.index] || '';
                    var val = Number(data.datasets[0].data[tooltipItem.index] || 0);
                    return ' ' + lbl + ': ' + val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' MT';
                  }
                }
              }
            }
          });
          return;
        }

        var grad = ctx.createLinearGradient(0, 0, 0, 175);
        grad.addColorStop(0, pal.peakGradTop);
        grad.addColorStop(1, pal.peakGradBottom);

        chartInstance = new Chart(ctx, {
          type: 'line',
          data: {
            labels: labels.length ? labels : ['Sem registo'],
            datasets: [{
              label: 'Total Receita (MT)',
              backgroundColor: grad,
              borderColor: pal.peakLine,
              borderWidth: 2.6,
              lineTension: 0.34,
              pointBackgroundColor: pal.pointBg,
              pointBorderColor: pal.peakLine,
              pointBorderWidth: 2.2,
              pointRadius: 4,
              pointHoverRadius: 6,
              fill: true,
              data: values.length ? values : [0]
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            legend: { display: false },
            tooltips: {
              backgroundColor: pal.tooltipBg,
              callbacks: {
                label: function (tooltipItem) {
                  var val = Number(tooltipItem.yLabel || 0);
                  return ' ' + val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' MT';
                }
              }
            },
            scales: {
              xAxes: [{
                gridLines: { display: false },
                ticks: {
                  fontColor: pal.text,
                  fontFamily: 'JetBrains Mono, monospace',
                  fontSize: 10.5
                }
              }],
              yAxes: [{
                gridLines: { color: pal.grid, zeroLineColor: pal.grid },
                ticks: {
                  beginAtZero: true,
                  maxTicksLimit: 5,
                  fontColor: pal.text,
                  fontFamily: 'JetBrains Mono, monospace',
                  fontSize: 10.5,
                  callback: function (value) {
                    return Number(value).toLocaleString('en-US') + ' MT';
                  }
                }
              }]
            }
          }
        });
      } catch (err) {
        drawCanvasFallback(canvas, type, pal);
      }
    }

    function initDashboardWidgets() {
      renderEarningChart(activeChartType);

      var segButtons = document.querySelectorAll('.siva-seg-btn[data-chart-type]');
      for (var i = 0; i < segButtons.length; i++) {
        segButtons[i].addEventListener('click', function () {
          activeChartType = this.getAttribute('data-chart-type') || 'peaks';
          for (var j = 0; j < segButtons.length; j++) {
            segButtons[j].classList.remove('is-active');
          }
          this.classList.add('is-active');
          renderEarningChart(activeChartType);
        });
      }

      if (typeof MutationObserver !== 'undefined') {
        var observer = new MutationObserver(function (mutations) {
          for (var m = 0; m < mutations.length; m++) {
            if (mutations[m].attributeName === 'class') {
              renderEarningChart(activeChartType);
              break;
            }
          }
        });
        observer.observe(document.body, { attributes: true });
      }

      if (window.jQuery && window.jQuery.fn && window.jQuery.fn.DataTable) {
        var dtLang = {
          search: 'Pesquisar:',
          lengthMenu: 'Mostrar _MENU_',
          info: '_START_–_END_ de _TOTAL_',
          infoEmpty: 'Sem registos',
          zeroRecords: 'Nenhum registo encontrado',
          paginate: { previous: 'Anterior', next: 'Seguinte' }
        };

        window.jQuery(function ($) {
          if (!$.fn.DataTable.isDataTable('#bestsellingproductlist')) {
            $('#bestsellingproductlist').DataTable({
              pageLength: 6,
              lengthChange: false,
              order: [[2, 'desc']],
              language: dtLang
            });
          }
          if (!$.fn.DataTable.isDataTable('#orderlisttable')) {
            $('#orderlisttable').DataTable({
              pageLength: 6,
              lengthChange: false,
              order: [[0, 'desc']],
              language: dtLang
            });
          }
        });
      }
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initDashboardWidgets);
    } else {
      initDashboardWidgets();
    }
    window.addEventListener('load', function () {
      if (!chartInstance) {
        renderEarningChart(activeChartType);
      }
    });
  })();
</script>

<?php
include_once 'footer.php';
?>
