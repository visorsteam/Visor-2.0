<?php

include_once '../dbconnect.php';
include_once "../session.php";
include_once '../conexao.php';
include_once 'funcoes_caixa.php';
error_reporting(0);

function fill_product($pdo,$pid){
    $output='';
    $select=$pdo->prepare("select * from tbl_product order by pname asc"); 
    $select->execute();
    $result=$select->fetchAll();
    
    foreach($result as $row){
        $output.='<option value="'.$row["pid"].'"';
        if($pid==$row['pid']){
            $output.='selected';    
        }
        $output.='>'.$row["pid"].'-'.$row["pname"].'</option>'; 
    }    
    return $output;   
}

$id=$_GET['id'];
$restaurar = isset($_GET['restaurar']) ? $_GET['restaurar'] : 0;

$select=$pdo->prepare("select * from tbl_invoice where invoice_id =$id and user='$idUser'");
$select->execute();

$row=$select->fetch(PDO::FETCH_ASSOC);

$customer_name=$row['customer_name'];

// Usar a data do caixa aberto em vez da data do pedido
$data_caixa = getDataCaixaAberto($idUser, $mysqli);
$order_date = $data_caixa;

$total=$row['total'];
$subtotal=$row['subtotal'];

$codemesa=$row['mesa'];

// Verificar status da mesa
$check_mesa = mysqli_query($mysqli,"SELECT status FROM tbl_mesa WHERE cod_mesa = '$codemesa'");
$mesa_status = mysqli_fetch_array($check_mesa);
$mesa_ocupada = ($mesa_status && $mesa_status['status'] == 1);

// Verificar se existe um caixa aberto
$caixa_aberto = existeCaixaAberto($idUser, $mysqli);
if (!$caixa_aberto) {
    echo '<script>
    alert("É necessário abrir o caixa antes de editar vendas!");
    window.location.href = "abrir_caixa.php";
    </script>';
    exit;
}

$select=$pdo->prepare("select * from tbl_invoice_details where invoice_id =$id");
$select->execute();
$row_invoice_details=$select->fetchAll(PDO::FETCH_ASSOC);

// Reativar mesa quando clicar no botão
if(isset($_POST['btnreativarmesa'])){
    $stmt = mysqli_query($mysqli,"UPDATE tbl_mesa SET status='1' WHERE cod_mesa = '$codemesa'");
    if($stmt){
        echo '<script>alert("Mesa reativada com sucesso!");</script>';
        echo '<meta http-equiv="refresh" content="0">';
    }
}

if(isset($_POST['btnupdateorder'])){
    $txt_customer_name=$_POST['txtcustomer'];
    $txt_order_date=date('Y-m-d',strtotime($_POST['orderdate']));
    $txt_total=$_POST['txttotal'];
    $txt_subtotal=$_POST['txt_subtotal'];
    $mesa_text=$_POST['txt_mesa'];

    $arr_productid=$_POST['productid'];
    $arr_productname=$_POST['productname'];
    $arr_stock=$_POST['stock'];
    $arr_qty=$_POST['qty'];
    $arr_price=$_POST['price'];
    $arr_total=$_POST['total'];
    $arr_t_iva=$_POST['totaliva'];
    
    foreach($row_invoice_details as $item_invoice_details){
        $updateproduct=$pdo->prepare("update tbl_product set pstock=pstock+".$item_invoice_details['qty']." where pid='".$item_invoice_details['product_id']."'");
        $updateproduct->execute();
    }    
    
    $delete_invoice_details=$pdo->prepare("delete from tbl_invoice_details where invoice_id=$id");
    $delete_invoice_details->execute();    
    
    // 4) Write update query for tbl_invoice table data.
    $update_invoice=$pdo->prepare("update tbl_invoice set mesa=:mesa, customer_name=:cust,order_date=:orderdate,total=:total,subtotal=:subtotal where invoice_id=$id");
    $update_invoice->bindParam(':cust',$txt_customer_name);
    $update_invoice->bindParam(':orderdate',$txt_order_date);
    $update_invoice->bindParam(':total',$txt_total);
    $update_invoice->bindParam(':mesa',$mesa_text);
    $update_invoice->bindParam(':subtotal',$txt_subtotal);
    $update_invoice->execute();
    
    $invoice_id=$pdo->lastInsertId();
    if($invoice_id!=null){
        for($i=0 ; $i<count($arr_productid) ; $i++){
            $selectpdt=$pdo->prepare("select * from tbl_product where pid='".$arr_productid[$i]."'");
            $selectpdt->execute();

            while($rowpdt=$selectpdt->fetch(PDO::FETCH_OBJ)){
            $db_stock[$i]=$rowpdt->pstock;
                if($db_stock[$i]==0){
                $rem_qty[$i]=0;
            }else{
            $rem_qty = $db_stock[$i]-$arr_qty[$i];                
               $update=$pdo->prepare("update tbl_product SET pstock ='$rem_qty' where pid='".$arr_productid[$i]."'");
               $update->execute();
           }
       }    

       $insert=$pdo->prepare("insert into tbl_invoice_details(invoice_id,product_id,product_name,qty,price,total,t_iva,order_date) values(:invid,:pid,:pname,:qty,:price,:total,:t_iva,:orderdate)");
       $insert->bindParam(':invid',$id);
       $insert->bindParam(':pid', $arr_productid[$i]);
       $insert->bindParam(':pname',$arr_productname[$i]);
       $insert->bindParam(':qty',$arr_qty[$i]);
       $insert->bindParam(':price',$arr_price[$i]);
       $insert->bindParam(':total',$arr_total[$i]);
       $insert->bindParam(':orderdate',$txt_order_date);
       $insert->bindParam(':t_iva',$arr_t_iva[$i]);
       $insert->execute();
   }        
   header('location:pagar.php?op=det&max='.$id.'&id='.$codemesa);     
}    
}

if (isset($_POST['btncancelar'])) {
   $stmt = mysqli_query($mysqli,"UPDATE tbl_mesa SET 
                            status='0'
                             where cod_mesa = '$codemesa'");
   echo ("<script>
        alert('Obrigado, Mesa cancelado com sucesso!');          
        </script>");

    echo '<meta http-equiv="refresh" content="0; url=mesa.php">';
}

include_once 'cabecalho_user.php';   
include_once 'add_styles.php';
?>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@600;700&family=Public+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">

<style>
  .siva-edit-wrap {
    --bg-page: #eef2f7;
    --bg-surface: #ffffff;
    --bg-locked: #e2e8f0;
    --text-main: #0f172a;
    --text-muted: #64748b;
    --border-line: #cbd5e1;
    --navy: #12427a;
    --navy-hover: #0d325e;
    --amber: #f39c12;
    --green: #16a34a;
    font-family: 'Public Sans', -apple-system, BlinkMacSystemFont, sans-serif;
    background-color: var(--bg-page);
    color: var(--text-main);
    min-height: calc(100vh - 102px);
    padding: 1.5rem 1.25rem 3rem;
  }

  body.siva-dark .siva-edit-wrap {
    --bg-page: #020617;
    --bg-surface: #0f172a;
    --bg-locked: #1e293b;
    --text-main: #f8fafc;
    --text-muted: #94a3b8;
    --border-line: #334155;
  }

  body.siva-dark .siva-edit-table th { background: #1e293b; color: #e2e8f0; }
  body.siva-dark .siva-edit-table td { border-bottom-color: #1e293b; color: #f1f5f9; }
  body.siva-dark .siva-edit-input { background: #020617; color: #f8fafc; border-color: #334155; }

  .siva-edit-container { max-width: 1320px; margin: 0 auto; }

  .siva-edit-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1.25rem;
  }

  .siva-edit-title {
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 1.65rem;
    font-weight: 700;
    margin: 0;
  }

  .siva-metric-row {
    display: grid;
    grid-template-columns: repeat(1, 1fr);
    gap: 1rem;
    margin-bottom: 1.25rem;
  }

  @media (min-width: 768px) {
    .siva-metric-row { grid-template-columns: repeat(3, 1fr); }
  }

  .siva-metric-card {
    display: flex;
    align-items: center;
    border-radius: 10px;
    overflow: hidden;
    color: #ffffff;
    box-shadow: 0 2px 8px rgba(15, 23, 42, 0.1);
  }

  .siva-metric-card.is-amber { background: #f39c12; }
  .siva-metric-card.is-green { background: #27ae60; }
  .siva-metric-card.is-navy  { background: #12427a; }

  .siva-metric-icon {
    width: 74px;
    min-height: 80px;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    background: rgba(0, 0, 0, 0.16);
    font-size: 1.45rem;
  }

  .siva-metric-body { padding: 0.9rem 1.2rem; }
  .siva-metric-label { font-size: 0.8rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; opacity: 0.95; }
  .siva-metric-value { font-family: 'JetBrains Mono', monospace; font-size: 1.48rem; font-weight: 700; margin-top: 0.2rem; }

  .siva-edit-card {
    background: var(--bg-surface);
    border: 1px solid var(--border-line);
    border-top: 3px solid var(--amber);
    border-radius: 12px;
    padding: 1.35rem;
    box-shadow: 0 1px 4px rgba(15, 23, 42, 0.05);
  }

  .siva-cancel-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.85rem 1rem;
    border-radius: 9px;
    background: #fef2f2;
    border: 1px solid #fecaca;
    color: #991b1b;
    margin-bottom: 1.15rem;
    font-size: 0.92rem;
  }

  body.siva-dark .siva-cancel-bar {
    background: rgba(127, 29, 29, 0.25);
    border-color: rgba(248, 113, 113, 0.35);
    color: #fecaca;
  }

  .siva-panel {
    border: 1px solid var(--border-line);
    border-radius: 10px;
    overflow: hidden;
    background: var(--bg-surface);
  }

  .siva-panel-head {
    background: var(--navy);
    color: #ffffff;
    padding: 0.9rem 1.15rem;
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 1.02rem;
    font-weight: 700;
  }

  .siva-edit-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.94rem;
  }

  .siva-edit-table th {
    background: #f8fafc;
    color: #334155;
    font-weight: 700;
    padding: 0.75rem 0.65rem;
    border-bottom: 1px solid var(--border-line);
    white-space: nowrap;
  }

  .siva-edit-table td {
    padding: 0.72rem 0.65rem;
    border-bottom: 1px solid #f1f5f9;
    vertical-align: middle;
  }

  .siva-edit-prod-name {
    font-weight: 700;
    font-size: 0.98rem;
  }

  .siva-edit-input {
    height: 38px;
    border-radius: 7px;
    border: 1px solid var(--border-line);
    padding: 0 0.55rem;
    font-size: 0.92rem;
    font-weight: 600;
  }

  .siva-edit-input.qty {
    width: 88px;
    font-family: 'JetBrains Mono', monospace;
    text-align: center;
    background: var(--bg-surface);
    color: var(--text-main);
  }

  .siva-locked-field {
    background: var(--bg-locked) !important;
    color: var(--text-main) !important;
    cursor: not-allowed !important;
    pointer-events: none !important;
    user-select: none !important;
    font-family: 'JetBrains Mono', monospace;
    font-weight: 700 !important;
    text-align: center;
  }

  .siva-edit-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.85rem;
    margin-top: 1.4rem;
    padding-top: 1.15rem;
    border-top: 1px solid var(--border-line);
  }

  .siva-btn-update {
    height: 44px;
    padding: 0 1.8rem;
    border: none;
    border-radius: 8px;
    background: #d97706;
    color: #ffffff;
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 0.94rem;
    font-weight: 700;
    cursor: pointer;
  }

  .siva-btn-update:hover { background: #b45309; }

  .siva-btn-additem {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    height: 44px;
    padding: 0 1.5rem;
    border: none;
    border-radius: 8px;
    background: #16a34a;
    color: #ffffff;
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 0.94rem;
    font-weight: 700;
    cursor: pointer;
  }

  .siva-btn-additem:hover { background: #15803d; }
</style>

<div class="content-wrapper siva-edit-wrap">
  <div class="siva-edit-container">
    <header class="siva-edit-header">
      <h1 class="siva-edit-title">Actualizar Venda &middot; Mesa <?php echo htmlspecialchars((string)$codemesa, ENT_QUOTES, 'UTF-8'); ?></h1>
      <a href="mesa.php" class="btn btn-default" style="font-weight:600;">Voltar às Mesas</a>
    </header>

    <section class="siva-metric-row">
      <div class="siva-metric-card is-amber">
        <div class="siva-metric-icon"><i class="fa fa-percent"></i></div>
        <div class="siva-metric-body">
          <div class="siva-metric-label">IVA (16%)</div>
          <div class="siva-metric-value" id="header-iva">0.00 MT</div>
        </div>
      </div>

      <div class="siva-metric-card is-green">
        <div class="siva-metric-icon"><i class="fa fa-calculator"></i></div>
        <div class="siva-metric-body">
          <div class="siva-metric-label">Subtotal</div>
          <div class="siva-metric-value" id="header-subtotal">0.00 MT</div>
        </div>
      </div>

      <div class="siva-metric-card is-navy">
        <div class="siva-metric-icon"><i class="fa fa-money"></i></div>
        <div class="siva-metric-body">
          <div class="siva-metric-label">Total</div>
          <div class="siva-metric-value" id="header-total">0.00 MT</div>
        </div>
      </div>
    </section>

    <div class="siva-edit-card">
      <?php if(!$mesa_ocupada): ?>
      <div class="alert alert-warning" style="border-radius:9px;">
        <strong><i class="fa fa-exclamation-triangle"></i> Atenção:</strong> A mesa <strong><?php echo $codemesa; ?></strong> está livre.
        <form action="" method="post" style="display:inline;margin-left:8px;">
          <button type="submit" name="btnreativarmesa" class="btn btn-success btn-sm">
            <i class="fa fa-check-circle"></i> Reativar Mesa
          </button>
        </form>
      </div>
      <?php endif; ?>

      <form action="" method="post">
        <div class="siva-cancel-bar">
          <div>
            <strong>Nota:</strong> Para cancelar a conta, primeiro clique no botão <strong>X</strong> na lista da conta para apagar os produtos, depois clique no botão cancelar.
          </div>
          <button type="submit" name="btncancelar" class="btn btn-danger btn-sm" style="font-weight:700;">
            <span class="glyphicon glyphicon-remove"></span> CANCELAR
          </button>
        </div>
        <input type="hidden" name="txtmesa" value="<?php echo $codemesa; ?>">
      </form>

      <form action="" method="post" name="">
        <input type="hidden" name="txt_mesa" value="<?php echo $codemesa; ?>">
        <input type="hidden" class="form-control" name="txtcustomer" value="<?php echo $customer_name;?>" required>
        <input type="hidden" class="form-control pull-right" id="datepicker" name="orderdate" value="<?php echo $order_date;?>">

        <div class="siva-panel">
          <div class="siva-panel-head">Itens Selecionados</div>
          <div style="padding:1rem;overflow-x:auto;">
            <table class="table siva-edit-table" id="producttable">
              <thead>
                <tr>
                  <th style="width:55px;text-align:center;">Ação</th>
                  <th>Produto</th>
                  <th>Stock</th>
                  <th>Preço</th>
                  <th>Unidade</th>
                  <th>Quantidade</th>
                  <th>Subtotal</th>
                  <th class="hidden">T.Iva</th>
                </tr>
              </thead>

              <tbody>
              <?php
              foreach($row_invoice_details as $item_invoice_details){
                $select=$pdo->prepare("select * from tbl_product where pid ='{$item_invoice_details['product_id']}'");
                $select->execute();
                $row_product=$select->fetch(PDO::FETCH_ASSOC);
                $cat = $row_product['pcategory'];
              ?>
                <tr>
                  <td style="text-align:center;">
                    <button type="button" name="remove" class="btn btn-danger btn-sm btnremove"><span class="glyphicon glyphicon-remove"></span></button>
                  </td>
                  <td>
                    <span class="siva-edit-prod-name"><?php echo $row_product['pname']; ?></span>
                    <input type="hidden" class="form-control pname" name="productname[]" value="<?php echo $row_product['pname']; ?>" readonly>
                    <input type="hidden" class="productid" name="productid[]" value="<?php echo $item_invoice_details['product_id']; ?>">
                    <input type="hidden" class="form-control txtivas" name="iva[]" readonly id="txt_txtivas" value="<?php echo $row_product['iva']; ?>">
                  </td>
                  <td><input type="text" class="form-control siva-edit-input siva-locked-field stock" name="stock[]" value="<?php echo $row_product['pstock']; ?>" readonly tabindex="-1" aria-readonly="true" style="width:76px;"></td>
                  <td><input type="text" class="form-control siva-edit-input siva-locked-field price" name="price[]" value="<?php echo $row_product['saleprice']; ?>" readonly tabindex="-1" aria-readonly="true" style="width:92px;"></td>
                  <td>
                    <select class="form-control siva-edit-input unidade" name="unidade[]" style="width:112px;">
                      <option value="un" <?php echo (fmod($item_invoice_details['qty'], 1) == 0) ? 'selected' : ''; ?>>Unidade</option>
                      <option value="kg" <?php echo (fmod($item_invoice_details['qty'], 1) != 0) ? 'selected' : ''; ?>>Kg</option>
                    </select>
                  </td>
                  <td><input type="number" min="<?php echo (fmod($item_invoice_details['qty'], 1) == 0) ? '1' : '0.01'; ?>" step="<?php echo (fmod($item_invoice_details['qty'], 1) == 0) ? '1' : '0.01'; ?>" max="<?php echo $row_product['pstock']; ?>" class="form-control siva-edit-input qty" name="qty[]" value="<?php echo (fmod($item_invoice_details['qty'], 1) == 0) ? intval($item_invoice_details['qty']) : $item_invoice_details['qty']; ?>" style="width:88px;font-family:'JetBrains Mono',monospace;text-align:center;"></td>
                  <td><input type="text" class="form-control siva-edit-input siva-locked-field total" name="total[]" value="<?php echo $row_product['saleprice']*$item_invoice_details['qty']; ?>" readonly tabindex="-1" aria-readonly="true" style="width:105px;"></td>
                  <td class="hidden"><input type="text" class="form-control totaliva" name="totaliva[]" value="<?php echo $item_invoice_details['t_iva']; ?>" readonly></td>
                </tr>
              <?php } ?>
              </tbody>
            </table>
          </div>
        </div>

        <div class="form-group hidden">
          <input type="text" class="form-control txtiva" name="txtiva" id="txtiva" required readonly>
          <input type="number" class="form-control" name="txt_subtotal" required readonly id="txt_subtotal" value="<?php echo $subtotal; ?>">
          <input type="text" class="form-control" value="<?php echo $total?>" name="txttotal" id="txttotal" required readonly>
        </div>

        <div class="siva-edit-actions">
          <input type="submit" name="btnupdateorder" value="ACTUALIZAR" class="siva-btn-update">
          <a href="add.php?id=<?php echo $id;?>&m=<?php echo $codemesa;?>" style="text-decoration:none;">
            <button type="button" name="add" value="" class="siva-btn-additem btnadd">
              <span class="glyphicon glyphicon-plus"></span>
              <span>ADICIONAR</span>
            </button>
          </a>
        </div>
      </form>
    </div>
  </div>
</div>

<script>
    $('#datepicker').datepicker({
        autoclose: true
    });

    $('input[type="checkbox"].minimal-red, input[type="radio"].minimal-red').iCheck({
        checkboxClass: 'icheckbox_minimal-red',
        radioClass: 'iradio_minimal-red'
    })

    $(document).ready(function(){
        $(document).on('click', '.btn-add-product', function(){
            try {
                var productCard = $(this).closest('.product-card');
                var productId = productCard.data('id');
                var productName = productCard.data('name');
                var productPrice = productCard.data('price');
                var productStock = productCard.data('stock');
                var productIva = productCard.data('iva');

                if (!productId || !productName) {
                    alert('Dados do produto incompletos. Por favor, tente novamente.');
                    return;
                }

                if ($('#producttable tbody').length === 0) {
                    $('#producttable').append('<tbody></tbody>');
                }

                var exists = false;
                $('#producttable tbody tr').each(function() {
                    var existingId = $(this).find('.productid').val();
                    if (existingId == productId) {
                        var qtyInput = $(this).find('.qty');
                        var currentQty = parseInt(qtyInput.val());
                        if (currentQty < productStock) {
                            qtyInput.val(currentQty + 1);
                            qtyInput.trigger('change');
                        } else {
                            alert("A quantidade máxima disponível em estoque foi atingida!");
                        }
                        exists = true;
                        return false;
                    }
                });

                if (!exists) {
                    var html = '';
                    html += '<tr>';
                    html += '<td style="text-align:center;"><button type="button" name="remove" class="btn btn-danger btn-sm btnremove"><span class="glyphicon glyphicon-remove"></span></button></td>';
                    html += '<td><span class="siva-edit-prod-name">' + productName + '</span><input type="hidden" class="form-control pname" name="productname[]" value="' + productName + '" readonly><input type="hidden" class="productid" name="productid[]" value="' + productId + '"></td>';
                    html += '<td><input type="text" class="form-control siva-edit-input siva-locked-field stock" name="stock[]" value="' + productStock + '" readonly tabindex="-1" aria-readonly="true" style="width:76px;"></td>';
                    html += '<td><input type="text" class="form-control siva-edit-input siva-locked-field price" name="price[]" value="' + productPrice + '" readonly tabindex="-1" aria-readonly="true" id="txt_price" style="width:92px;"></td>';
                    html += '<td><select class="form-control siva-edit-input unidade" name="unidade[]" style="width:112px;"><option value="un">Unidade</option><option value="kg">Kg</option></select></td>';
                    html += '<td><input type="number" min="0.01" step="0.01" max="' + productStock + '" class="form-control siva-edit-input qty" name="qty[]" value="1"></td>';
                    html += '<td><input type="text" class="form-control siva-edit-input siva-locked-field total" name="total[]" value="' + productPrice + '" readonly tabindex="-1" aria-readonly="true" style="width:105px;"></td>';
                    html += '<td class="hidden"><input type="text" class="form-control totaliva" name="totaliva[]" value="' + (productPrice * productIva / 100) + '" readonly></td>';

                    $('#producttable tbody').append(html);
                }

                calculate(0,0);
            } catch(e) {
                alert('Erro ao adicionar produto: ' + e.message);
            }
        });

        $('.productidedit').select2();

        $(".productidedit").on('change', function(e){
            var productid = this.value;
            var tr=$(this).parent().parent();
            $.ajax({
                url:"getproduct.php",
                method:"get",
                data:{id:productid},
                success:function(data){
                    tr.find(".pname").val(data["pname"]);
                    tr.find(".stock").val(data["pstock"]);
                    tr.find(".price").val(data["saleprice"]);
                    tr.find(".txtivas").val(data["iva"]);
                    tr.find(".qty").val(1);
                    tr.find(".total").val(tr.find(".qty").val() * tr.find(".price").val());
                    tr.find('.totaliva').val(parseFloat(tr.find(".txtivas").val())*parseFloat(tr.find(".total").val()));
                    calculate(0,0);
                }
            });
        });

        calculate(0,0);

        $(document).on('click','.btnremove',function(){
            $(this).closest('tr').remove();
            calculate(0,0);
            $("#txtpaid").val("");
            $("#txtdue").val("");
        });

        $(document).on('change', '.unidade', function(){
            var tr = $(this).closest('tr');
            var qtyInput = tr.find('.qty');
            var unidade = $(this).val();

            if(unidade === 'kg') {
                qtyInput.attr('step', '0.01');
                qtyInput.attr('min', '0.01');
            } else {
                qtyInput.attr('step', '1');
                qtyInput.attr('min', '1');
                var currentVal = parseFloat(qtyInput.val());
                if(currentVal % 1 !== 0) {
                    qtyInput.val(Math.round(currentVal));
                }
            }
            qtyInput.trigger('change');
        });

        $("#producttable").delegate(".qty","keyup change" ,function(){
            var quantity = $(this);
            var tr = $(this).parent().parent();

            if((quantity.val()-0)>(tr.find(".stock").val()-0) ){
                alert("A quantidade a ser vendida não se encontra disponivel no Stock");
                quantity.val(1);
                tr.find(".total").val(quantity.val() * tr.find(".price").val());
                tr.find('.totaliva').val( tr.find(".txtivas").val() * tr.find(".total").val());
                calculate(0,0);
            }else{
                tr.find(".total").val(quantity.val() * tr.find(".price").val());
                tr.find('.totaliva').val( tr.find(".txtivas").val() * tr.find(".total").val());
                calculate(0,0);
            }
        });

        function calculate(dis,paid){
            var subtotal=0;
            var iva=0;
            var discount = dis;
            var net_total=0;
            var paid_amt=paid;
            var due=0;

            $(".total").each(function(){
                subtotal = subtotal+($(this).val()*1);
            })

            $(".totaliva").each(function(){
                iva = iva+($(this).val()*1);
            })

            net_total=subtotal+iva;
            net_total=net_total-discount;
            due=net_total-paid_amt;

            $("#txt_subtotal").val(subtotal.toFixed(2));
            $("#txttotal").val(net_total.toFixed(2));
            $("#txtdiscount").val(discount);
            $("#txtdue").val(due.toFixed(2));
            $("#txtiva").val(iva.toFixed(2));

            $("#header-iva").text(iva.toFixed(2) + " MT");
            $("#header-subtotal").text(subtotal.toFixed(2) + " MT");
            $("#header-total").text(net_total.toFixed(2) + " MT");
        }

        $("#txtdiscount").keyup(function(){
            var discount = $(this).val();
            calculate(discount,0);
        });

        $("#txtpaid").keyup(function(){
            var paid = $(this).val();
            var discount = $("#txtdiscount").val();
            calculate(discount,paid);
        });
    });
</script>

<?php include_once 'footer.php'; ?>
