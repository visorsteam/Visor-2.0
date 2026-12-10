<?php
ob_start(); 
include_once '../dbconnect.php'; 
include_once "../session.php";
$body_class = 'sidebar-collapse'; 
include_once 'header.php';

$MAP_PRODUTOS = "'Cervejas','Sumos','Vinhos','Whiskey','Gin','Agua','Refrescos','Liquor','Espiritosas','Energetico','Cidras','Outros bar'";
$MAP_COZINHA = "'Pratos','Diversos cozinha','Petiscos','Extras','Entradas'";
$MAP_BENS = "'Bens'";

function getFiltroCategoriaSQL($aba, $alias = 'p') {
    global $MAP_PRODUTOS, $MAP_COZINHA, $MAP_BENS;
    $campo = "$alias.pcategory";
    if ($aba === 'cozinha') return "$campo IN ($MAP_COZINHA)";
    if ($aba === 'bens') return "$campo IN ($MAP_BENS)";
    return "$campo IN ($MAP_PRODUTOS)";
}

$abas_validas = ['produtos','cozinha','bens'];
$aba_atual = $_GET['aba'] ?? 'produtos';
if (!in_array($aba_atual, $abas_validas)) $aba_atual = 'produtos';

$stmt = $pdo->prepare("SELECT * FROM inventario WHERE status = 'aberto' AND tipo = ? LIMIT 1");
$stmt->execute([$aba_atual]);
$inventario_atual = $stmt->fetch(PDO::FETCH_ASSOC);
$msg = ''; $msg_type = '';
$inventario_bloqueado = ($inventario_atual && $inventario_atual['status'] !== 'aberto');

if ($_SERVER['REQUEST_METHOD'] === 'POST' && !$inventario_bloqueado) {
    $action = $_POST['action'] ?? '';
    $item_id_post = intval($_POST['item_id'] ?? 0);
    $tipo_post = $_POST['tipo'] ?? $aba_atual;
    if (!in_array($tipo_post, $abas_validas)) $tipo_post = $aba_atual;

    if ($action === 'iniciar') {
      $stmt_check = $pdo->prepare("SELECT id FROM inventario WHERE status='aberto' AND tipo=? LIMIT 1");
      $stmt_check->execute([$tipo_post]);
      if($stmt_check->fetch()){
          $_SESSION['flash_msg'] = "Já existe um inventário aberto para ".ucfirst($tipo_post)."!";
          $_SESSION['flash_type'] = 'warning';
          header("Location: inventario.php?aba=$tipo_post"); exit;
      }
      try {
          $pdo->beginTransaction();
          $data_inicio = date('Y-m-d H:i:s');
          $usuario_id = $_SESSION['user_id'] ?? 1;

          $stmt_num = $pdo->prepare("SELECT COALESCE(MAX(numero),0) as max_num FROM inventario WHERE tipo=?");
          $stmt_num->execute([$tipo_post]);
          $proximo_numero = intval($stmt_num->fetch()['max_num']) + 1;

          $stmt_last = $pdo->prepare("SELECT data_fim FROM inventario WHERE tipo=? AND status='fechado' AND data_fim IS NOT NULL ORDER BY data_fim DESC LIMIT 1");
          $stmt_last->execute([$tipo_post]);
          $last = $stmt_last->fetch();
          if(!$last){
              $stmt_last2 = $pdo->query("SELECT data_fim FROM inventario WHERE status='fechado' AND data_fim IS NOT NULL ORDER BY data_fim DESC LIMIT 1");
              $last = $stmt_last2 ? $stmt_last2->fetch() : null;
          }
          $data_ultimo_fechamento = $last['data_fim'] ?? '1970-01-01';

          $stmt = $pdo->prepare("INSERT INTO inventario (data_inicio, status, tipo, numero, usuario_id) VALUES (?, 'aberto', ?, ?, ?)");
          $stmt->execute([$data_inicio, $tipo_post, $proximo_numero, $usuario_id]);
          $inventario_id = $pdo->lastInsertId();

          $filtro_cat = getFiltroCategoriaSQL($tipo_post, 'p');
          
          $sql_carga = "
          INSERT INTO inventario_itens (inventario_id, produto_id, qtd_sistema, qtd_quebra_registada, custo_unitario, tipo, qtd_fisica)
          SELECT ?, p.pid, p.pstock, IFNULL(qb.total_quebra, 0), p.saleprice, ?, NULL
          FROM tbl_product p
          LEFT JOIN (
              SELECT id_produto, SUM(stock_quebra) as total_quebra 
              FROM tbl_quebra_stock 
              WHERE DATE(data) > DATE(?) AND DATE(data) <= DATE(?)
              GROUP BY id_produto
          ) qb ON qb.id_produto = p.pid
          WHERE $filtro_cat";
          
          $stmt_carga = $pdo->prepare($sql_carga);
          $stmt_carga->execute([$inventario_id, $tipo_post, $data_ultimo_fechamento, $data_inicio]);
          
          $pdo->commit();
          $_SESSION['flash_msg'] = "Inventário ".strtoupper($tipo_post)." #".str_pad($proximo_numero,2,'0',STR_PAD_LEFT)." iniciado com ".$stmt_carga->rowCount()." produtos! Quebras desde ".date('d/m/Y', strtotime($data_ultimo_fechamento))." até hoje.";
          $_SESSION['flash_type'] = 'success';
          header("Location: inventario.php?aba=$tipo_post"); exit;
      } catch (Exception $e) {
          $pdo->rollBack();
          $_SESSION['flash_msg'] = "Erro ao iniciar: " . $e->getMessage();
          $_SESSION['flash_type'] = 'danger';
          header("Location: inventario.php?aba=$tipo_post"); exit;
      }
  }

    if ($action === 'salvar' && $inventario_atual) {
        try {
            $pdo->beginTransaction();
            $inv_id = $inventario_atual['id'];
            $contagens = $_POST['qtd_fisica'] ?? [];
            $stmt_update = $pdo->prepare("UPDATE inventario_itens SET qtd_fisica = ? WHERE id = ? AND inventario_id = ?");
            foreach ($contagens as $item_id => $qtd_fisica) {
                $stmt_update->execute([max(0, intval($qtd_fisica)), $item_id, $inv_id]);
            }
            $sql_totais = "SELECT SUM(qtd_quebra_registada * custo_unitario) as tq, SUM((qtd_fisica - qtd_sistema) * custo_unitario) as td FROM inventario_itens WHERE inventario_id = ?";
            $stmt_totais = $pdo->prepare($sql_totais);
            $stmt_totais->execute([$inv_id]);
            $totais = $stmt_totais->fetch(PDO::FETCH_ASSOC);
            $pdo->prepare("UPDATE inventario SET total_quebra_valor=?, total_dif_valor=?, perda_total_valor=? WHERE id=?")
                ->execute([$totais['tq'] ?? 0, $totais['td'] ?? 0, ($totais['tq'] ?? 0) + ($totais['td'] ?? 0), $inv_id]);
            $pdo->commit();
            $_SESSION['flash_msg'] = "Contagem de " . count($contagens) . " itens salva!";
            $_SESSION['flash_type'] = 'success';
        } catch (Exception $e) {
            $pdo->rollBack();
            $_SESSION['flash_msg'] = "Erro ao salvar: " . $e->getMessage();
            $_SESSION['flash_type'] = 'danger';
        }
        header("Location: inventario.php?aba=$aba_atual"); exit;
    }

    if ($action === 'fechar' && $inventario_atual) {
        $pdo->prepare("UPDATE inventario SET status='fechado', data_fim=NOW() WHERE id=?")->execute([$inventario_atual['id']]);
        $_SESSION['flash_msg'] = "Inventário ".strtoupper($aba_atual)." #".str_pad($inventario_atual['numero'],2,'0',STR_PAD_LEFT)." fechado!"; 
        $_SESSION['flash_type'] = 'warning';
        header("Location: inventario.php?aba=$aba_atual"); exit;
    }

    if ($action === 'lancar_sobra' && $inventario_atual && $item_id_post > 0) {
        try {
            $pdo->beginTransaction();
            $stmt_item = $pdo->prepare("SELECT produto_id, qtd_fisica, (qtd_fisica - qtd_sistema) as diferenca_qtd, diferenca_ajustada FROM inventario_itens WHERE id = ? AND inventario_id = ?");
            $stmt_item->execute([$item_id_post, $inventario_atual['id']]);
            $item = $stmt_item->fetch(PDO::FETCH_ASSOC);
            if ($item && $item['qtd_fisica'] !== null && $item['qtd_fisica'] !== '' && $item['diferenca_qtd'] > 0 && $item['diferenca_ajustada'] == 0) {
                $pdo->prepare("UPDATE tbl_product SET pstock = pstock + ? WHERE pid = ?")->execute([$item['diferenca_qtd'], $item['produto_id']]);
                $pdo->prepare("UPDATE inventario_itens SET diferenca_ajustada = ? WHERE id = ?")->execute([$item['diferenca_qtd'], $item_id_post]);
                $_SESSION['flash_msg'] = "Sobra de {$item['diferenca_qtd']} lançada!"; $_SESSION['flash_type'] = 'success';
            }
            $pdo->commit();
        } catch (Exception $e) { $pdo->rollBack(); }
        header("Location: inventario.php?aba=$aba_atual"); exit;
    }

    if ($action === 'dar_baixa' && $inventario_atual && $item_id_post > 0) {
        try {
            $pdo->beginTransaction();
            $stmt_item = $pdo->prepare("SELECT produto_id, qtd_fisica, (qtd_fisica - qtd_sistema) as diferenca_qtd, diferenca_ajustada FROM inventario_itens WHERE id = ? AND inventario_id = ?");
            $stmt_item->execute([$item_id_post, $inventario_atual['id']]);
            $item = $stmt_item->fetch(PDO::FETCH_ASSOC);
            if ($item && $item['qtd_fisica'] !== null && $item['qtd_fisica'] !== '' && $item['diferenca_qtd'] < 0 && $item['diferenca_ajustada'] == 0) {
                $pdo->prepare("UPDATE tbl_product SET pstock = pstock + ? WHERE pid = ?")->execute([$item['diferenca_qtd'], $item['produto_id']]);
                $pdo->prepare("UPDATE inventario_itens SET diferenca_ajustada = ? WHERE id = ?")->execute([$item['diferenca_qtd'], $item_id_post]);
                $_SESSION['flash_msg'] = "Baixa de ".abs($item['diferenca_qtd'])." feita!"; $_SESSION['flash_type'] = 'success';
            }
            $pdo->commit();
        } catch (Exception $e) { $pdo->rollBack(); }
        header("Location: inventario.php?aba=$aba_atual"); exit;
    }
}

if(isset($_SESSION['flash_msg'])){
    $msg = $_SESSION['flash_msg'];
    $msg_type = $_SESSION['flash_type'];
    unset($_SESSION['flash_msg'], $_SESSION['flash_type']);
}

$itens = []; 
$totais_rodape = ['quebras' => 0, 'diferenca' => 0, 'perda' => 0, 'ajuste_qtd' => 0, 'ajuste_valor' => 0, 'stock_final' => 0, 'diferenca_positiva' => 0, 'diferenca_negativa' => 0];
if ($inventario_atual) {
    $sql_itens = "SELECT i.*, p.pid as codigo, p.pname as nome, 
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
    $stmt_itens->execute([$inventario_atual['id']]);
    $itens = $stmt_itens->fetchAll(PDO::FETCH_ASSOC);
    foreach ($itens as $item) {
        $totais_rodape['quebras'] += ($item['qtd_quebra_registada'] * $item['custo_unitario']);
        $totais_rodape['diferenca'] += $item['diferenca_valor'];
        $totais_rodape['ajuste_qtd'] += $item['diferenca_ajustada'];
        $totais_rodape['ajuste_valor'] += $item['valor_ajustado'];
        $totais_rodape['stock_final'] += $item['qtd_final_corrigida'];
        if($item['diferenca_valor'] > 0){
            $totais_rodape['diferenca_positiva'] += $item['diferenca_valor'];
        } elseif($item['diferenca_valor'] < 0){
            $totais_rodape['diferenca_negativa'] += $item['diferenca_valor'];
        }
    }
    $totais_rodape['perda'] = $totais_rodape['quebras'] + $totais_rodape['diferenca'];
}
?>
<div class="content-wrapper">
  <section class="content-header" style ="margin-bottom: 20px;">
    <h1>Inventários <small><?= strtoupper($aba_atual) ?> Nº<?= $inventario_atual ? str_pad($inventario_atual['numero'],2,'0',STR_PAD_LEFT) : '--' ?></small></h1>
  </section>
  <section class="content container-fluid">
   <div class="nav-tabs-custom" style="margin-bottom:20px;">
    <ul class="nav nav-tabs">
      <li class="<?= $aba_atual=='produtos'?'active':'' ?>"><a href="?aba=produtos"><i class="fa fa-beer"></i> Inventário Produtos</a></li>
      <li class="<?= $aba_atual=='cozinha'?'active':'' ?>"><a href="?aba=cozinha"><i class="fa fa-cutlery"></i> Inventário Cozinha</a></li>
      <li class="<?= $aba_atual=='bens'?'active':'' ?>"><a href="?aba=bens"><i class="fa fa-cubes"></i> Inventário Bens</a></li>
    </ul>
   </div>
   <div class="box box-default collapsed-box">
    <div class="box-header with-border">
      <h3 class="box-title">Histórico de <?= ucfirst($aba_atual) ?> - Últimos 5</h3>
      <div class="box-tools pull-right"><button type="button" class="btn btn-box-tool" data-widget="collapse"><i class="fa fa-plus"></i></button></div>
    </div>
    <div class="box-body" style="display: none;">
      <table class="table table-bordered table-hover">
        <thead><tr><th>Número</th><th>Data Início</th><th>Data Fim</th><th>Usuário</th><th>Status</th><th class="text-right">Perda Total</th><th>Ação</th></tr></thead>
        <tbody>
        <?php 
        $stmt_hist = $pdo->prepare("SELECT * FROM inventario WHERE tipo=? ORDER BY numero DESC LIMIT 5");
        $stmt_hist->execute([$aba_atual]);
        foreach($stmt_hist->fetchAll() as $inv): ?>
          <tr class="<?= $inv['status'] == 'aberto' ? 'success' : '' ?>">
            <td><b>nº <?= str_pad($inv['numero'],2,'0',STR_PAD_LEFT) ?></b></td>
            <td><?= date('d/m/Y H:i', strtotime($inv['data_inicio'])) ?></td>
            <td><?= $inv['data_fim'] ? date('d/m/Y H:i', strtotime($inv['data_fim'])) : '-' ?></td>
            <td><?= $inv['usuario_id'] ?? 'N/A' ?></td>
            <td><span class="label label-<?= $inv['status'] == 'aberto' ? 'success' : 'default' ?>"><?= ucfirst($inv['status']) ?></span></td>
            <td class="text-right">MT <?= number_format($inv['perda_total_valor'], 2, ',', '.') ?></td>
            <td><a href="inventario_ver.php?id=<?= $inv['id'] ?>" class="btn btn-xs btn-info"><i class="fa fa-eye"></i> Ver</a></td>
          </tr>
        <?php endforeach; ?>
        </tbody>
      </table>
    </div>
   </div>
   <div class="box box-<?= $inventario_bloqueado ? 'default' : 'warning' ?>">
    <div class="box-header with-border">
      <?php if ($inventario_atual): ?>
        <h3 class="box-title"><span class="label label-<?= $inventario_bloqueado ? 'default' : 'success' ?>">Inventário <?= ucfirst($aba_atual) ?> Nº<?= str_pad($inventario_atual['numero'],2,'0',STR_PAD_LEFT) ?> - <?= ucfirst($inventario_atual['status']) ?></span></h3>
        <div class="box-tools pull-right">
          <?php if (!$inventario_bloqueado): ?>
          <button type="button" class="btn btn-danger btn-sm btn-acao-sistema" data-action="fechar" data-item_id="0" data-msg="Fechar <?= ucfirst($aba_atual) ?> #<?= str_pad($inventario_atual['numero'],2,'0',STR_PAD_LEFT) ?>?"><i class="fa fa-lock"></i> Fechar Inventário</button>
          <?php endif; ?>
        </div>
      <?php else: ?>
        <h3 class="box-title"><span class="label label-default">Nenhum Inventário Aberto de <?= ucfirst($aba_atual) ?></span></h3>
        <div class="box-tools pull-right">
            <?php $prox = $pdo->prepare("SELECT COALESCE(MAX(numero),0)+1 as prox FROM inventario WHERE tipo=?"); $prox->execute([$aba_atual]); $prox_num = $prox->fetch()['prox']; ?>
            <button type="button" class="btn btn-primary btn-sm btn-acao-sistema" data-action="iniciar" data-tipo="<?= $aba_atual ?>" data-item_id="0" data-msg="Iniciar <?= ucfirst($aba_atual) ?> #<?= str_pad($prox_num,2,'0',STR_PAD_LEFT) ?>?"><i class="fa fa-play"></i> Iniciar <?= ucfirst($aba_atual) ?> - Nº <?= str_pad($prox_num,2,'0',STR_PAD_LEFT) ?></button>
        </div>
      <?php endif; ?>
    </div>
    <div class="box-body">
      <?php if ($msg): ?><div class="alert alert-<?= $msg_type ?> alert-dismissible"><button type="button" class="close" data-dismiss="alert">&times;</button><?= htmlspecialchars($msg) ?></div><?php endif; ?>
      <?php if (!$inventario_atual): ?>
        <div class="text-center" style="padding: 50px 0;"><p class="lead text-muted">Não há inventário de <?= $aba_atual ?> em execução.</p></div>
      <?php else: ?>
        <?php if ($inventario_bloqueado): ?><div class="alert alert-info"><i class="fa fa-info-circle"></i> Este inventário está fechado.</div>
        <?php else: ?>
        <form method="POST" id="form-inventario">
          <div class="row" style="margin-bottom:15px">
            <div class="col-md-6"><button type="submit" name="action" value="salvar" class="btn btn-success"><i class="fa fa-save"></i> Salvar Toda Contagem</button></div>
            <div class="col-md-6 text-right"><span class="text-muted"><b>Vermelho</b> = Falta | <b>Verde</b> = Sobra | Esperado = Sistema (quebra já descontada)</span></div>
          </div>
        <?php endif; ?>
          <div style="overflow-x:auto;">
            <table id="inventarioTable" class="table table-bordered table-striped">
              <thead><tr><th>Código</th><th>Produto</th><th class="text-right">Custo</th><th class="text-center">Sistema</th><th class="text-center">Quebras</th><th class="text-center">Esperado</th><th class="text-center">Qtd Física</th><th class="text-center">Dif</th><th class="text-center">Ajuste</th><th class="text-right">Valor</th><th class="text-right">Ação</th></tr></thead>
              <tbody>
              <?php foreach ($itens as $item): $row_class = $item['diferenca_qtd'] < 0 ? 'danger' : ($item['diferenca_qtd'] > 0 ? 'success' : ''); $qtd_fisica_inserida = ($item['qtd_fisica'] !== null && $item['qtd_fisica'] !== ''); ?>
                <tr class="<?= $row_class ?>" data-item-id="<?= $item['id'] ?>">
                    <td><?= $item['codigo'] ?></td><td><?= $item['nome'] ?></td><td class="text-right">MT <?= number_format($item['custo_unitario'], 2, ',', '.') ?></td>
                    <td class="text-center"><?= $item['qtd_sistema'] ?></td><td class="text-center text-warning"><b><?= $item['qtd_quebra_registada'] ?></b></td><td class="text-center"><b><?= $item['qtd_esperada'] ?></b></td>
                    <td class="text-center" style="width:120px"><input type="number" name="qtd_fisica[<?= $item['id'] ?>]" value="<?= $item['qtd_fisica'] ?>" class="form-control input-sm text-center qtd-fisica-input" min="0" data-sistema="<?= $item['qtd_sistema'] ?>" data-custo="<?= $item['custo_unitario'] ?>" <?= $inventario_bloqueado ? 'disabled' : '' ?>></td>
                    <td class="text-center dif-cell"><b><?= ($item['diferenca_qtd'] > 0 ? '+' : '') . $item['diferenca_qtd'] ?></b></td>
                    <td class="text-center"><?php if($item['diferenca_ajustada'] > 0): ?><b class="text-success">+<?= $item['diferenca_ajustada'] ?></b><?php elseif($item['diferenca_ajustada'] < 0): ?><b class="text-danger"><?= $item['diferenca_ajustada'] ?></b><?php else: ?>-<?php endif; ?></td>
                    <td class="text-right valor-cell"><b>MT <?= number_format($item['diferenca_valor'], 2, ',', '.') ?></b></td>
                    <td class="text-right acao-cell">
                     <?php if (!$inventario_bloqueado && $qtd_fisica_inserida && $item['diferenca_ajustada'] == 0): ?> 
                        <?php if ($item['diferenca_qtd'] > 0): ?>
                          <button type="button" class="btn btn-xs btn-success btn-acao-sistema" data-action="lancar_sobra" data-item_id="<?= $item['id'] ?>" data-msg="Sobra +<?= $item['diferenca_qtd'] ?> de <?= htmlspecialchars($item['nome'], ENT_QUOTES) ?>?">Sobra</button>
                        <?php elseif ($item['diferenca_qtd'] < 0): ?>
                          <button type="button" class="btn btn-xs btn-danger btn-acao-sistema" data-action="dar_baixa" data-item_id="<?= $item['id'] ?>" data-msg="Baixa <?= $item['diferenca_qtd'] ?> de <?= htmlspecialchars($item['nome'], ENT_QUOTES) ?>?">Baixa</button>
                        <?php endif; ?>
                     <?php elseif($item['diferenca_ajustada'] != 0): ?><span class="label label-default">Ajustado</span><?php endif; ?>
                    </td>
                </tr>
              <?php endforeach; ?>
              </tbody>
              <tfoot>
                <tr class="active"><td colspan="10" class="text-left"><b>1. Total Quebras:</b></td><td class="text-right text-warning"><b>MT <?= number_format($totais_rodape['quebras'], 2, ',', '.') ?></b></td></tr>
                <tr class="active"><td colspan="10" class="text-leftt"><b>2. Total Diferença:</b></td><td class="text-right"><b>MT <?= number_format($totais_rodape['diferenca'], 2, ',', '.') ?></b></td></tr>
                <tr class="success"><td colspan="10" class="text-left"><b>2.1. Excesso (+):</b></td><td class="text-right" style="color:#27ae60;"><b>MT <?= number_format($totais_rodape['diferenca_positiva'], 2, ',', '.') ?></b></td></tr>
                <tr class="danger"><td colspan="10" class="text-left" style="color:#e74c3c;"><b>2.2. Falta (-):</b></td><td class="text-right" style="color:#e74c3c; font-weight:700;"><b>MT <?= number_format($totais_rodape['diferenca_negativa'], 2, ',', '.') ?></b></td></tr>
                <tr class="info"><td colspan="10" class="text-left"><b>4. PERDA = 1 + 2:</b></td><td class="text-right"><b>MT <?= number_format($totais_rodape['perda'], 2, ',', '.') ?></b></td></tr>
              </tfoot>
            </table>
          </div>
        <?php if (!$inventario_bloqueado): ?> </form> <?php endif; ?>
      <?php endif; ?>
    </div>
   </div>
   <div class="modal fade" id="confirmModal" tabindex="-1" role="dialog"><div class="modal-dialog modal-sm"><div class="modal-content"><div class="modal-header bg-yellow"><button type="button" class="close" data-dismiss="modal">&times;</button><h4 class="modal-title">Confirmar</h4></div><div class="modal-body"><p id="confirmModalText"></p></div><div class="modal-footer"><button type="button" class="btn btn-default" data-dismiss="modal">Cancelar</button><button type="button" class="btn btn-primary" id="confirmModalBtn">Sim</button></div></div></div></div>
   <form method="POST" id="form-acao-sistema" style="display:none;" target="_self"><input type="hidden" name="action" id="acao_sistema_action"><input type="hidden" name="item_id" id="acao_sistema_item_id"><input type="hidden" name="tipo" id="acao_sistema_tipo" value="<?= $aba_atual ?>"></form>
  </section>
</div>
<script>
  $(document).ready(function () {
    $('#inventarioTable').DataTable({ "order": [[1, "asc"]], "pageLength": 50, "paging": false, "searching": true, "language": { "url": "//cdn.datatables.net/plug-ins/1.10.20/i18n/Portuguese-Brasil.json" } });
    let acaoPendente = {};
    $(document).on('click', '.btn-acao-sistema', function(e){
      e.preventDefault(); e.stopPropagation();
      acaoPendente.action = $(this).data('action');
      acaoPendente.item_id = $(this).data('item_id') || 0;
      acaoPendente.tipo = $(this).data('tipo') || '<?= $aba_atual ?>';
      $('#confirmModalText').text($(this).data('msg'));
      $('#confirmModal').modal('show'); return false;
    });
    $('#confirmModalBtn').on('click', function(e){
      e.preventDefault();
      $('#acao_sistema_action').val(acaoPendente.action);
      $('#acao_sistema_item_id').val(acaoPendente.item_id);
      $('#acao_sistema_tipo').val(acaoPendente.tipo);
      $('#confirmModal').modal('hide');
      $('#form-acao-sistema').submit();
    });

    // === NOVO: Mostra botão Sobra/Baixa na hora que digita, sem precisar Salvar ===
    function escapeHtml(s){ return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/'/g,'&#039;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
    function formatMT(v){
      return v.toLocaleString('pt-MZ', {minimumFractionDigits:2, maximumFractionDigits:2});
    }
    $(document).on('input', '.qtd-fisica-input', function(){
      var $input = $(this);
      var $row = $input.closest('tr');
      var sistema = parseInt($input.data('sistema')) || 0;
      var custo = parseFloat($input.data('custo')) || 0;
      var nome = $row.find('td:eq(1)').text().trim();
      var itemId = $row.data('item-id');
      var val = $input.val();

      // Se apagou -> limpa Dif, Valor e Ação
      if(val === '' || val === null){
        $row.find('.dif-cell').html('<b>-</b>');
        $row.find('.valor-cell').html('<b>MT 0,00</b>');
        $row.find('.acao-cell').html('');
        $row.removeClass('danger success');
        return;
      }
      var fisica = parseInt(val) || 0;
      var dif = fisica - sistema;
      var difValor = dif * custo;
      var difTxt = (dif > 0 ? '+' : '') + dif;

      $row.find('.dif-cell').html('<b>' + difTxt + '</b>');
      $row.find('.valor-cell').html('<b>MT ' + formatMT(difValor) + '</b>');
      $row.removeClass('danger success');
      if(dif < 0) $row.addClass('danger');
      if(dif > 0) $row.addClass('success');

      // Mostra botão na hora
      if(dif > 0){
        $row.find('.acao-cell').html('<button type="button" class="btn btn-xs btn-success btn-acao-sistema" data-action="lancar_sobra" data-item_id="'+itemId+'" data-msg="Sobra +'+dif+' de '+escapeHtml(nome)+'?">Sobra</button>');
      } else if(dif < 0){
        $row.find('.acao-cell').html('<button type="button" class="btn btn-xs btn-danger btn-acao-sistema" data-action="dar_baixa" data-item_id="'+itemId+'" data-msg="Baixa '+dif+' de '+escapeHtml(nome)+'?">Baixa</button>');
      } else {
        $row.find('.acao-cell').html('');
      }
    });
  });
</script>
<?php include_once 'footer.php'; ob_end_flush(); ?>