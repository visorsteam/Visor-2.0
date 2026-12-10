<?php
include_once '../dbconnect.php';
include_once "../session.php";
include_once '../conexao.php';
error_reporting(0);
include_once'header.php';

$date_1 = isset($_POST['date_1']) ? $_POST['date_1'] : date('Y-m-01');
$date_2 = isset($_POST['date_2']) ? $_POST['date_2'] : date('Y-m-t');

// 1. RECEITAS
$stmtReceitas = $pdo->prepare("SELECT SUM(subtotal) as total, COUNT(invoice_id) as qtd FROM tbl_invoice WHERE order_date BETWEEN :fromdate AND :todate");
$stmtReceitas->execute([':fromdate' => $date_1, ':todate' => $date_2]);
$rowRec = $stmtReceitas->fetch(PDO::FETCH_OBJ);
$total_receitas = (float)($rowRec->total ?? 0);
$qtd_vendas = $rowRec->qtd ?? 0;

// 2. CMV
$stmtCmv = $pdo->prepare("SELECT SUM(p.purchaseprice * t.qty) as cmv FROM tbl_invoice_details t INNER JOIN tbl_product p ON p.pid = t.product_id WHERE t.order_date BETWEEN :fromdate AND :todate");
$stmtCmv->execute([':fromdate' => $date_1, ':todate' => $date_2]);
$cmv = (float)($stmtCmv->fetch(PDO::FETCH_OBJ)->cmv ?? 0);

// 3. LUCRO BRUTO
$lucro_bruto = $total_receitas - $cmv;

// 4. DESPESAS PAGAS
$stmtDesp = $pdo->prepare("SELECT SUM(amount) as total FROM expenses WHERE payment_date BETWEEN :fromdate AND :todate AND paid = 1");
$stmtDesp->execute([':fromdate' => $date_1, ':todate' => $date_2]);
$total_despesas = (float)($stmtDesp->fetch(PDO::FETCH_OBJ)->total ?? 0);

// 5. MARGEM
$margem_liquida = $lucro_bruto - $total_despesas;
$margem_class = $margem_liquida >= 0 ? 'text-success' : 'text-danger';

// Buscar despesas para a tabela
$stmtDet = $pdo->prepare("SELECT e.payment_date, e.title, c.name as categoria, e.amount 
                          FROM expenses e 
                          LEFT JOIN expense_categories c ON c.id = e.category_id 
                          WHERE e.payment_date BETWEEN :fromdate AND :todate AND e.paid = 1 
                          ORDER BY e.payment_date DESC");
$stmtDet->execute([':fromdate' => $date_1, ':todate' => $date_2]);
$despesas = $stmtDet->fetchAll(PDO::FETCH_OBJ);
?>
<div class="content-wrapper">
  <section class="content-header">
    <h1>Relatorio Financeiro <i class="fa fa-bar-chart"></i> <small>Periodo: <?= $date_1 ?> a <?= $date_2 ?></small></h1>
  </section>

  <section class="content container-fluid">
    <div class="box box-warning">
      <form action="" method="post">
        <div class="box-body">                  
          <div class="row">            
            <div class="col-md-5">            
              <div class="input-group">
                <div class="input-group-addon"><i class="fa fa-calendar"></i></div>
                <input type="date" class="form-control" name="date_1" value="<?= $date_1 ?>">
              </div>           
            </div> 
            <div class="col-md-5">            
              <div class="input-group">
                <div class="input-group-addon"><i class="fa fa-calendar"></i></div>
                <input type="date" class="form-control" name="date_2" value="<?= $date_2 ?>">
              </div>           
            </div>      
            <div class="col-md-2">
              <input type="submit" name="btndatefilter" value="Buscar" class="btn btn-success btn-block">
            </div>                           
          </div>  
          <br>

          <!-- RESUMO -->
          <div class="row">
            <div class="col-md-3 col-sm-6 col-xs-12">
              <div class="info-box bg-green">
                <span class="info-box-icon"><i class="fa fa-shopping-cart"></i></span>
                <div class="info-box-content">
                  <span class="info-box-text">Receitas/Vendas</span>
                  <span class="info-box-number"><?= number_format($total_receitas,2) ?> MT</span>
                  <span><?= $qtd_vendas ?> Facturas</span>
                </div>
              </div>
            </div>
            <div class="col-md-3 col-sm-6 col-xs-12">
              <div class="info-box bg-blue">
                <span class="info-box-icon"><i class="fa fa-line-chart"></i></span>
                <div class="info-box-content">
                  <span class="info-box-text">Lucro Bruto</span>
                  <span class="info-box-number"><?= number_format($lucro_bruto,2) ?> MT</span>
                  <span>CMV: <?= number_format($cmv,2) ?></span>
                </div>
              </div>
            </div>
            <div class="col-md-3 col-sm-6 col-xs-12">
              <div class="info-box bg-red">
                <span class="info-box-icon"><i class="fa fa-credit-card"></i></span>
                <div class="info-box-content">
                  <span class="info-box-text">Despesas Pagas</span>
                  <span class="info-box-number"><?= number_format($total_despesas,2) ?> MT</span>
                </div>
              </div>
            </div>
            <div class="col-md-3 col-sm-6 col-xs-12">
              <div class="info-box bg-aqua">
                <span class="info-box-icon"><i class="fa fa-balance-scale"></i></span>
                <div class="info-box-content">
                  <span class="info-box-text">Margem Líquida</span>
                  <span class="info-box-number <?= $margem_class ?>"><?= number_format($margem_liquida,2) ?> MT</span>
                </div>
              </div>
            </div>
          </div>

          <h4><i class="fa fa-list"></i> Despesas do Período</h4>
          <table id="despesasreporttable" class="table table-striped table-bordered">
            <thead>
              <tr>
                <th>Data Pag.</th>
                <th>Titulo</th>  
                <th>Categoria</th>  
                <th class="text-right">Valor MT</th>  
              </tr>                    
            </thead>              
            <tbody>
              <?php foreach($despesas as $row): ?>
                <tr>
                  <td><?= $row->payment_date ?></td>
                  <td><?= htmlspecialchars($row->title) ?></td>
                  <td><?= htmlspecialchars($row->categoria ?? 'Sem categoria') ?></td>
                  <td class="text-right"><?= number_format($row->amount,2) ?></td>
                </tr>    
              <?php endforeach; ?>
            </tbody>
            <tfoot>
              <tr style="background:#f5f5f5; font-weight:bold">
                <th colspan="3" class="text-right">Total Despesas:</th>
                <th class="text-right"><?= number_format($total_despesas,2) ?> MT</th>
              </tr>
            </tfoot>
          </table>

        </div>
      </form>
    </div>
  </section>
</div>

<!-- Libs Exportar -->
<link rel="stylesheet" href="https://cdn.datatables.net/buttons/2.4.1/css/buttons.dataTables.min.css">
<script src="https://cdn.datatables.net/buttons/2.4.1/js/dataTables.buttons.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js"></script>
<script src="https://cdn.datatables.net/buttons/2.4.1/js/buttons.html5.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.5.28/jspdf.plugin.autotable.min.js"></script>

<script>
  $(document).ready( function () {
    $('#despesasreporttable').DataTable({
      "order": [[ 0, "desc" ]],
      dom: 'Bfrtip',
      buttons: [
        {
          extend: 'excelHtml5',
          title: 'Relatorio_Financeiro_<?= $date_1 ?>_a_<?= $date_2 ?>',
          text: '<i class="fa fa-file-excel-o"></i> Excel',
          className: 'btn btn-success btn-sm',
          footer: true // inclui o total do tfoot
        },
        {
          text: '<i class="fa fa-file-pdf-o"></i> PDF',
          className: 'btn btn-danger btn-sm',
          action: function ( e, dt, node, config ) {
            const { jsPDF } = window.jspdf;
            const doc = new jsPDF('p', 'pt', 'a4'); 

            // Cabeçalho Resumo
            doc.setFontSize(18);
            doc.text('Relatorio Financeiro', 40, 40);
            doc.setFontSize(11);
            doc.text('Periodo: <?= $date_1 ?> ate <?= $date_2 ?>', 40, 60);
            doc.text('-------------------------------------------------------------', 40, 70);
            
            doc.setFontSize(12);
            doc.text('Receitas/Vendas:   <?= number_format($total_receitas,2) ?> MT', 40, 90);
            doc.text('Custo CMV:         <?= number_format($cmv,2) ?> MT', 40, 110);
            doc.text('Lucro Bruto:       <?= number_format($lucro_bruto,2) ?> MT', 40, 130);
            doc.text('Despesas Pagas:    <?= number_format($total_despesas,2) ?> MT', 40, 150);
            doc.setFontSize(14);
            doc.setTextColor(<?= $margem_liquida >= 0 ? '0,128,0' : '255,0,0' ?>);
            doc.text('Margem Liquida:    <?= number_format($margem_liquida,2) ?> MT', 40, 175);
            doc.setTextColor(0,0,0);

            // Tabela Despesas
            doc.autoTable({
              html: '#despesasreporttable',
              startY: 195,
              theme: 'striped',
              headStyles: { fillColor: [41, 128, 185] },
              footStyles: { fillColor: [240, 240, 240], textColor: 20, fontStyle: 'bold' }
            });
            doc.save('Relatorio_Financeiro_<?= $date_1 ?>_a_<?= $date_2 ?>.pdf');
          }
        }
      ]
    });
  });  
</script>

<?php include_once'footer.php'; ?>