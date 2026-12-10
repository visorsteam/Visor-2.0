<?php
include_once '../dbconnect.php';
include_once "../session.php";
include_once '../conexao.php';
include_once'header.php';

// PEGAR O NIVEL DO USUARIO LOGADO
$nivel = '';
if(isset($_SESSION['txt_email'])){
    $email = $_SESSION['txt_email'];
    $check = $pdo->prepare("SELECT role FROM tbl_user WHERE useremail = :email");
    $check->bindParam(':email', $email);
    $check->execute();
    $dados = $check->fetch(PDO::FETCH_ASSOC);
    $nivel = $dados['role'];
}

// VARIAVEL DE LIMITE
$limit_clause = "";
$where_extra = "";

if($nivel == 'user'){ // Gestor
    // Pega os IDs dos 1/3 mais recentes do período
    $ids_query = $pdo->prepare("SELECT id FROM tbl_saidas WHERE data BETWEEN :fromdate AND :todate ORDER BY id DESC");
    $ids_query->bindParam(':fromdate',$_POST['date_1']);  
    $ids_query->bindParam(':todate',$_POST['date_2']);  
    $ids_query->execute();
    $ids = $ids_query->fetchAll(PDO::FETCH_COLUMN);
    
    $um_terco = ceil(count($ids) / 3);
    $ids_limitados = array_slice($ids, 0, $um_terco);
    
    if(!empty($ids_limitados)){
        $ids_string = implode(",", $ids_limitados);
        $where_extra = " AND id IN ($ids_string)";
    }else{
        $where_extra = " AND 1=0"; // se não tiver nada, retorna vazio
    }
}
?>

<script type="text/javascript">
      $(function() {
        $( "#date_1" ).datepicker({dateFormat: 'yy-mm-dd', showOn: "button", buttonImage: "../images/calendario.png", buttonImageOnly: true, changeMonth: true, changeYear: true });
      });
</script>

<div class="content-wrapper">
    <section class="content-header"><h1>Relatorio periodico <small></small></h1></section>

    <section class="content container-fluid">
      <div class="box box-warning">
        <form action="" method="post">
            <div class="box-header with-border">
                <h3 class="box-title">De : <?php echo $_POST['date_1']?> -- Ate : <?php echo $_POST['date_2']?>
                <?php if($nivel == 'user'){ echo '<span class="label label-warning"> </span>'; } ?>
                </h3> 
            </div>

        <div class="box-body">                  
        <div class="row">            
        <div class="col-md-5">            
            <div class="input-group date">
                <div class="input-group-addon"><i class="fa fa-calendar"></i></div>
                <input type="date" class="form-control pull-right" name="date_1" value="<?php echo $_POST['date_1']?>">
            </div>           
        </div>   
        <div class="col-md-5">
             <div class="input-group date">
                <div class="input-group-addon"><i class="fa fa-calendar"></i></div>
                <input type="date" class="form-control pull-right" name="date_2" value="<?php echo $_POST['date_2']?>">
            </div> 
        </div>    
        <div class="col-md-2">
            <input type="submit" name="btndatefilter" value="Buscar" class="btn btn-success">
        </div>                           
        </div>  
        <br>
                                                                 
    <?php
    // CARDS: AGORA COM LIMIT 1/3
    $sql_cards = "select sum(total) as total,count(id) as invoice from tbl_saidas where data between :fromdate and :todate $where_extra";
    $select=$pdo->prepare($sql_cards);
    $select->bindParam(':fromdate',$_POST['date_1']);  
    $select->bindParam(':todate',$_POST['date_2']);  
    $select->execute();
    $row=$select->fetch(PDO::FETCH_OBJ);
    
    $net_total=$row->total ? $row->total : 0;
    $invoice=$row->invoice ? $row->invoice : 0;                    
    ?>
      <div class="row">
        <div class="col-md-4 col-sm-6 col-xs-12">
          <div class="info-box">
            <span class="info-box-icon bg-aqua"><img src="../images/icons8-barbershop_filled.png"></span>
            <div class="info-box-content">
              <span class="info-box-text">Total Cortes</span>
              <span class="info-box-number"><h2><?php echo number_format($invoice); ?></h2></span>
            </div>
          </div>
        </div>
        <div class="col-md-4 col-sm-6 col-xs-12">
          <div class="info-box">
            <span class="info-box-icon bg-yellow"> MT</span>
            <div class="info-box-content">
              <span class="info-box-text">Total</span>
                <span class="info-box-number"><h2><?php echo number_format($net_total,2); ?></h2></span>
            </div>
          </div>
        </div>
      </div>                                                                  
       <br>

        <table id="salesreporttable" class="table table-striped">
        <thead>
        <tr>
            <th>Codigo</th><th>User</th><th>View</th><th>Total</th><th>Data</th><th>Hora</th>
        </tr>    
        </thead>              
        <tbody>
        
        <?php
    // TABELA: TAMBEM COM LIMIT 1/3
    $sql_tabela = "select * from tbl_saidas where data between :fromdate and :todate $where_extra order by id DESC";
    $select=$pdo->prepare($sql_tabela);
    $select->bindParam(':fromdate',$_POST['date_1']);  
    $select->bindParam(':todate',$_POST['date_2']);  
    $select->execute();
            
    while($row=$select->fetch(PDO::FETCH_OBJ)){
        echo'
        <tr>
        <td>'.$row->id.'</td>
        <td>'.$row->user.'</td>
        <td align="center"><a href="detalhe2.php?id='.$row->id.'"><span class="glyphicon glyphicon-plus"></span></a></td>
        <td><span class="label label-success">'.$row->total ." MT".'</span></td>
        <td>'.$row->data.'</td>
        <td>'.$row->hora.'</td>
        </tr>';
    }          
    ?>                       
        </tbody>               
        </table>                                                                 
    </div>
    </form>
    </div>
    </section>
</div>

<script type="text/javascript"> $('#salesreporttable').DataTable({"order":[[0,"desc"]]}); </script>

<?php include_once'footer.php'; ?>