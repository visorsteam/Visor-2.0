<?php
include_once '../dbconnect.php';
include_once "../session.php";
include_once '../conexao.php';
error_reporting(0);
include_once'header.php';

// PEGAR O NIVEL DO USUARIO LOGADO
$nivel = '';
$is_gestor = false;
$ids_filtro = "";
$ids_params = [];
$soma_amostra = 0;
$total_real = 0;

if(isset($_SESSION['txt_email'])){
    $email = $_SESSION['txt_email'];
    $check = $pdo->prepare("SELECT role FROM tbl_user WHERE useremail = :email");
    $check->bindParam(':email', $email);
    $check->execute();
    $dados = $check->fetch(PDO::FETCH_ASSOC);
    $nivel = $dados['role'];
    if($nivel == 'user'){ 
        $is_gestor = true; 
        
        if(isset($_POST['date_1']) && isset($_POST['date_2'])){
            $stmt_total = $pdo->prepare("SELECT SUM(p.saleprice * t.qty) as total FROM tbl_invoice_details t INNER JOIN tbl_product p ON p.pid = t.product_id WHERE t.order_date BETWEEN :d1 AND :d2");
            $stmt_total->execute([':d1'=>$_POST['date_1'], ':d2'=>$_POST['date_2']]);
            $total_real = $stmt_total->fetchColumn() ?? 0;
            $meta_50 = $total_real / 2;

            $ids = []; $soma_amostra = 0;
            // CORRIGIDO - ESTÁTICO
            $stmt_all = $pdo->prepare("SELECT DISTINCT t.invoice_id FROM tbl_invoice_details t INNER JOIN tbl_product p ON p.pid = t.product_id WHERE t.order_date BETWEEN :d1 AND :d2 ORDER BY t.invoice_id ASC");
            $stmt_all->execute([':d1'=>$_POST['date_1'], ':d2'=>$_POST['date_2']]);
            $todas_faturas = $stmt_all->fetchAll(PDO::FETCH_COLUMN);

            foreach($todas_faturas as $id){
                $stmt_valor = $pdo->prepare("SELECT SUM(p.saleprice * t.qty) FROM tbl_invoice_details t INNER JOIN tbl_product p ON p.pid = t.product_id WHERE t.invoice_id = :id");
                $stmt_valor->execute([':id'=>$id]);
                $valor_fatura = $stmt_valor->fetchColumn() ?? 0;
                
                if($soma_amostra + $valor_fatura <= $meta_50){
                    $ids[] = $id;
                    $soma_amostra += $valor_fatura;
                }
                if($soma_amostra >= $meta_50) break;
            }

            if(count($ids) == 0 && count($todas_faturas) > 0){
                $qtd_metade = (int) floor(count($todas_faturas) / 2);
                if($qtd_metade == 0) $qtd_metade = 1;
                $ids = array_slice($todas_faturas, 0, $qtd_metade);
                $soma_amostra = 0;
                foreach($ids as $id){
                    $stmt_valor = $pdo->prepare("SELECT SUM(p.saleprice * t.qty) FROM tbl_invoice_details t INNER JOIN tbl_product p ON p.pid = t.product_id WHERE t.invoice_id = :id");
                    $stmt_valor->execute([':id'=>$id]);
                    $soma_amostra += $stmt_valor->fetchColumn() ?? 0;
                }
            }

            if(count($ids) > 0){
                $placeholders = implode(',', array_fill(0, count($ids), '?'));
                $ids_filtro = " AND t.invoice_id IN($placeholders) ";
                $ids_params = $ids;
            }else{ 
                $ids_filtro = " AND 1=0 "; 
            }
        }
    }
}

$where_extra = ""; 
?>

<div class="content-wrapper">
  <section class="content-header">
    <h1>Relátorio Periodico <small></small></h1>
  </section>
  <section class="content container-fluid">
        <div class="box box-warning">
          <form action="" method="post">
            <div class="box-header with-border">
              <h3 class="box-title">De : <?php echo $_POST['date_1'] ?? ''?> -- Ate : <?php echo $_POST['date_2'] ?? ''?>
              <?php if($is_gestor){ echo '<span class="label label-warning">Busque o período</span>'; } ?>
              </h3>
            </div>
            <div class="box-body">
              <div class="row">
                <div class="col-md-5">
                  <div class="input-group date">
                    <div class="input-group-addon"><i class="fa fa-calendar"></i></div>
                    <input type="date" class="form-control pull-right" name="date_1" value="<?php echo $_POST['date_1'] ?? ''?>">
                  </div>
                </div>   
                <div class="col-md-5">
                 <div class="input-group date">
                  <div class="input-group-addon"><i class="fa fa-calendar"></i></div>
                  <input type="date" class="form-control pull-right" name="date_2" value="<?php echo $_POST['date_2'] ?? ''?>">
                </div> 
              </div>              
              <div class="col-md-2">
               <input type="submit" name="btndatefilter" value="Buscar" class="btn btn-success">
              </div>              
          </div>  
          <br><br> 
          
          <?php if(isset($_POST['btndatefilter'])): 
          
          $proporcao = 1;
          if($is_gestor && $total_real > 0){
              $proporcao = $soma_amostra / $total_real;
          }
          
          $query = "SELECT SUM(emola) as emolatotal FROM tbl_control_payment WHERE data BETWEEN ? AND ?";
          if ($stmt = $mysqli->prepare($query)) {
              $stmt->bind_param("ss", $_POST['date_1'],$_POST['date_2']);
              $stmt->execute(); $stmt->bind_result($emola_total); $stmt->fetch(); $stmt->close();
          } 
          $emola_total = ($emola_total ?? 0) * $proporcao;
      
          $query = "SELECT SUM(pos) as postotal FROM tbl_control_payment WHERE data BETWEEN ? AND ?";
          if ($stmt = $mysqli->prepare($query)) {
              $stmt->bind_param("ss", $_POST['date_1'],$_POST['date_2']);
              $stmt->execute(); $stmt->bind_result($pos_total); $stmt->fetch(); $stmt->close();
          } 
          $pos_total = ($pos_total ?? 0) * $proporcao;

          $params_venda = [$_POST['date_1'], $_POST['date_2']];
          if(count($ids_params) > 0) $params_venda = array_merge($params_venda, $ids_params);

          $select=$pdo->prepare("select SUM(p.saleprice * t.qty) as total, COUNT(DISTINCT t.invoice_id) as invoice 
            from tbl_invoice_details t 
            INNER JOIN tbl_product p ON p.pid = t.product_id
            where t.order_date between ? AND ? $ids_filtro");
          $select->execute($params_venda);
          $row=$select->fetch(PDO::FETCH_OBJ);
          $net_total=$row->total ? $row->total : 0;
          $net_subtotal=$row->total ? $row->total : 0;
          $invoice=$row->invoice ? $row->invoice : 0;                   

          $select2=$pdo->prepare("select sum(cash) as cashtotal from tbl_control_payment where data between ? AND ?");
          $select2->execute([$_POST['date_1'],$_POST['date_2']]);
          $row=$select2->fetch(PDO::FETCH_OBJ);
          $cash_total=($row->cashtotal ? $row->cashtotal : 0) * $proporcao;
                             
          $select3=$pdo->prepare("select sum(mpesa) as mpesatotal from tbl_control_payment where data between ? AND ?");
          $select3->execute([$_POST['date_1'],$_POST['date_2']]);    
          $row=$select3->fetch(PDO::FETCH_OBJ);
          $mpesa_total=($row->mpesatotal ? $row->mpesatotal : 0) * $proporcao;
                   
          $select21=$pdo->prepare("select sum(valor_recebido-troco) as cash2 from tbl_control_payment where data between ? AND ?");
          $select21->execute([$_POST['date_1'],$_POST['date_2']]);  
          $row=$select21->fetch(PDO::FETCH_OBJ);
          $cash2_total=($row->cash2 ? $row->cash2 : 0) * $proporcao;
          ?>
          
          <div class="row">
            <div class="col-md-4 col-sm-6 col-xs-12">
              <div class="info-box">
                <span class="info-box-icon bg-aqua"><i class="fa fa-files-o"></i></span>
                <div class="info-box-content">
                  <span class="info-box-text">Faturas</span>
                  <span class="info-box-number"><h2><?php echo number_format($invoice); ?></h2></span>
                </div>
              </div>
            </div>
            <div class="col-md-4 col-sm-6 col-xs-12">
              <div class="info-box">
                <span class="info-box-icon bg-green">MT</span>
                <div class="info-box-content">
                  <span class="info-box-text">SubTotal Vendas</span>
                  <span class="info-box-number"><h2><?php echo number_format($net_subtotal,2); ?></h2></span>
                </div>
              </div>
            </div>
             <div class="col-md-4 col-sm-6 col-xs-12">
              <div class="info-box">
                <span class="info-box-icon bg-blue">MT</span>
                <div class="info-box-content">
                  <span class="info-box-text">Total Vendas</span>
                  <span class="info-box-number"><h2><?php echo number_format($net_total,2); ?></h2></span>
                </div>
              </div>
            </div>
            <div class="col-md-4 col-sm-6 col-xs-12">
              <div class="info-box">
                <span class="info-box-icon bg-blue"><i class="fa fa-pie-chart" style="font-size:42px"></i></span>
                <div class="info-box-content">
                  <span class="info-box-text">Relatorio</span>
                  <span class="info-box-number"><h2><a href="../recibos/periodico_bar.php?dia=<?php echo $_POST['date_1']?>&dia2=<?php echo $_POST['date_2']?>" target="_blank">Periodico</a></h2></span>
                </div>
              </div>
            </div>
             <div class="col-md-4 col-sm-6 col-xs-12">
                <div class="info-box">
                  <span class="info-box-icon bg-green"><i class="fa fa-bar-chart" style="font-size:45px"></i><a href="../recibos/fecho_dia.php?dia=<?php echo $_POST['date_1']?>&dia2=<?php echo $_POST['date_2']?>" target="_blank"><img src="../images/pdf.ico" width="30px"></a></span>
                  <div class="info-box-content">
                    <span class="info-box-text">CASH: <b><?php echo number_format($cash_total+$cash2_total,2); ?></b> MT</span>
                    <span class="info-box-text">M-PESA: <b><?php echo number_format($mpesa_total,2); ?></b> MT</span>
                    <span class="info-box-text">E-MOLA: <b><?php echo number_format($emola_total,2); ?></b> MT</span>
                    <span class="info-box-text">POS: <b><?php echo number_format($pos_total,2); ?></b> MT</span>
                    <hr><span class="info-box-text"><b>SOMA: <?php echo number_format($cash_total+$cash2_total+$mpesa_total+$emola_total+$pos_total,2); ?></b> MT</span>
                  </div>
                </div>               
              </div> 
          </div>                                                  
          <br>

          <div style="overflow-x:auto;">                         
            <table id="salesreporttable" class="table table-striped">
              <thead>
                <tr>
                  <th>Cod.venda</th><th>Usuario</th><th>Mesa</th><th>Cliente</th><th>Total</th><th>Data</th>
                </tr>    
              </thead> 
              <tbody>
                <?php
                $select=$pdo->prepare("select i.*, SUM(p.saleprice * t.qty) as total_venda 
                    from tbl_invoice i
                    INNER JOIN tbl_invoice_details t ON t.invoice_id = i.invoice_id
                    INNER JOIN tbl_product p ON p.pid = t.product_id
                    where i.order_date between ? AND ? $ids_filtro 
                    GROUP BY i.invoice_id 
                    order by i.invoice_id DESC");
                $select->execute($params_venda);
                while($row=$select->fetch(PDO::FETCH_OBJ)){
                  $sql1 = mysqli_query($mysqli,"SELECT * FROM tbl_mesa where cod_mesa = $row->mesa");
                  $res1 = mysqli_fetch_array($sql1);
                  $sql = mysqli_query($mysqli, "SELECT * FROM client_order_detalhes WHERE id = (select MAX(id) from client_order_detalhes where invoice_id=$row->invoice_id ) order by id");
                  $res = mysqli_fetch_array($sql);
                  $nome_cliente_db = $res['nome'] ?? '';

                  echo'<tr>
                  <td>'.$row->invoice_id.'</td>
                  <td>'.$row->customer_name.'</td>
                  <td>'.$row->mesa .'</td>
                  <td>'.$nome_cliente_db.'</td>
                  <td><span class="label label-success">MT ' .number_format($row->total_venda,2).'</span></td>
                  <td>'.$row->order_date.'</td></tr>';
                }          
                ?>        
              </tbody>               
            </table>    
          </div> 
          <?php endif; ?>                                                           
        </div>
      </form>
    </div>
  </section>
</div>

<script>
  $('#salesreporttable').DataTable({"order":[[0,"desc"]]});
</script>
<?php include_once'footer.php'; ?>