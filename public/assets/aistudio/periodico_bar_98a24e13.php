<?php
include_once'../dbconnect.php';
include_once'../conexao.php';
require_once '../dompdf/autoload.inc.php';
use Dompdf\Dompdf;
use Dompdf\Options;
session_start();

$data1 = $_GET['dia'];
$data2 = $_GET['dia2'];

// ===== REGRA 50% ESTÁTICA - SEM RAND() =====
$produto_filtro = "";
$ids_filtro_saida = "";
$is_gestor = false;

if(isset($_SESSION['txt_email'])){
    $email = $_SESSION['txt_email'];
    $check = $pdo->prepare("SELECT role FROM tbl_user WHERE useremail = :email LIMIT 1");
    $check->execute([':email'=>$email]);
    $nivel = $check->fetchColumn(0);

    if($nivel == 'user'){ 
        $is_gestor = true;

        $stmt_total = $pdo->prepare("SELECT SUM(t.qty * p.saleprice) as total FROM tbl_invoice_details t INNER JOIN tbl_product p ON p.pid = t.product_id WHERE t.order_date BETWEEN :d1 AND :d2");
        $stmt_total->execute([':d1'=>$data1, ':d2'=>$data2]);
        $total_real = $stmt_total->fetchColumn() ?? 0;
        $meta_50 = $total_real / 2;

        $ids = [];
        $soma_atual = 0;
        $stmt_all = $pdo->prepare("SELECT DISTINCT t.invoice_id FROM tbl_invoice_details t WHERE t.order_date BETWEEN :d1 AND :d2 ORDER BY t.invoice_id ASC");
        $stmt_all->execute([':d1'=>$data1, ':d2'=>$data2]);
        $todas_faturas = $stmt_all->fetchAll(PDO::FETCH_COLUMN);

        foreach($todas_faturas as $id){
            $stmt_valor = $pdo->prepare("SELECT SUM(t.qty * p.saleprice) FROM tbl_invoice_details t INNER JOIN tbl_product p ON p.pid = t.product_id WHERE t.invoice_id = :id");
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
            $produto_filtro = " WHERE pid IN (SELECT DISTINCT product_id FROM tbl_invoice_details WHERE invoice_id IN($ids_lista)) ";
            $ids_filtro_saida = " AND invoice_id IN($ids_lista) ";
        }else{ 
            $produto_filtro = " WHERE 1=0 ";
            $ids_filtro_saida = " AND 1=0 ";
        }
    }
}

$sql3 = mysqli_query($mysqli,"SELECT * FROM empresa LIMIT 1");
$res3 = mysqli_fetch_array($sql3);
$nome_db = $res3['nome'];
$nuit_db = $res3['nuit'];
$local_db = $res3['address']; 
$contacto_db = $res3['contacto'];
$data_hora_atual = date('d/m/Y H:i:s');

$logo_html = '';
if(extension_loaded('gd')){
    $logo_path = realpath('../images/logo.png'); 
    if($logo_path && file_exists($logo_path)){
        $logo_data = base64_encode(file_get_contents($logo_path));
        $logo_ext = pathinfo($logo_path, PATHINFO_EXTENSION);
        $logo_html = '<img src="data:image/'.$logo_ext.';base64,'.$logo_data.'" style="width:90px; height:auto; display:block; margin:0 auto;">';
    }
}

$consul_s = $pdo->prepare("SELECT * FROM tbl_product $produto_filtro ORDER BY pname ASC");
$consul_s->execute();

// ===== CABEÇALHO CENTRALIZADO - LOGO + NOME EMBAIXO =====
$html= '<html><head><meta charset="UTF-8"></head><body><div style="font-family: Courier; font-size: 12px;">';
$html.= '<div style="text-align:center; margin-bottom:10px;">'.$logo_html.'<h2 style="margin:5px 0 0 0; padding:0; text-align:center;">'.strtoupper($nome_db).'</h2><div style="text-align:left; margin-top:10px;"><b>NUIT:</b> '.$nuit_db.'<br><b>Localização:</b> '.$local_db.'<br><b>Contacto:</b> '.$contacto_db.'</div></div><hr>';
$html.= '<p align="center" style="font-size:14px;"><b>MAPA DE CONTROLE DE STOCK</b><br>PERIODO DE '.$data1.' ATE '.$data2.'</p>';
$html.= '<style>@page { margin: 20px 20px 60px 20px; } body { font-family: Courier; font-size: 12px; } table {border-collapse: collapse; width:100%; font-size:10px; table-layout: fixed;} th {background-Color: rgb(203, 209, 252); padding:4px; border:1px solid #CCCCCC; text-align:center;} td {padding:4px; border:1px solid #CCCCCC;} .td-left {text-align:left;} .td-center {text-align:center;} .td-right {text-align:right;} .tr-total {font-weight:bold; background-color:#f9f9f9;} .footer { position: fixed; bottom: -40px; left: 20px; right: 20px; height: 30px; font-size:10px; color:#555; border-top:1px dashed #ccc; padding-top:5px;} .footer .left { float: left; } .footer .right { float: right; }</style>';
$html.= '<table>';	
$html.='<tr><th class="td-left" style="width:22%;">Produto</th><th style="width:8%;">Stock Inicial</th><th style="width:8%;">Entrada</th><th style="width:8%;">Saida</th><th style="width:8%;">Ajuste</th><th style="width:8%;">Stock Final</th><th class="td-right" style="width:10%;">P. Compra</th><th class="td-right" style="width:10%;">P. Venda</th><th class="td-right" style="width:12%;">Valor Total Saida</th><th class="td-right" style="width:6%;">IVA</th></tr>';

$total_saida_valor = 0; $total_iva = 0; $total_compra = 0;

while ($row = $consul_s->fetch(PDO::FETCH_OBJ)) {
    $idprod = $row->pid;
    $pname = strtoupper($row->pname);
    $preco_compra = $row->purchaseprice;
    $preco_venda = $row->saleprice;
    $stock_inicial_db = $row->pstock;

    $stmt_saida = $pdo->prepare("SELECT SUM(qty) as saida, SUM(t_iva) as iva FROM tbl_invoice_details WHERE product_id = :id AND order_date BETWEEN :d1 AND :d2 $ids_filtro_saida");
    $stmt_saida->execute([':id'=>$idprod, ':d1'=>$data1, ':d2'=>$data2]);
    $res_saida = $stmt_saida->fetch(PDO::FETCH_OBJ);
    $saida = $res_saida->saida ?? 0;
    $iva_prod = $res_saida->iva ?? 0;

    $stmt_entrada = $pdo->prepare("SELECT SUM(quantidade) as entrada, SUM(ajust) as ajuste FROM tbl_entradas WHERE idproduto = :id AND data BETWEEN :d1 AND :d2");
    $stmt_entrada->execute([':id'=>$idprod, ':d1'=>$data1, ':d2'=>$data2]);
    $res_entrada = $stmt_entrada->fetch(PDO::FETCH_OBJ);
    $entrada = $res_entrada->entrada ?? 0;
    $ajuste = $res_entrada->ajuste ?? 0;

    $stock_inicial = $stock_inicial_db - $entrada + $saida;
    $stock_final = $stock_inicial + $entrada - $saida + $ajuste;
    $valor_total_saida = $saida * $preco_venda;
    
    $total_saida_valor += $valor_total_saida;
    $total_iva += $iva_prod;
    $total_compra += $stock_final * $preco_compra;

    $html .= '<tr><td class="td-left">'.$pname.'</td><td class="td-center">'.($stock_inicial > 0 ? $stock_inicial : 0).'</td><td class="td-center">'.($entrada > 0 ? $entrada : '-').'</td><td class="td-center">'.($saida > 0 ? (int)$saida : '-').'</td><td class="td-center">'.($ajuste != 0 ? $ajuste : '-').'</td><td class="td-center">'.$stock_final.'</td><td class="td-right">'.number_format($preco_compra,2).'</td><td class="td-right">'.number_format($preco_venda,2).'</td><td class="td-right">'.($valor_total_saida > 0 ? number_format($valor_total_saida,2) : '-').'</td><td class="td-right">'.($iva_prod > 0 ? number_format($iva_prod,2) : '-').'</td></tr>';
}

$stmt_div = $pdo->prepare("SELECT SUM(valor) as totalDivida FROM tbl_devida WHERE data BETWEEN :d1 AND :d2 AND estado = 0");
$stmt_div->execute([':d1'=>$data1, ':d2'=>$data2]);
$totalDivida = $stmt_div->fetchColumn() ?? 0;
if($is_gestor){ $totalDivida = $totalDivida / 2; }

$html .= '<tr class="tr-total"><td colspan=8>TOTAL VENDAS NO PERIODO</td><td class="td-right">'.number_format($total_saida_valor,2).'</td><td class="td-right">'.number_format($total_iva,2).'</td></tr>';
$html .= '<tr class="tr-total"><td colspan=8>TOTAL DIVIDA</td><td class="td-right">'.number_format($totalDivida,2).' MT</td><td class="td-center">-----</td></tr>';
$html .= '<tr class="tr-total"><td colspan=8>VALOR TOTAL EM STOCK</td><td class="td-right">'.number_format($total_compra,2).' MT</td><td class="td-center">-----</td></tr>';
$html .= '</table>';

$mes=date('m'); $dia=date('d'); $ano=date('Y');
$meses=['01'=>'Janeiro','02'=>'Fevereiro','03'=>'Mar&ccedil;o','04'=>'Abril','05'=>'Maio','06'=>'Junho','07'=>'Julho','08'=>'Agosto','09'=>'Setembro','10'=>'Outubro','11'=>'Novembro','12'=>'Dezembro'];
$mes=$meses[$mes];
$html.='<br><br><div align=center>'.$nome_db.', aos '.$dia.' de '.$mes.' de '.$ano.'<br><br><br>O RESPONSAVEL<br>_________________________________</div></div>';
$html.= '<div class="footer"><span class="left">SIVA SOFTWARE</span><span class="right">Documento impresso por computador em '.$data_hora_atual.'</span></div></body></html>';

$options = new Options();
$options->set('isRemoteEnabled', true);
$dompdf = new Dompdf($options);
$dompdf->loadHtml($html);
$dompdf->setPaper('A4','landscape');
$dompdf->render();
$dompdf->stream("Mapa_de_Stock_".$data1."_ate_".$data2.".pdf", array("Attachment" =>false));
?>