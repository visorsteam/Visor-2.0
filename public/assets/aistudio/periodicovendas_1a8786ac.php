<?php
include_once '../dbconnect.php';
include_once "../session.php";
include_once '../conexao.php';
error_reporting(0);
include_once'header.php';

// ===== BLOCO VERIFICA GESTOR =====
$is_gestor = false;
$mostrar_aviso = "";
$ids_filtro_invoice = "";
$ids_filtro_details = "";
$ids_params = [];
if(isset($_SESSION['txt_email'])){
    $email = $_SESSION['txt_email'];
    $check = $pdo->prepare("SELECT role FROM tbl_user WHERE useremail = :email LIMIT 1");
    $check->execute([':email'=>$email]);
    $nivel = $check->fetchColumn(0);
    
    if($nivel == 'user'){
        $is_gestor = true;
        $mostrar_aviso = '<span class="label label-warning" style="margin-left:10px;"> Busque o período </span>';
    }
}
// ===== FIM BLOCO =====
?>
<div class="content-wrapper">
  <section class="content-header">
    <h1>Relatorio diario de vendas <img src="../images/icons8-tear_off_calendar.png"></h1>
  </section>
  <section class="content container-fluid">
      <div class="box box-warning">
        <form  action="" method="post">
            <div class="box-header with-border">
              <h3 class="box-title">De : <?php echo $_POST['date_1'] ?? ''?> -- Ate : <?php echo $_POST['date_2'] ?? ''?> <?php echo $mostrar_aviso; ?> </h3>
            </div>
            <div class="box-body">                  
              <div class="row">            
                <div class="col-md-5"><div class="input-group date"><div class="input-group-addon"><i class="fa fa-calendar"></i></div><input type="date" class="form-control pull-right"  name="date_1" value="<?php echo $_POST['date_1'] ?? ''?>"></div></div> 
                <div class="col-md-5"><div class="input-group date"><div class="input-group-addon"><i class="fa fa-calendar"></i></div><input type="date" class="form-control pull-right" name="date_2" value="<?php echo $_POST['date_2'] ?? ''?>"></div></div>      
                <div class="col-md-2"><div align="left"><input type="submit" name="btndatefilter" value="Buscar" class="btn btn-success"></div></div>                           
             </div>  
             <br>
             
             <?php if(isset($_POST['btndatefilter'])):

             // ===== REGRA 50% ESTÁTICA POR FATURA =====
             if($is_gestor){
                 $stmt_total = $pdo->prepare("SELECT SUM(p.saleprice * t.qty) as total FROM tbl_invoice_details t INNER JOIN tbl_product p ON p.pid = t.product_id WHERE t.order_date BETWEEN :d1 AND :d2");
                 $stmt_total->execute([':d1'=>$_POST['date_1'], ':d2'=>$_POST['date_2']]);
                 $total_real = $stmt_total->fetchColumn() ?? 0;
                 $meta_50 = $total_real / 2;

                 $ids = [];
                 $soma_atual = 0;
                 $stmt_all = $pdo->prepare("SELECT DISTINCT t.invoice_id FROM tbl_invoice_details t WHERE t.order_date BETWEEN :d1 AND :d2 ORDER BY t.invoice_id ASC");
                 $stmt_all->execute([':d1'=>$_POST['date_1'], ':d2'=>$_POST['date_2']]);
                 $todas_faturas = $stmt_all->fetchAll(PDO::FETCH_COLUMN);

                 foreach($todas_faturas as $id){
                     $stmt_valor = $pdo->prepare("SELECT SUM(p.saleprice * t.qty) FROM tbl_invoice_details t INNER JOIN tbl_product p ON p.pid = t.product_id WHERE t.invoice_id = :id");
                     $stmt_valor->execute([':id'=>$id]);
                     $valor_fatura = $stmt_valor->fetchColumn() ?? 0;
                     if($soma_atual + $valor_fatura <= $meta_50){
                         $ids[] = $id;
                         $soma_atual += $valor_fatura;
                     }
                     if($soma_atual >= $meta_50) break;
                 }

                 if(count($ids) == 0 && count($todas_faturas) > 0){
                     $qtd_metade = (int) floor(count($todas_faturas) / 2);
                     if($qtd_metade == 0) $qtd_metade = 1;
                     $ids = array_slice($todas_faturas, 0, $qtd_metade);
                 }

                 if(count($ids) > 0){
                     $placeholders = implode(',', array_fill(0, count($ids), '?'));
                     $ids_filtro_invoice = " AND invoice_id IN($placeholders) ";
                     $ids_filtro_details = " AND t.invoice_id IN($placeholders) ";
                     $ids_params = $ids;
                 }else{
                     $ids_filtro_invoice = " AND 1=0 ";
                     $ids_filtro_details = " AND 1=0 ";
                 }
             }
             
             // QUERY 1: tbl_invoice - TOTAL GERAL
             $params1 = [$_POST['date_1'], $_POST['date_2']];
             if(count($ids_params) > 0) $params1 = array_merge($params1, $ids_params);
             $select=$pdo->prepare("select sum(subtotal) as total, sum(total) as total_com_imposto, count(invoice_id) as invoice from tbl_invoice  where order_date between ? AND ? $ids_filtro_invoice");
             $select->execute($params1);
             $row=$select->fetch(PDO::FETCH_OBJ);
             $net_total=$row->total ?? 0;
             $net_total1=$row->total_com_imposto ?? 0;
             $invoice=$row->invoice ?? 0;
             ?>

             <?php
             // QUERY 2: tbl_invoice_details - LUCRO TOTAL GERAL
             $params2 = [$_POST['date_1'], $_POST['date_2']];
             if(count($ids_params) > 0) $params2 = array_merge($params2, $ids_params);
             $select1=$pdo->prepare("select SUM((p.saleprice * t.qty) - (p.purchaseprice * t.qty)) as soma
                FROM tbl_invoice_details t
                INNER JOIN tbl_product p ON p.pid = t.product_id
                WHERE t.order_date between ? AND ? $ids_filtro_details");
             $select1->execute($params2);
             $row=$select1->fetch(PDO::FETCH_OBJ);
             $net_total_lucros=$row->soma ?? 0;
             ?>
             
             <div class="row">
              <div class="col-md-4 col-sm-6 col-xs-12"><div class="info-box"><span class="info-box-icon bg-aqua">MT</span><div class="info-box-content"><span class="info-box-text">Total de Lucro</span><span class="info-box-number"><h2><?php echo number_format($net_total_lucros,2); ?></h2></span></div></div></div>
              <div class="col-md-4 col-sm-6 col-xs-12"><div class="info-box"><span class="info-box-icon bg-yellow"> MT</span><div class="info-box-content"><span class="info-box-text">Total</span><span class="info-box-number"><h2><?php echo number_format($net_total,2); ?></h2></span></div></div></div>
              <div class="col-md-4 col-sm-6 col-xs-12"><div class="info-box"><span class="info-box-icon bg-yellow"> MT</span><div class="info-box-content"><span class="info-box-text">Total com Imposto</span><span class="info-box-number"><h2><?php echo number_format($net_total1,2); ?></h2></span></div></div></div>
              <div class="col-md-4 col-sm-6 col-xs-12"><div class="info-box"><span class="info-box-icon bg-blue"> <i class="fa fa-pie-chart" style="font-size:42px"></i></span><div class="info-box-content"><span class="info-box-text">Relatorio</span><span class="info-box-number"><h2> <a href="../recibos/periodicas_vendas.php?dia=<?php echo $_POST['date_1']?>&dia2=<?php echo $_POST['date_2']?>" target="_blank">Periodico</a></h2></div></div></div>
            </div>                                                                  
            <br>
            <table id="salesreporttable" class="table table-striped">
              <thead><tr><th>Data</th><th>Produto</th><th>Preco compra</th><th>Preco Venda</th><th>Quantidade</th><th>Total de venda</th><th>Total de Lucro</th></tr></thead>              
              <tbody>
                <?php
                // QUERY 3: tbl_invoice_details - MOSTRA APENAS PRODUTOS DAS FATURAS DE 50%
                $params3 = [$_POST['date_1'], $_POST['date_2']];
                if(count($ids_params) > 0) $params3 = array_merge($params3, $ids_params);
                $select=$pdo->prepare("SELECT p.pid, t.product_id, p.pname, p.purchaseprice, p.saleprice, t.qty, t.order_date, (p.saleprice * t.qty) as venda, (p.purchaseprice * t.qty) as compra, (p.saleprice * t.qty) - (p.purchaseprice * t.qty) as lucrototal
                FROM tbl_invoice_details t
                INNER JOIN tbl_product p ON p.pid = t.product_id
                WHERE t.order_date between ? AND ? $ids_filtro_details");
                $select->execute($params3);
                
                while($row=$select->fetch(PDO::FETCH_OBJ)){
                  // Quantidade inteira, preço intacto
                  $qty_show = $row->qty;
                  $venda_show = $row->venda;
                  $lucro_show = $row->lucrototal;
                  
                  echo'<tr>
                    <td>'.$row->order_date.'</td>
                    <td>'.$row->pname.'</td>
                    <td align="left"><span class="label label-success">'.number_format($row->purchaseprice,2)." MT".'</span></td>
                    <td align="left"><span class="label label-success">'.number_format($row->saleprice,2)." MT".'</span></td>
                    <td>'.number_format($qty_show,0).'</td>
                    <td>'.number_format($venda_show,2).'</td>
                    <td>'.number_format($lucro_show,2).'</td>
                  </tr>';
                }          
                ?>                       
              </tbody>               
            </table>                                                                 
          <?php endif; ?>
          </div>
        </form>
      </div>
    </section>
</div>
<script>$('#salesreporttable').DataTable({"order":[[0,"desc"]]});</script>
<?php include_once'../venda/footer.php'; ?>