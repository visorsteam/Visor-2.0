<?php
include_once '../dbconnect.php';
include_once '../session.php';
include_once '../conexao.php';
error_reporting(0);

$ref = isset($_GET['id']) ? trim((string)$_GET['id']) : '';

include_once 'cabecalho_user.php';

$start_alert = null;

if (isset($_POST['btnaddorder'])) {
  $nome_cliente = isset($_POST['txtnome']) ? trim((string)$_POST['txtnome']) : '';
  $invoice = '00000';

  $select = "SELECT * FROM client_order_detalhes WHERE id_order='{$ref}'";
  $result = mysqli_query($mysqli, $select);

  if ($result && $result->num_rows != 0) {
    $start_alert = [
      'type' => 'warning',
      'title' => 'Ordem Já Registada',
      'message' => 'Já existe uma ordem registada para esta mesa (' . $ref . ').'
    ];
  }

  $insert = $pdo->prepare("INSERT INTO client_order_detalhes(nome,id_order,invoice_id) VALUES(:c_nome,:c_order,:invoice_id)");
  $insert->bindParam(':c_nome', $nome_cliente);
  $insert->bindParam(':c_order', $ref);
  $insert->bindParam(':invoice_id', $invoice);

  if ($insert->execute()) {
    $start_alert = [
      'type' => 'success',
      'title' => 'Venda Iniciada',
      'message' => 'Cliente registado. Pode começar a adicionar os produtos do pedido.',
      'redirectUrl' => 'createorder.php?id=' . urlencode($ref),
      'delayMs' => 1000
    ];
  } else {
    $start_alert = [
      'type' => 'error',
      'title' => 'Erro ao Salvar',
      'message' => 'Não foi possível registar os dados do cliente. Tente novamente.'
    ];
  }
}

if (isset($_POST['tipoBtn'])) {
  $tipoPro = $_POST['txtTipo'];
  $insert = $pdo->prepare("INSERT INTO tbl_tipo(tipo) VALUES(:tipo)");
  $insert->bindParam(':tipo', $tipoPro);
  if ($insert->execute()) {
    $start_alert = [
      'type' => 'success',
      'title' => 'Registado com Sucesso',
      'message' => 'Tipo registado com sucesso.',
      'redirectUrl' => 'addproduct.php',
      'delayMs' => 1000
    ];
  } else {
    $start_alert = [
      'type' => 'error',
      'title' => 'Não Registado',
      'message' => 'Não foi possível guardar o registo.'
    ];
  }
}

if (!empty($start_alert)) {
  echo sivaEmitAlertScript(
    $start_alert['type'],
    $start_alert['title'],
    $start_alert['message'],
    isset($start_alert['redirectUrl']) ? $start_alert['redirectUrl'] : '',
    isset($start_alert['delayMs']) ? (int)$start_alert['delayMs'] : 4500
  );
}
?>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@600;700&family=Public+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">

<style>
  .siva-start-wrap {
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
    padding: 1.75rem 1.25rem 3rem;
  }

  body.siva-dark .siva-start-wrap {
    --bg-page: #020617;
    --bg-surface: #0f172a;
    --bg-subtle: #1e293b;
    --text-main: #f8fafc;
    --text-muted: #94a3b8;
    --border-line: #1e293b;
  }

  body.siva-dark .siva-start-input { background: #020617; color: #f8fafc; border-color: #334155; }

  .siva-start-container { max-width: 640px; margin: 0 auto; }

  .siva-start-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1.25rem;
  }

  .siva-start-title {
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 1.65rem;
    font-weight: 700;
    margin: 0;
  }

  .siva-start-sub {
    font-size: 0.96rem;
    color: var(--text-muted);
    margin-top: 0.25rem;
  }

  .siva-start-card {
    background: var(--bg-surface);
    border: 1px solid var(--border-line);
    border-top: 3px solid var(--navy);
    border-radius: 12px;
    padding: 1.65rem;
    box-shadow: 0 1px 4px rgba(15, 23, 42, 0.06);
  }

  .siva-start-input {
    width: 100%;
    height: 48px;
    padding: 0 1rem;
    border: 1px solid var(--border-line);
    border-radius: 9px;
    background: var(--bg-subtle);
    font-size: 1rem;
    font-weight: 600;
    outline: none;
  }

  .siva-start-input:focus { border-color: var(--navy); }

  .siva-start-footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin-top: 1.5rem;
    padding-top: 1.15rem;
    border-top: 1px solid var(--border-line);
  }

  .siva-btn-start {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    height: 44px;
    padding: 0 1.65rem;
    border: none;
    border-radius: 9px;
    background: var(--navy);
    color: #ffffff;
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 0.95rem;
    font-weight: 700;
    cursor: pointer;
  }

  .siva-btn-start:hover { background: var(--navy-hover); }
</style>

<div class="content-wrapper siva-start-wrap">
  <div class="siva-start-container">
    <header class="siva-start-header">
      <div>
        <h1 class="siva-start-title">Iniciar Venda</h1>
        <div class="siva-start-sub">
          Código da mesa: <strong style="font-family:'JetBrains Mono',monospace;"><?php echo htmlspecialchars($ref, ENT_QUOTES, 'UTF-8'); ?></strong>
        </div>
      </div>
      <a href="mesa.php" class="btn btn-default" style="font-weight:600;">Voltar às Mesas</a>
    </header>

    <section class="siva-start-card">
      <form action="" method="post" id="formStartOrder">
        <div class="form-group" style="margin-bottom:0;">
          <label for="txtnome" style="font-weight:700;font-size:0.95rem;margin-bottom:0.5rem;display:block;">Nome do Cliente</label>
          <input
            type="text"
            id="txtnome"
            name="txtnome"
            class="siva-start-input"
            placeholder="Ex: Carlos Mabunda ou Consumidor Final"
            autocomplete="off"
            autofocus
          >
        </div>

        <div class="siva-start-footer">
          <span style="font-size:0.86rem;color:var(--text-muted);">Identifique o cliente antes de adicionar os produtos.</span>
          <button type="submit" class="siva-btn-start" name="btnaddorder">
            <span>Continuar</span>
            <i class="fa fa-arrow-right" aria-hidden="true"></i>
          </button>
        </div>
      </form>
    </section>
  </div>
</div>

<script>
  $(document).ready(function () {
    $('#formStartOrder').on('submit', function (e) {
      var nome = ($('#txtnome').val() || '').trim();
      if (!nome) {
        e.preventDefault();
        if (window.sivaAlert) {
          window.sivaAlert({
            type: 'warning',
            title: 'Nome do Cliente Obrigatório',
            message: 'Introduza o nome ou referência do cliente para continuar.'
          });
        }
        $('#txtnome').focus();
      }
    });
  });
</script>

<?php include_once 'footer.php'; ?>
