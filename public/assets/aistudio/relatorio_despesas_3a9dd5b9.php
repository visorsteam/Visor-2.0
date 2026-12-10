<?php
include_once '../dbconnect.php';
include_once "../session.php";
include_once '../conexao.php';
include_once 'header.php';

$categories = [];
$selectCats = $pdo->prepare("select * from expense_categories order by name asc");
$selectCats->execute();
while($cat = $selectCats->fetch(PDO::FETCH_OBJ)){
    $categories[] = $cat;
}

$selectedCategory = isset($_GET['category_id']) ? $_GET['category_id'] : '';
$dateStart = isset($_GET['date_start']) ? $_GET['date_start'] : '';
$dateEnd = isset($_GET['date_end']) ? $_GET['date_end'] : '';

$where = [];
$params = [];

if($selectedCategory !== ''){
    $where[] = 'e.category_id = :category_id';
    $params[':category_id'] = $selectedCategory;
}

// Converte dd/mm/yyyy pra yyyy-mm-dd
if($dateStart !== ''){
    $startDate = DateTime::createFromFormat('d/m/Y', $dateStart);
    if($startDate){
        $where[] = 'e.reference_month >= :start_date';
        $params[':start_date'] = $startDate->format('Y-m-d');
    }
}

if($dateEnd !== ''){
    $endDate = DateTime::createFromFormat('d/m/Y', $dateEnd);
    if($endDate){
        $where[] = 'e.reference_month <= :end_date';
        $params[':end_date'] = $endDate->format('Y-m-d');
    }
}

$whereSql = '';
if(count($where) > 0){
    $whereSql = ' where ' . implode(' and ', $where);
}

$selectDetailsSql = "select e.*, c.name as category_name from expenses e left join expense_categories c on c.id = e.category_id" . $whereSql . " order by e.reference_month desc, e.id desc";
$selectDetails = $pdo->prepare($selectDetailsSql);
foreach($params as $k => $v){
    $selectDetails->bindValue($k, $v);
}
$selectDetails->execute();
$details = $selectDetails->fetchAll(PDO::FETCH_OBJ);

$selectTotalsSql = "select 
    COALESCE(SUM(e.amount),0) as total_amount,
    COALESCE(SUM(CASE WHEN e.paid = 1 THEN e.amount ELSE 0 END),0) as total_paid,
    COALESCE(SUM(CASE WHEN e.paid = 0 THEN e.amount ELSE 0 END),0) as total_unpaid
  from expenses e" . $whereSql;
$selectTotals = $pdo->prepare($selectTotalsSql);
foreach($params as $k => $v){
    $selectTotals->bindValue($k, $v);
}
$selectTotals->execute();
$totals = $selectTotals->fetch(PDO::FETCH_OBJ);

$selectSummarySql = "select 
    c.name as category_name,
    COALESCE(SUM(e.amount),0) as total_amount,
    COUNT(e.id) as total_count
  from expenses e
  left join expense_categories c on c.id = e.category_id" . $whereSql . "
  group by c.name
  order by total_amount desc";
$selectSummary = $pdo->prepare($selectSummarySql);
foreach($params as $k => $v){
    $selectSummary->bindValue($k, $v);
}
$selectSummary->execute();
$summary = $selectSummary->fetchAll(PDO::FETCH_OBJ);

?>

<div class="content-wrapper">

    <section class="content-header">
        <h1>
            Relatório de Despesas
            <small></small>
        </h1>
        <ol class="breadcrumb">
            <li><a href="#"><i class="fa fa-dashboard"></i> Dashboard</a></li>
            <li class="active">Relatório de Despesas</li>
        </ol>
    </section>

    <section class="content container-fluid">

        <div class="box box-info">
            <div class="box-header with-border">
                <h3 class="box-title">Filtros</h3>
            </div>

            <div class="box-body">
                <form role="form" method="get" action="">

                    <div class="col-md-4">
                        <div class="form-group">
                            <label>Categoria</label>
                            <select class="form-control" name="category_id">
                                <option value="">Todas</option>
                                <?php foreach($categories as $c){
                                    $sel = ($selectedCategory !== '' && (string)$selectedCategory === (string)$c->id) ? 'selected' : '';
                                    echo '<option value="'.$c->id.'" '.$sel.'>'.$c->name.'</option>';
                                } ?>
                            </select>
                        </div>
                    </div>

                    <div class="col-md-4">
                        <div class="form-group">
                            <label>Data Inicial</label>
                            <div class="input-group date">
                                <div class="input-group-addon"><i class="fa fa-calendar"></i></div>
                                <input type="text" class="form-control pull-right datepicker" name="date_start" value="<?php echo htmlspecialchars($dateStart, ENT_QUOTES); ?>" autocomplete="off" placeholder="dd/mm/aaaa">
                            </div>
                        </div>
                    </div>

                    <div class="col-md-4">
                        <div class="form-group">
                            <label>Data Final</label>
                            <div class="input-group date">
                                <div class="input-group-addon"><i class="fa fa-calendar"></i></div>
                                <input type="text" class="form-control pull-right datepicker" name="date_end" value="<?php echo htmlspecialchars($dateEnd, ENT_QUOTES); ?>" autocomplete="off" placeholder="dd/mm/aaaa">
                            </div>
                        </div>
                    </div>

                    <div class="col-md-12" style="margin-top: 10px;">
                        <button type="submit" class="btn btn-primary"><i class="fa fa-search"></i> Pesquisar</button>
                        <a href="relatorio_despesas.php" class="btn btn-default"><i class="fa fa-eraser"></i> Limpar</a>
                        <button type="submit" class="btn btn-success" formaction="relatorio_despesas_pdf.php" formtarget="_blank"><i class="fa fa-file-pdf-o"></i> Gerar PDF</button>
                    </div>

                </form>
            </div>
        </div>

        <div class="row">
            <div class="col-md-4">
                <div class="small-box bg-yellow">
                    <div class="inner">
                        <h3>MT <?php echo number_format((float)$totals->total_amount, 2, ',', '.'); ?></h3>
                        <p>Total Despesas</p>
                    </div>
                    <div class="icon"><i class="fa fa-money"></i></div>
                </div>
            </div>

            <div class="col-md-4">
                <div class="small-box bg-green">
                    <div class="inner">
                        <h3>MT <?php echo number_format((float)$totals->total_paid, 2, ',', '.'); ?></h3>
                        <p>Total Pagas</p>
                    </div>
                    <div class="icon"><i class="fa fa-check"></i></div>
                </div>
            </div>

            <div class="col-md-4">
                <div class="small-box bg-red">
                    <div class="inner">
                        <h3>MT <?php echo number_format((float)$totals->total_unpaid, 2, ',', '.'); ?></h3>
                        <p>Total Não Pagas</p>
                    </div>
                    <div class="icon"><i class="fa fa-times"></i></div>
                </div>
            </div>
        </div>

        <div class="box box-warning">
            <div class="box-header with-border">
                <h3 class="box-title">Resumo por Categoria</h3>
            </div>
            <div class="box-body">
                <table id="tablesummaryexpenses" class="table table-striped table-bordered">
                    <thead>
                        <tr>
                            <th>Categoria</th>
                            <th>Quantidade</th>
                            <th>Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php foreach($summary as $s){
                            echo '<tr>';
                            echo '<td>'.htmlspecialchars($s->category_name ?? 'Sem categoria', ENT_QUOTES).'</td>';
                            echo '<td>'.$s->total_count.'</td>';
                            echo '<td>MT '.number_format((float)$s->total_amount,2, ',', '.').'</td>';
                            echo '</tr>';
                        } ?>
                    </tbody>
                </table>
            </div>
        </div>

        <div class="box box-primary">
            <div class="box-header with-border">
                <h3 class="box-title">Lista de Despesas</h3>
            </div>
            <div class="box-body">
                <table id="tabledetailexpenses" class="table table-striped table-bordered">
                    <thead>
                        <tr>
                            <th>#</th>
                            <th>Título</th>
                            <th>Categoria</th>
                            <th>Mês Ref.</th>
                            <th>Valor</th>
                            <th>Paga</th>
                            <th>Pagamento</th>
                            <th>Criado</th>
                        </tr>
                    </thead>
                    <tbody>
                        <?php foreach($details as $d){
                            $paidLabel = $d->paid ? '<span class="label label-success">Sim</span>' : '<span class="label label-default">Não</span>';
                            $refMonth = $d->reference_month ? date('d/m/Y', strtotime($d->reference_month)) : '';
                            $payDate = $d->payment_date ? date('d/m/Y', strtotime($d->payment_date)) : '-';
                            $created = $d->created_at ? date('d/m/Y H:i', strtotime($d->created_at)) : '-';
                            
                            echo '<tr>';
                            echo '<td>'.$d->id.'</td>';
                            echo '<td>'.htmlspecialchars($d->title, ENT_QUOTES).'</td>';
                            echo '<td>'.htmlspecialchars($d->category_name ?? 'Sem categoria', ENT_QUOTES).'</td>';
                            echo '<td>'.$refMonth.'</td>';
                            echo '<td>MT '.number_format((float)$d->amount,2, ',', '.').'</td>';
                            echo '<td>'.$paidLabel.'</td>';
                            echo '<td>'.$payDate.'</td>';
                            echo '<td>'.$created.'</td>';
                            echo '</tr>';
                        } ?>
                    </tbody>
                </table>
            </div>
        </div>

    </section>

</div>

<script>
  $(document).ready( function () {
    // Datepicker PT-BR
    $('.datepicker').datepicker({
      autoclose: true,
      format: 'dd/mm/yyyy',
      language: 'pt-BR',
      todayHighlight: true,
      orientation: 'bottom'
    });

    $('#tablesummaryexpenses').DataTable({
        paging: false,
        searching: false,
        info: false,
        language: {
            url: '//cdn.datatables.net/plug-ins/1.10.20/i18n/Portuguese-Brasil.json'
        }
    });

    $('#tabledetailexpenses').DataTable({
        order: [[ 0, "desc" ]],
        pageLength: 25,
        language: {
            url: '//cdn.datatables.net/plug-ins/1.10.20/i18n/Portuguese-Brasil.json'
        }
    });
  });
</script>

<?php
include_once 'footer.php';
?>