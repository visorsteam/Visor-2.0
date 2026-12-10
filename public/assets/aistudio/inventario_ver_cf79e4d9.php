<?php
ob_start(); 
include_once '../dbconnect.php'; 
include_once "../session.php";
include_once 'header.php';

$id = intval($_GET['id'] ?? 0);
if ($id == 0) { die("ID inválido"); }

$stmt_inv = $pdo->prepare("SELECT * FROM inventario WHERE id = ?");
$stmt_inv->execute([$id]);
$inv = $stmt_inv->fetch(PDO::FETCH_ASSOC);
if(!$inv){ die("Inventário não encontrado"); }

$sql_itens = "SELECT i.*, p.pid as codigo, p.pname as nome, p.pcategory,
              i.qtd_sistema as qtd_esperada,
              (i.qtd_fisica - i.qtd_sistema) as diferenca_qtd,
              ((i.qtd_fisica - i.qtd_sistema) * i.custo_unitario) as diferenca_valor,
              (i.qtd_sistema + i.diferenca_ajustada) as qtd_final_corrigida,
              (i.diferenca_ajustada * i.custo_unitario) as valor_ajustado
              FROM inventario_itens i 
              JOIN tbl_product p ON i.produto_id = p.pid 
              WHERE i.inventario_id = ? 
              ORDER BY p.pname ASC";
$stmt_itens = $pdo->prepare($sql_itens);
$stmt_itens->execute([$id]);
$itens = $stmt_itens->fetchAll(PDO::FETCH_ASSOC);

$totais_rodape = ['quebras' => 0, 'diferenca' => 0, 'perda' => 0, 'ajuste_qtd' => 0, 'ajuste_valor' => 0, 'diferenca_positiva' => 0, 'diferenca_negativa' => 0];
foreach ($itens as $item) {
    $totais_rodape['quebras'] += ($item['qtd_quebra_registada'] * $item['custo_unitario']);
    $totais_rodape['diferenca'] += $item['diferenca_valor'];
    $totais_rodape['ajuste_qtd'] += $item['diferenca_ajustada'];
    $totais_rodape['ajuste_valor'] += $item['valor_ajustado'];
    if($item['diferenca_valor'] > 0){
        $totais_rodape['diferenca_positiva'] += $item['diferenca_valor'];
    } elseif($item['diferenca_valor'] < 0){
        $totais_rodape['diferenca_negativa'] += $item['diferenca_valor'];
    }
}
$totais_rodape['perda'] = $totais_rodape['quebras'] + $totais_rodape['diferenca'];
$tipo_label = $inv['tipo'] ?? 'produtos';
$numero_label = isset($inv['numero']) && $inv['numero'] > 0 ? str_pad($inv['numero'],2,'0',STR_PAD_LEFT) : $inv['id'];
?>

<div class="content-wrapper">
  <section class="content-header">
    <h1>RELATÓRIO DE INVENTÁRIO <?= strtoupper($tipo_label)  ?>  - Nº <?= $numero_label ?> 
      <small><?= $inv['status'] == 'fechado' ? 'Fechado em '.date('d/m/Y H:i', strtotime($inv['data_fim'])) : 'Em Aberto' ?></small>
    </h1>
    <div class="pull-right" style="margin-top:10px;">
        <a href="inventario.php?aba=<?= $tipo_label ?>" class="btn btn-default"><i class="fa fa-arrow-left"></i> Voltar</a>
        <a href="inventario_pdf.php?id=<?= $inv['id'] ?>" target="_blank" class="btn btn-danger"><i class="fa fa-file-pdf-o"></i> PDF</a>
        <button onclick="window.print()" class="btn btn-primary"><i class="fa fa-print"></i> Imprimir</button>
    </div>
  </section>

  <section class="content container-fluid">
   <div class="box" style="margin-top: 30px; border: none; border-radius: 10px; overflow: hidden; box-shadow: 0 4px 18px rgba(0,0,0,0.12);">
    <div class="box-header" style="background: linear-gradient(135deg, #0f4c81 0%, #1a73c8 45%, #00a99d 100%); color: #fff; padding: 12px 16px; border-bottom: none;">
      <h3 class="box-title" style="color:#fff; font-weight:700; letter-spacing:0.3px;"><i class="fa fa-clipboard"></i> Resumo - <?= ucfirst($tipo_label) ?>  Nº <?= $numero_label ?></h3>
      <span class="label" style="background: rgba(255,255,255,0.22); color:#fff; float:right; padding:6px 12px; border-radius:20px; font-size:12px;"><?= $inv['status'] == 'fechado' ? 'Fechado' : 'Em Aberto' ?></span>
    </div>
    <div class="box-body" style="background: #f0f6ff; padding: 12px 14px;">
        <div class="row" style="display:flex; flex-wrap:wrap; align-items:center;">
            <div class="col-md-2" style="padding:4px 8px;"><small style="color:#5a6b7c; text-transform:uppercase; font-weight:700; font-size:10px;">ID Sistema</small><br><b style="font-size:13px;">Nº <?= $inv['id'] ?></b></div>
            <div class="col-md-2" style="padding:4px 8px;"><small style="color:#5a6b7c; text-transform:uppercase; font-weight:700; font-size:10px;">Número</small><br><b style="font-size:13px;">Nº <?= $numero_label ?></b></div>
            <div class="col-md-2" style="padding:4px 8px;"><small style="color:#5a6b7c; text-transform:uppercase; font-weight:700; font-size:10px;">Tipo</small><br><b style="font-size:13px;"><?= ucfirst($tipo_label) ?></b></div>
            <div class="col-md-3" style="padding:4px 8px;"><small style="color:#5a6b7c; text-transform:uppercase; font-weight:700; font-size:10px;">Data Início</small><br><b style="font-size:13px;"><?= date('d/m/Y H:i', strtotime($inv['data_inicio'])) ?></b></div>
            <div class="col-md-3" style="padding:4px 8px;"><small style="color:#5a6b7c; text-transform:uppercase; font-weight:700; font-size:10px;">Data Fim</small><br><b style="font-size:13px;"><?= $inv['data_fim'] ? date('d/m/Y H:i', strtotime($inv['data_fim'])) : 'Aberto' ?></b></div>
        </div>
        <!-- === RESUMO COM 6 CAMPOS - TAMANHO REDUZIDO PARA ENQUADRAR === -->
        <div class="row" style="margin-top:10px; display:flex; flex-wrap:wrap; align-items:stretch;">
            <div class="col-md-2" style="padding:4px;"><div style="background:#fff; border-left:3px solid #f39c12; border-radius:6px; padding:8px 9px; box-shadow:0 1px 4px rgba(0,0,0,0.06); height:100%;"><small style="color:#5a6b7c; text-transform:uppercase; font-weight:700; font-size:10px;">Total Quebras</small><br><b style="font-size:13px; color:#e67e22;">MT <?= number_format($inv['total_quebra_valor'], 2, ',', '.') ?></b></div></div>
            <div class="col-md-2" style="padding:4px;"><div style="background:#fff; border-left:3px solid #1a73c8; border-radius:6px; padding:8px 9px; box-shadow:0 1px 4px rgba(0,0,0,0.06); height:100%;"><small style="color:#5a6b7c; text-transform:uppercase; font-weight:700; font-size:10px;">Total Diferença</small><br><b style="font-size:13px; color:#1a73c8;">MT <?= number_format($inv['total_dif_valor'], 2, ',', '.') ?></b></div></div>
            <div class="col-md-2" style="padding:4px;"><div style="background:#fff; border-left:3px solid #27ae60; border-radius:6px; padding:8px 9px; box-shadow:0 1px 4px rgba(0,0,0,0.06); height:100%;"><small style="color:#5a6b7c; text-transform:uppercase; font-weight:700; font-size:10px;">Excesso (+)</small><br><b style="font-size:13px; color:#27ae60;">MT <?= number_format($totais_rodape['diferenca_positiva'], 2, ',', '.') ?></b></div></div>
            <div class="col-md-2" style="padding:4px;"><div style="background:#fff; border-left:3px solid #e74c3c; border-radius:6px; padding:8px 9px; box-shadow:0 1px 4px rgba(0,0,0,0.06); height:100%;"><small style="color:#5a6b7c; text-transform:uppercase; font-weight:700; font-size:10px;">Falta (-)</small><br><b style="font-size:13px; color:#e74c3c;">MT <?= number_format($totais_rodape['diferenca_negativa'], 2, ',', '.') ?></b></div></div>
            <div class="col-md-2" style="padding:4px;"><div style="background:#fff; border-left:3px solid #8e44ad; border-radius:6px; padding:8px 9px; box-shadow:0 1px 4px rgba(0,0,0,0.06); height:100%;"><small style="color:#5a6b7c; text-transform:uppercase; font-weight:700; font-size:10px;">Perda Total</small><br><span class="text-danger"><b style="font-size:13px;">MT <?= number_format($inv['perda_total_valor'], 2, ',', '.') ?></b></span></div></div>
            <div class="col-md-2" style="padding:4px;"><div style="background:#fff; border-left:3px solid #00a99d; border-radius:6px; padding:8px 9px; box-shadow:0 1px 4px rgba(0,0,0,0.06); height:100%;"><small style="color:#5a6b7c; text-transform:uppercase; font-weight:700; font-size:10px;">Itens</small><br><b style="font-size:13px; color:#00a99d;"><?= count($itens) ?> produtos</b></div></div>
        </div>
    </div>
   </div>

   <div class="box">
    <div class="box-body">
        <div style="overflow-x:auto;">
        <table class="table table-bordered table-striped">
          <thead>
            <tr>
              <th>Código</th><th>Produto</th><th>Cat</th><th class="text-right">Custo</th>
              <th class="text-center">Sistema</th><th class="text-center">Quebras</th>
              <th class="text-center">Esperado</th><th class="text-center">Física</th>
              <th class="text-center">Dif Qtd</th>
              <th class="text-center">Ajuste</th>
              <th class="text-right">Dif Valor</th>
              <th class="text-right">Valor Ajuste</th>
            </tr>
          </thead>
          <tbody>
          <?php foreach ($itens as $item): 
            $row_class = $item['diferenca_qtd'] < 0 ? 'danger' : ($item['diferenca_qtd'] > 0 ? 'success' : '');
          ?>
            <tr class="<?= $row_class ?>">
                <td><?= $item['codigo'] ?></td>
                <td><?= $item['nome'] ?></td>
                <td><small><?= $item['pcategory'] ?></small></td>
                <td class="text-right">MT <?= number_format($item['custo_unitario'], 2, ',', '.') ?></td>
                <td class="text-center"><?= $item['qtd_sistema'] ?></td>
                <td class="text-center"><b><?= $item['qtd_quebra_registada'] ?></b></td>
                <td class="text-center"><b><?= $item['qtd_esperada'] ?></b></td>
                <td class="text-center"><b><?= $item['qtd_fisica'] ?></b></td>
                <td class="text-center"><b><?= ($item['diferenca_qtd'] > 0 ? '+' : '') . $item['diferenca_qtd'] ?></b></td>
                <td class="text-center">
                    <?php if($item['diferenca_ajustada'] > 0): ?><span class="label label-success">+<?= $item['diferenca_ajustada'] ?></span>
                    <?php elseif($item['diferenca_ajustada'] < 0): ?><span class="label label-danger"><?= $item['diferenca_ajustada'] ?></span>
                    <?php else: ?>-<?php endif; ?>
                </td>
                <td class="text-right">MT <?= number_format($item['diferenca_valor'], 2, ',', '.') ?></td>
                <td class="text-right"><?php if($item['valor_ajustado'] != 0): ?><?= ($item['valor_ajustado'] > 0 ? '+' : '') ?>MT <?= number_format($item['valor_ajustado'], 2, ',', '.') ?><?php else: ?>-<?php endif; ?></td>
            </tr>
          <?php endforeach; ?>
          </tbody>
          <!-- === RODAPÉ ALINHADO À ESQUERDA - RÓTULOS À ESQUERDA, VALORES À DIREITA === -->

          <tfoot>
            <tr class="active"><td colspan="10" class="text-left" style="padding-left:20px;"><b>   1.Total Quebras:</b></td><td colspan="2" class="text-right"><b>MT <?= number_format($totais_rodape['quebras'], 2, ',', '.') ?></b></td></tr>
            <tr class="active"><td colspan="10" class="text-left" style="padding-left:20px;"><b>   2.Total Diferença:</b></td><td colspan="2" class="text-right"><b>MT <?= number_format($totais_rodape['diferenca'], 2, ',', '.') ?></b></td></tr>
            <tr class="success"><td colspan="10" class="text-left" style="padding-left:35px;"><b> Excesso (+):</b></td><td colspan="2" class="text-right"><b>MT <?= number_format($totais_rodape['diferenca_positiva'], 2, ',', '.') ?></b></td></tr>
            <tr class="danger"><td colspan="10" class="text-left" style="padding-left:35px;"><b>  Falta (-):</b></td><td colspan="2" class="text-right"><b>MT <?= number_format($totais_rodape['diferenca_negativa'], 2, ',', '.') ?></b></td></tr>
            <tr class="success"><td colspan="10" class="text-left" style="padding-left:20px;"><b>  3.Total Ajustado:</b></td><td colspan="2" class="text-right"><b>MT <?= number_format($totais_rodape['ajuste_valor'], 2, ',', '.') ?></b></td></tr>
            <tr class="info"><td colspan="10" class="text-left" style="padding-left:20px;"><b>  4.PERDA TOTAL:</b></td><td colspan="2" class="text-right"><b>MT <?= number_format($totais_rodape['perda'], 2, ',', '.') ?></b></td></tr>
          </tfoot>
        </table>
        </div>
    </div>
   </div>
  </section>
</div>
<?php include_once 'footer.php'; ob_end_flush(); ?>