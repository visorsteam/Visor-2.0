<?php
include_once '../dbconnect.php';
include_once '../conexao.php';
require_once '../dompdf/autoload.inc.php';
use Dompdf\Dompdf;

$id = intval($_GET['id'] ?? 0);
if ($id == 0) { die("ID inválido"); }

$sql3 = mysqli_query($mysqli,"SELECT * FROM empresa LIMIT 1");
$res3 = mysqli_fetch_array($sql3);
$nome_db = $res3['nome'];
$nuit_db = $res3['nuit'];
$contacto_db = $res3['contacto'];
$endereco_db = $res3['endereco'] ?? 'N/A';
$logo_path = $_SERVER['DOCUMENT_ROOT'].'/sivaerpV2-main/images/maphezu.png'; 

$stmt_inv = $pdo->prepare("SELECT * FROM inventario WHERE id = ?");
$stmt_inv->execute([$id]);
$inv = $stmt_inv->fetch(PDO::FETCH_ASSOC);
if(!$inv){ die("Inventário não encontrado"); }

$tipo_label = $inv['tipo'] ?? 'produtos';
$numero_label = isset($inv['numero']) && $inv['numero'] > 0 ? str_pad($inv['numero'],2,'0',STR_PAD_LEFT) : $inv['id'];

// CORRIGIDO - Esperado = Sistema (quebra já descontada no pstock)
$sql_itens = "SELECT i.qtd_fisica as qtd_fisica_real, i.*, p.pid as codigo, p.pname as nome, 
              i.qtd_sistema as qtd_esperada,
              (i.qtd_fisica - i.qtd_sistema) as diferenca_qtd,
              ((i.qtd_fisica - i.qtd_sistema) * i.custo_unitario) as diferenca_valor,
              (i.qtd_sistema + i.diferenca_ajustada) as qtd_final_corrigida,
              (i.diferenca_ajustada * i.custo_unitario) as valor_ajustado,
              (i.qtd_quebra_registada * i.custo_unitario) as valor_quebra
              FROM inventario_itens i 
              JOIN tbl_product p ON i.produto_id = p.pid 
              WHERE i.inventario_id = ? 
              ORDER BY p.pname ASC";
$stmt_itens = $pdo->prepare($sql_itens);
$stmt_itens->execute([$id]);
$itens = $stmt_itens->fetchAll(PDO::FETCH_ASSOC);

$total_quebras = 0;
$total_diferenca = 0;
// === ADICIONADO: Totais separados (+) e (-) ===
$total_diferenca_positiva = 0;
$total_diferenca_negativa = 0;
foreach ($itens as $item) {
    $total_quebras += $item['valor_quebra'];
    if(intval($item['diferenca_ajustada']) != 0){
        $total_diferenca += $item['valor_ajustado'];
        $valor_para_soma = $item['valor_ajustado'];
    } else {
        $total_diferenca += $item['diferenca_valor'];
        $valor_para_soma = $item['diferenca_valor'];
    }
    // === ADICIONADO: Separa positiva e negativa ===
    if($valor_para_soma > 0){
        $total_diferenca_positiva += $valor_para_soma;
    } elseif($valor_para_soma < 0){
        $total_diferenca_negativa += $valor_para_soma;
    }
}
$total_perda = $total_quebras - $total_diferenca;

$mes=date('m'); $dia=date('d'); $ano=date('Y');
$meses = ['01'=>'Janeiro','02'=>'Fevereiro','03'=>'Março','04'=>'Abril','05'=>'Maio','06'=>'Junho','07'=>'Julho','08'=>'Agosto','09'=>'Setembro','10'=>'Outubro','11'=>'Novembro','12'=>'Dezembro'];
$mes_ext = $meses[$mes] ?? $mes;
$data_impressao = date('d/m/Y H:i');

$html = '<!DOCTYPE html><html><head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8"/>
<style>
    body { font-family: DejaVu Sans, sans-serif; font-size: 10px; margin: 20px; }
    .text-center { text-align: center; }
    .text-right { text-align: right; }
    .bold { font-weight: bold; }
    .uppercase { text-transform: uppercase; }
    .logo-container { text-align: center; margin-bottom: 5px; } 
    .logo { width: 90px; display: inline-block; }
    .empresa-nome { font-size: 16px; margin: 0; padding: 0; line-height: 1.2; }
    .empresa-dados { font-size: 10px; line-height: 1.4; margin-top: 3px; margin-bottom: 5px; text-align: left; }
    .titulo-doc { font-size: 14px; margin: 5px 0 3px 0; }
    table { width: 100%; border-collapse: collapse; font-size: 8.5px; margin-top: 10px; }
    table, th, td { border: 1px solid #000; padding: 3px; }
    th { background-color: #d9e2f3; text-align: center; font-weight: bold; }
    .danger { background-color: #f2dede; }
    .success { background-color: #dff0d8; }
    tfoot tr { background-color: #f5f5f5; }
    .lead { font-size: 10px; }
    .nota { font-size: 8px; margin-top: 10px; border: 1px solid #000; padding: 6px; background-color: #fff9c4; line-height: 1.4; }
    #footer { position: fixed; bottom: -15px; left: 0; right: 0; height: 30px; font-size: 8px; border-top: 1px solid #ccc; }
    #footer .page:after{ content: "Página " counter(page) " de " counter(pages); }
    #footer .data-imp { position: absolute; left: 0; }
    #footer .sistema { position: absolute; right: 0; }
</style>
</head><body>';

$html .= '<div class="logo-container">';
if(file_exists($logo_path)){
    $type = pathinfo($logo_path, PATHINFO_EXTENSION);
    $data = file_get_contents($logo_path);
    $base64 = 'data:image/' . $type . ';base64,' . base64_encode($data);
    $html .= '<img src="'.$base64.'" class="logo">';
}
$html .= '<div class="empresa-nome bold">'.$nome_db.'</div></div>';
$html .= '<div class="empresa-dados">NUIT: '.$nuit_db.'<br>Contacto: '.$contacto_db.'<br>Localização: '.$endereco_db.'</div>';
$html .= '<div class="text-center titulo-doc bold uppercase">Relatório de Inventário de '.strtoupper($tipo_label).' - Ref. Nº'.$numero_label.'</div>';
$html .= '<div class="text-center" style="margin-bottom:15px;">Período: '.date('d/m/Y H:i', strtotime($inv['data_inicio'])).' até '.($inv['data_fim'] ? date('d/m/Y H:i', strtotime($inv['data_fim'])) : 'EM ABERTO').'</div>';

$html .= '<table>';  
$html .= '<thead><tr>
<th width="45" class="bold">Código</th>
<th class="bold">Produto</th>
<th width="55" class="bold">Custo MT</th>
<th width="45" class="bold">Sistema</th>
<th width="45" class="bold">Quebras</th>
<th width="45" class="bold">Q. Física</th>
<th width="45" class="bold">Dif Qtd</th>
<th width="45" class="bold">Ajuste</th>
<th width="45" class="bold">Stock Final</th>
<th width="65" class="bold">Dif Valor MT</th>
</tr></thead><tbody>';

foreach($itens as $item){
    $row_class = $item['diferenca_qtd'] < 0 ? 'danger' : ($item['diferenca_qtd'] > 0 ? 'success' : '');
    $ajuste_qtd = intval($item['diferenca_ajustada']);
    $ajuste_txt = $ajuste_qtd == 0 ? '-' : ($ajuste_qtd > 0 ? '+'.$ajuste_qtd : $ajuste_qtd);
    
    // Q.FISICA DIRETO DO BANCO - SEM FORMULA
    $q_fisica_banco = $item['qtd_fisica_real']; 
    $stock_final = $item['qtd_final_corrigida'];
    
    if($ajuste_qtd != 0){
        $dif_valor_mt = $item['valor_ajustado'];
    } else {
        $dif_valor_mt = $item['diferenca_valor'];
    }

    $html .= '<tr class="'.$row_class.'">';
    $html .= '<td class="text-center">'.$item['codigo'].'</td>';
    $html .= '<td>'.$item['nome'].'</td>';
    $html .= '<td class="text-right">'.number_format($item['custo_unitario'],2,',','.').'</td>';
    $html .= '<td class="text-center">'.$item['qtd_sistema'].'</td>';
    $html .= '<td class="text-center">'.$item['qtd_quebra_registada'].'</td>';
    $html .= '<td class="text-center bold">'.$q_fisica_banco.'</td>';
    $html .= '<td class="text-center bold">'.($item['diferenca_qtd'] > 0 ? '+' : '').$item['diferenca_qtd'].'</td>';
    $html .= '<td class="text-center bold">'.$ajuste_txt.'</td>';
    $html .= '<td class="text-center bold">'.$stock_final.'</td>';
    $html .= '<td class="text-right bold">'.number_format($dif_valor_mt,2,',','.').'</td>';
    $html .= '</tr>';
}
$html .= '</tbody>';

$html .= '<tfoot>';
$html .= '<tr><td colspan="9" class="text-left bold">1. Total Quebras:</td><td class="text-right bold">'.number_format($total_quebras,2,',','.').' MT</td></tr>';
$html .= '<tr><td colspan="9" class="text-left bold">2. Total Diferença:</td><td class="text-right bold">'.number_format($total_diferenca,2,',','.').' MT</td></tr>';
// === ADICIONADO: Duas linhas separadas (+) e (-) ===
$html .= '<tr><td colspan="9" class="text-left bold">2.1. Excesso (+):</td><td class="text-right bold">'.number_format($total_diferenca_positiva,2,',','.').' MT</td></tr>';
$html .= '<tr><td colspan="9" class="text-left bold">2.2. Falta (-):</td><td class="text-right bold">'.number_format($total_diferenca_negativa,2,',','.').' MT</td></tr>';
$html .= '<tr><td colspan="9" class="text-left bold lead">3. PERDA REAL = 1 - 2:</td><td class="text-right bold lead">'.number_format($total_perda,2,',','.').' MT</td></tr>';
$html .= '</tfoot>';
$html .= '</table>';

$html .= '<div class="nota">
<b>NOTA:</b> No cálculo da Perda Real, as perdas são compensadas pelo excesso existente após o ajuste.
</div><br><br>';

$html .= '<div class="text-center">'.$nome_db.', aos '.$dia.' de '.$mes_ext.' de '.$ano.'<br><br><br>O RESPONSÁVEL<br><br>_________________________________</div>';
$html .= '<div id="footer"><span class="data-imp">Impresso em: '.$data_impressao.'</span><span class="sistema">SiVA Software - Todos direitos reservados'.'</span><span class="page" style="text-align:center; display:block;"></span></div>';    
$html .= '</body></html>';

$options = new \Dompdf\Options();
$options->set('isRemoteEnabled', true);
$options->set('defaultFont', 'DejaVu Sans');
$dompdf = new Dompdf($options);
$dompdf->loadHtml($html, 'UTF-8');
$dompdf->setPaper('A4','landscape');
$dompdf->render();
$dompdf->stream("Inventario_".strtoupper($tipo_label)."_".$numero_label.".pdf", array("Attachment" => false));
?>