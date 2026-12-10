<?php
include_once '../dbconnect.php';
include_once '../session.php';
include_once '../conexao.php';
include_once 'funcoes_caixa.php';
error_reporting(1);
date_default_timezone_set('Africa/Maputo');

$ref = isset($_GET['id']) ? (int)$_GET['id'] : 0;
$idfuncionario = $idUser;

$sql1 = mysqli_query($mysqli, "SELECT *
  FROM tbl_caixa
  WHERE id_user = '$idUser'
    AND estado = '1'
    AND closed_by = '0'
    AND id = (SELECT MAX(id) FROM tbl_caixa WHERE id_user = '$idUser')");
$res1 = $sql1 ? mysqli_fetch_array($sql1) : null;

$data_c = $res1 ? $res1['data'] : date('Y-m-d');
$data_f = $res1 ? $res1['data_final'] : '0000-00-00';
$horas_db = $res1 ? $res1['hora'] : date('H:i:s');
$caixa_estado = $res1 ? $res1['estado'] : 0;
$valor_inicial_db = $res1 ? $res1['valor_inicial'] : 0;
$valor_final_caixa_anterior = $res1 ? $res1['valor_final'] : 0;
$total_order1 = 0;

if ($data_c != $data_f && $caixa_estado == 1) {
  $data_f = date('Y-m-d', strtotime($data_c . ' + 1 day'));
  if ($valor_final_caixa_anterior > 0) {
    $total_order1 = $valor_final_caixa_anterior;
  } else {
    $select1 = mysqli_query($mysqli, "SELECT
        SUM(subtotal) AS total1,
        COUNT(invoice_id) AS invoice
      FROM tbl_invoice
      WHERE order_date BETWEEN '$data_c' AND CURRENT_DATE
        AND user = '$idUser'");
    $row = $select1 ? mysqli_fetch_array($select1) : null;
    $total_order1 = ($row && $row['total1']) ? $row['total1'] : 0;
  }
}

$dia = date('d', strtotime($data_c));
$ano = date('Y', strtotime($data_c));
$mes = date('m', strtotime($data_c));
$hora_atual = date('H:i:s', strtotime($horas_db));
$nova_hora = date('H:i:s');
$fecho_alert = null;

if (isset($_POST['btnaddorder'])) {
  $data = date('Y-m-d');
  $valor_inicial = isset($_POST['txtvalor_inicial']) ? $_POST['txtvalor_inicial'] : $valor_inicial_db;
  $hora = date('H:i:s', strtotime($hora_atual));

  $stmt = mysqli_query($mysqli, "UPDATE tbl_caixa SET
      valor_final='$total_order1',
      hora_final='$nova_hora',
      data_final='$data',
      estado='2',
      closed_by='$idfuncionario'
      WHERE id = '$ref'");

  if ($stmt) {
    $fecho_alert = [
      'type' => 'success',
      'title' => 'Fecho Realizado com Sucesso',
      'message' => 'O caixa foi encerrado. A abrir o relatório de fecho...',
      'redirectUrl' => 'print_fecho.php?id=' . $ref,
      'delayMs' => 1100,
    ];
  } else {
    $fecho_alert = [
      'type' => 'error',
      'title' => 'Erro ao Fechar Caixa',
      'message' => 'Não foi possível atualizar o registo do caixa na base de dados.',
    ];
  }
}

include_once 'cabecalho_user.php';
if (!empty($fecho_alert)) {
  echo sivaEmitAlertScript(
    $fecho_alert['type'],
    $fecho_alert['title'],
    $fecho_alert['message'],
    isset($fecho_alert['redirectUrl']) ? $fecho_alert['redirectUrl'] : '',
    isset($fecho_alert['delayMs']) ? (int)$fecho_alert['delayMs'] : 4500
  );
}
?>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@600;700&family=Public+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">

<style>
  .siva-fecho-wrap {
    --bg-page: #eef2f7;
    --bg-surface: #ffffff;
    --bg-subtle: #f8fafc;
    --text-main: #0f172a;
    --text-muted: #64748b;
    --border-line: #e2e8f0;
    --navy: #12427a;
    --navy-hover: #0d325e;
    font-family: 'Public Sans', -apple-system, BlinkMacSystemFont, sans-serif;
    background-color: var(--bg-page);
    color: var(--text-main);
    min-height: calc(100vh - 102px);
    padding: 1.5rem 1.25rem 3rem;
  }

  body.siva-dark .siva-fecho-wrap {
    --bg-page: #020617;
    --bg-surface: #0f172a;
    --bg-subtle: #1e293b;
    --text-main: #f8fafc;
    --text-muted: #94a3b8;
    --border-line: #1e293b;
  }

  body.siva-dark .siva-fecho-readonly { background: #1e293b; color: #f8fafc; border-color: #334155; }

  .siva-fecho-container { max-width: 820px; margin: 0 auto; }

  .siva-fecho-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1.25rem;
  }

  .siva-fecho-title {
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 1.65rem;
    font-weight: 700;
    margin: 0;
  }

  .siva-fecho-sub {
    font-size: 0.96rem;
    color: var(--text-muted);
    margin-top: 0.25rem;
  }

  .siva-fecho-kpis {
    display: grid;
    grid-template-columns: repeat(1, 1fr);
    gap: 1rem;
    margin-bottom: 1.25rem;
  }

  @media (min-width: 640px) {
    .siva-fecho-kpis { grid-template-columns: repeat(3, 1fr); }
  }

  .siva-fecho-kpi {
    display: flex;
    align-items: center;
    gap: 0.85rem;
    border-radius: 12px;
    padding: 1rem 1.15rem;
    color: #ffffff;
    box-shadow: 0 2px 8px rgba(15, 23, 42, 0.1);
  }

  .siva-fecho-kpi.is-blue  { background: #1d4ed8; }
  .siva-fecho-kpi.is-navy  { background: #12427a; }
  .siva-fecho-kpi.is-green { background: #16a34a; }

  .siva-fecho-kpi-label {
    font-size: 0.76rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    opacity: 0.9;
  }

  .siva-fecho-kpi-val {
    font-family: 'JetBrains Mono', monospace;
    font-size: 1.25rem;
    font-weight: 700;
    margin-top: 0.2rem;
  }

  .siva-fecho-card {
    background: var(--bg-surface);
    border: 1px solid var(--border-line);
    border-top: 3px solid var(--navy);
    border-radius: 12px;
    padding: 1.5rem;
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
  }

  .siva-fecho-readonly {
    width: 100%;
    height: 46px;
    padding: 0 1rem;
    border: 1px solid var(--border-line);
    border-radius: 9px;
    background: #f1f5f9;
    font-family: 'JetBrains Mono', monospace;
    font-size: 1.05rem;
    font-weight: 700;
    color: var(--text-main);
    cursor: not-allowed;
    pointer-events: none;
  }

  .siva-fecho-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.85rem;
    margin-top: 1.5rem;
    padding-top: 1.15rem;
    border-top: 1px solid var(--border-line);
  }

  .siva-btn-close-register {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    height: 46px;
    padding: 0 1.75rem;
    border: none;
    border-radius: 9px;
    background: #dc2626;
    color: #ffffff;
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 0.96rem;
    font-weight: 700;
    cursor: pointer;
  }

  .siva-btn-close-register:hover { background: #b91c1c; }
</style>

<div class="content-wrapper siva-fecho-wrap">
  <div class="siva-fecho-container">
    <header class="siva-fecho-header">
      <div>
        <h1 class="siva-fecho-title">Fechar Caixa</h1>
        <div class="siva-fecho-sub">
          Inicializado no dia <strong><?php echo $dia . '/' . $mes . '/' . $ano; ?></strong> &middot; Hora atual: <strong style="font-family:'JetBrains Mono',monospace;"><?php echo $nova_hora; ?></strong>
        </div>
      </div>
      <a href="mesa.php" class="btn btn-default" style="font-weight:600;">Voltar às Mesas</a>
    </header>

    <section class="siva-fecho-kpis">
      <div class="siva-fecho-kpi is-blue">
        <i class="fa fa-calendar" style="font-size:22px;" aria-hidden="true"></i>
        <div>
          <div class="siva-fecho-kpi-label">Data de Abertura</div>
          <div class="siva-fecho-kpi-val"><?php echo $dia . '/' . $mes . '/' . $ano; ?></div>
        </div>
      </div>
      <div class="siva-fecho-kpi is-navy">
        <i class="fa fa-clock-o" style="font-size:22px;" aria-hidden="true"></i>
        <div>
          <div class="siva-fecho-kpi-label">Hora de Fecho</div>
          <div class="siva-fecho-kpi-val"><?php echo $nova_hora; ?></div>
        </div>
      </div>
      <div class="siva-fecho-kpi is-green">
        <i class="fa fa-money" style="font-size:22px;" aria-hidden="true"></i>
        <div>
          <div class="siva-fecho-kpi-label">Total Apurado</div>
          <div class="siva-fecho-kpi-val"><?php echo number_format((float)$total_order1, 2); ?> MT</div>
        </div>
      </div>
    </section>

    <section class="siva-fecho-card">
      <form action="" method="post">
        <div class="row">
          <div class="col-md-6">
            <div class="form-group">
              <label for="txtvalor_inicial" style="font-weight:700;font-size:0.92rem;margin-bottom:0.45rem;display:block;">Valor Inicial (MT)</label>
              <input
                type="text"
                id="txtvalor_inicial"
                name="txtvalor_inicial"
                class="siva-fecho-readonly"
                autocomplete="off"
                value="<?php echo htmlspecialchars((string)$valor_inicial_db, ENT_QUOTES, 'UTF-8'); ?>"
                readonly
                tabindex="-1"
              >
            </div>
          </div>

          <div class="col-md-6">
            <div class="form-group">
              <label for="txtvalor_final" style="font-weight:700;font-size:0.92rem;margin-bottom:0.45rem;display:block;">Valor Final (MT)</label>
              <input
                type="text"
                id="txtvalor_final"
                name="txtvalor_final"
                class="siva-fecho-readonly"
                autocomplete="off"
                value="<?php echo htmlspecialchars((string)$total_order1, ENT_QUOTES, 'UTF-8'); ?>"
                readonly
                tabindex="-1"
              >
            </div>
          </div>
        </div>

        <div class="siva-fecho-actions">
          <span style="font-size:0.88rem;color:var(--text-muted);">Ao confirmar o fecho, será encaminhado para a impressão do comprovativo.</span>
          <button type="submit" class="siva-btn-close-register" name="btnaddorder">
            <i class="fa fa-lock" aria-hidden="true"></i>
            <span>Fecho</span>
          </button>
        </div>
      </form>
    </section>
  </div>
</div>

<?php include_once 'footer.php'; ?>
