<?php
include_once'../dbconnect.php';
include_once'../conexao.php';
require_once '../dompdf/autoload.inc.php';
use Dompdf\Dompdf;
use Dompdf\Options;
session_start();

$data1 = $_GET['dia'];
$data2 = $_GET['dia2'];

// ===== BLOCO 50% GESTOR ESTÁTICO =====
$datas_filtro = " order_date BETWEEN :data1 AND :data2 ";
$is_gestor = false;
if(isset($_SESSION['txt_email'])){
    $email = $_SESSION['txt_email'];
    $check = $pdo->prepare("SELECT role FROM tbl_user WHERE useremail = :email LIMIT 1");
    $check->execute([':email'=>$email]);
    $nivel = $check->fetchColumn(0);
    if($nivel == 'user'){
        $is_gestor = true;
        
        $stmt_total = $pdo->prepare("SELECT SUM(p.saleprice * t.qty) as total FROM tbl_invoice_details t INNER JOIN tbl_product p ON p.pid = t.product_id WHERE t.order_date BETWEEN :d1 AND :d2");
        $stmt_total->execute([':d1'=>$data1, ':d2'=>$data2]);
        $total_real_venda = $stmt_total->fetchColumn() ?? 0;
        $meta_50 = $total_real_venda / 2;

        $ids = [];
        $soma_atual = 0;
        $stmt_all = $pdo->prepare("SELECT DISTINCT t.invoice_id FROM tbl_invoice_details t WHERE t.order_date BETWEEN :d1 AND :d2 ORDER BY t.invoice_id ASC");
        $stmt_all->execute([':d1'=>$data1, ':d2'=>$data2]);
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
            $ids_lista = implode(",",$ids);
            $datas_filtro = " invoice_id IN($ids_lista) AND order_date BETWEEN :data1 AND :data2 ";
        }else{ 
            $datas_filtro = " 1=0 "; 
        }
    }
}

$consul_s = $pdo->prepare("SELECT p.pname, SUM(t.qty) as qty, SUM(p.saleprice * t.qty) as venda, SUM(p.purchaseprice * t.qty) as compra, SUM((p.saleprice * t.qty) - (p.purchaseprice * t.qty)) as lucrototal FROM tbl_invoice_details t INNER JOIN tbl_product p ON p.pid = t.product_id WHERE $datas_filtro GROUP BY p.pname");
$consul_s->execute(['data1' => $data1, 'data2' => $data2]);

$sql3 = mysqli_query($mysqli,"SELECT * FROM empresa LIMIT 1");
$res3 = mysqli_fetch_array($sql3);
$nome_db = $res3['nome'];
$nuit_db = $res3['nuit'];
$local_db = $res3['address']; 

$select1=$pdo->prepare("SELECT SUM((p.saleprice * t.qty) - (p.purchaseprice * t.qty)) as soma, SUM(p.purchaseprice * t.qty) as compra, SUM(p.saleprice * t.qty) as venda FROM tbl_invoice_details t INNER JOIN tbl_product p ON p.pid = t.product_id WHERE $datas_filtro");
$select1->execute(['data1' => $data1, 'data2' => $data2]);
$row=$select1->fetch(PDO::FETCH_OBJ);
$net_total_lucros=$row->soma; $net_compra =$row->compra; $net_venda =$row->venda;

$select=$pdo->prepare("SELECT sum(subtotal) as total,count(invoice_id) as invoice from tbl_invoice  where $datas_filtro");
$select->execute(['data1' => $data1, 'data2' => $data2]);
$row=$select->fetch(PDO::FETCH_OBJ);
$net_total=$row->total;

$select2 = $pdo->prepare("SELECT SUM(p.saleprice * t.qty) as venda1, SUM(p.purchaseprice * t.qty) as compra1, SUM(t.qty) as quantidadesV FROM tbl_invoice_details t INNER JOIN tbl_product p ON p.pid = t.product_id WHERE $datas_filtro");
$select2->execute(['data1' => $data1, 'data2' => $data2]);
$row=$select2->fetch(PDO::FETCH_OBJ);
$net_total_vendas=$row->venda1; $net_total_compras =$row->compra1; $net_qtd_vendidas =$row->quantidadesV;

$data_hora_atual = date('d/m/Y H:i:s');

$logo_html = '';
if(extension_loaded('gd')){
    $logo_path = realpath('../images/logo.png'); 
    if($logo_path && file_exists($logo_path)){
        $logo_data = base64_encode(file_get_contents($logo_path));
        $logo_ext = pathinfo($logo_path, PATHINFO_EXTENSION);
        $logo_html = '<img src="data:image/'.$logo_ext.';base64,'.$logo_data.'" style="width:110px; height:auto; display:block; margin:0 auto;">';
    }
}

$html= '<html><head><meta charset="UTF-8"></head><body>';
$html.= '<div style="font-family: Courier; font-size: 12px;">';

// ===== CABEÇALHO CENTRALIZADO =====
$html.= '<div style="text-align:center; margin-bottom:10px;">
'.$logo_html.'
<h2 style="margin:5px 0 0 0; padding:0; text-align:center;">'.strtoupper($nome_db).'</h2>
<div style="text-align:left; margin-top:10px;">
    <b>NUIT:</b> '.$nuit_db.'<br>
    <b>Endereço:</b> '.$local_db.'
</div>
</div><hr>';

$html.= '<p align="center" style="font-size:14px; margin-top:5px;"><b>MAPA DE CONTROLE DE VENDAS</b><br>REFERENTE AO PERIODO DE '.$data1.' ATE '.$data2.'</p>';
if($is_gestor){ $html .= '<p align="center" style="color:red; font-size:12px;"> </p>'; }

$html.= '<style>
@page { margin: 20px 20px 60px 20px; }
body { font-family: Courier; font-size: 12px; }
table {border-collapse: collapse; width:100%; font-size:11px; table-layout: fixed;}
th {background-Color: rgb(203, 209, 252); padding:4px; border:1px solid #CCCCCC;}
td {padding:4px; border:1px solid #CCCCCC; word-wrap: break-word; overflow-wrap: break-word;}
.td-left {text-align:left;}
.td-right {text-align:right;}
.tr-total {font-weight:bold; background-color:#f9f9f9;}
.footer { position: fixed; bottom: -40px; left: 0; right: 0; height: 40px; font-size:10px; color:#555; border-top:1px dashed #ccc; padding-top:5px;}
.footer .left { float: left; }
.footer .right { float: right; }
.conteudo { margin-bottom: 50px; }
</style>';

$html.= '<div class="conteudo">';
$html.= '<table>';	
$html.='<tr>
<th class="td-left" style="width:35%;">Produto</th>
<th class="td-right" style="width:9%;">P. Compra</th>
<th class="td-right" style="width:11%;">Total Compra</th>
<th class="td-right" style="width:9%;">P. Venda</th>
<th class="td-right" style="width:8%;">Qtd</th>
<th class="td-right" style="width:14%;">Total Venda</th>
<th class="td-right" style="width:14%;">Margem</th>
</tr>';

while ($row = $consul_s->fetch(PDO::FETCH_OBJ)) {
    $preco_compra_unitario = $row->qty > 0 ? $row->compra / $row->qty : 0;
    $preco_venda_unitario = $row->qty > 0 ? $row->venda / $row->qty : 0;
    $html .= '<tr>
    <td class="td-left">'.strtoupper($row->pname).'</td>
    <td class="td-right">'.number_format($preco_compra_unitario, 2).'</td>
    <td class="td-right">'.number_format($row->compra, 2).'</td>
    <td class="td-right">'.number_format($preco_venda_unitario, 2).'</td>
    <td class="td-right">'.$row->qty.'</td>
    <td class="td-right">'.number_format($row->venda, 2).'</td>
    <td class="td-right">'.number_format($row->lucrototal, 2).'</td>
    </tr>';
}

$select3 = $pdo->prepare("SELECT SUM(p.purchaseprice * t.qty) as total_compra_sum FROM tbl_invoice_details t INNER JOIN tbl_product p ON p.pid = t.product_id WHERE $datas_filtro");
$select3->execute(['data1' => $data1, 'data2' => $data2]);
$row3 = $select3->fetch(PDO::FETCH_OBJ);
$total_compra_sum = $row3->total_compra_sum;

$html .= '<tr class="tr-total">
<td class="td-left">TOTAL</td>
<td class="td-right">'.number_format($net_total_compras,2).'</td>
<td class="td-right">'.number_format($total_compra_sum,2).'</td>
<td class="td-right">'.number_format($net_total_vendas,2).'</td>
<td class="td-right">'.$net_qtd_vendidas.'</td>
<td class="td-right">'.number_format($net_total,2).'</td>
<td class="td-right">'.number_format($net_total_lucros,2).'</td>
</tr></table>';

$mes=date('m'); $dia=date('d'); $ano=date('Y');
$meses=['01'=>'Janeiro','02'=>'Fevereiro','03'=>'Mar&ccedil;o','04'=>'Abril','05'=>'Maio','06'=>'Junho','07'=>'Julho','08'=>'Agosto','09'=>'Setembro','10'=>'Outubro','11'=>'Novembro','12'=>'Dezembro'];
$mes=$meses[$mes];
$html.='<br><br>
<div align=center>'.$nome_db.', aos '.$dia.' de '.$mes.' de '.$ano.'<br><br><br>O RESPONSAVEL<br>_________________________________________</div>';
$html.= '</div>';

$html.= '<div class="footer">
    <span class="left">SIVA SOFTWARE</span>
    <span class="right">Documento impresso por computador em '.$data_hora_atual.'</span>
</div>';

$html .= '</div></body></html>';

$options = new Options();
$options->set('isRemoteEnabled', true);
$dompdf = new Dompdf($options);
$dompdf->loadHtml($html);
$dompdf->setPaper('A4','landscape');
$dompdf->render();
$dompdf->stream("Relatorio periodico de lucros do dia ".$data1." ate ".$data2.".pdf", array("Attachment" =>false));
?>