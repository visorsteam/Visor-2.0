<?php
ob_start(); 
include_once '../dbconnect.php'; 
include_once "../session.php";
include_once 'header.php'; // Aqui não precisa de sidebar-collapse
?>
<link rel="stylesheet" href="https://cdn.datatables.net/buttons/1.7.1/css/buttons.dataTables.min.css">

<div class="content-wrapper">
  <section class="content-header">
    <h1>Relatórios de Inventário <small>Histórico Completo</small></h1>
  </section>

  <section class="content container-fluid">
   <div class="box box-primary">
    <div class="box-header with-border">
      <h3 class="box-title">Todos os Inventários Realizados</h3>
    </div>
    <div class="box-body">
      <div style="overflow-x:auto;">
        <table id="relatorioTable" class="table table-bordered table-striped table-hover">
          <thead>
            <tr>
              <th>#ID</th>
              <th>Data Início</th>
              <th>Data Fim</th>
              <th>Duração</th>
              <th>Usuário ID</th>
              <th>Status</th>
              <th class="text-right">Qtd Quebras MT</th>
              <th class="text-right">Dif Contagem MT</th>
              <th class="text-right">Ajustado MT</th>
              <th class="text-right">Resultado Líquido MT</th>
              <th class="text-center">Ações</th>
            </tr>
          </thead>
          <tbody>
          <?php 
          // 1. TIREI O JOIN DA TABELA USERS
          $sql = "SELECT i.*, i.usuario_id 
                  FROM inventario i 
                  ORDER BY i.id DESC";
          $stmt = $pdo->query($sql);
          foreach($stmt->fetchAll() as $inv): 
            $data_fim = $inv['data_fim'] ? new DateTime($inv['data_fim']) : null;
            $data_ini = new DateTime($inv['data_inicio']);
            $duracao = $data_fim ? $data_ini->diff($data_fim)->format('%h h %i min') : '-';
          ?>
            <tr class="<?= $inv['status'] == 'aberto' ? 'warning' : '' ?>">
              <td><b>#<?= $inv['id'] ?></b></td>
              <td><?= date('d/m/Y H:i', strtotime($inv['data_inicio'])) ?></td>
              <td><?= $inv['data_fim'] ? date('d/m/Y H:i', strtotime($inv['data_fim'])) : '<span class="label label-success">Em aberto</span>' ?></td>
              <td><?= $duracao ?></td>
              <td><?= htmlspecialchars($inv['usuario_id'] ?? 'N/A') ?></td> <!-- 2. MOSTRA SÓ O ID -->
              <td><span class="label label-<?= $inv['status'] == 'aberto' ? 'success' : 'default' ?>"><?= ucfirst($inv['status']) ?></span></td>
              <td class="text-right text-warning">MT <?= number_format($inv['total_quebra_valor'], 2, ',', '.') ?></td>
              <td class="text-right <?= $inv['total_dif_valor'] >= 0 ? 'text-success' : 'text-danger' ?>">MT <?= number_format($inv['total_dif_valor'], 2, ',', '.') ?></td>
              <td class="text-right <?= $inv['total_dif_valor'] >= 0 ? 'text-success' : 'text-danger' ?>">MT <?= number_format($inv['total_dif_valor'], 2, ',', '.') ?></td>
              <td class="text-right"><b>MT <?= number_format($inv['perda_total_valor'], 2, ',', '.') ?></b></td>
              <td class="text-center" style="white-space:nowrap">
                <a href="inventario_ver.php?id=<?= $inv['id'] ?>" target="_blank" class="btn btn-xs btn-info" title="Visualizar">
                  <i class="fa fa-eye"></i> Ver
                </a>
                <button onclick="imprimirInventario(<?= $inv['id'] ?>)" class="btn btn-xs btn-default" title="Imprimir">
                  <i class="fa fa-print"></i> Imprimir
                </button>
                <a href="inventario_pdf.php?id=<?= $inv['id'] ?>" target="_blank" class="btn btn-xs btn-danger" title="Extrair PDF">
                  <i class="fa fa-file-pdf-o"></i> PDF
                </a>
              </td>
            </tr>
          <?php endforeach; ?>
          </tbody>
        </table>
      </div>
    </div>
   </div>
  </section>
</div>

<script src="https://cdn.datatables.net/buttons/1.7.1/js/dataTables.buttons.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/jszip/3.1.3/jszip.min.js"></script>
<script src="https://cdn.datatables.net/buttons/1.7.1/js/buttons.html5.min.js"></script>
<script src="https://cdn.datatables.net/buttons/1.7.1/js/buttons.print.min.js"></script>

<script>
  $(document).ready(function () {
    $('#relatorioTable').DataTable({
      "order": [[0, "desc"]], 
      "pageLength": 25,
      "dom": 'Bfrtip', // B = Buttons
      "buttons": [
        { extend: 'excelHtml5', text: '<i class="fa fa-file-excel-o"></i> Excel', className: 'btn btn-success btn-sm' },
        { extend: 'print', text: '<i class="fa fa-print"></i> Imprimir Tabela', className: 'btn btn-default btn-sm' }
      ],
      "language": { "url": "//cdn.datatables.net/plug-ins/1.10.20/i18n/Portuguese-Brasil.json" }
    });
  });

  function imprimirInventario(id) {
    var janela = window.open('inventario_ver.php?id=' + id + '&print=1', '_blank');
    janela.focus();
  }
</script>

<?php include_once 'footer.php'; ob_end_flush(); ?>