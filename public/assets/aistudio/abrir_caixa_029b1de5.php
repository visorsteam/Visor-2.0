<?php
include_once '../dbconnect.php';
include_once '../session.php';
include_once '../conexao.php';
include_once 'funcoes_caixa.php';
error_reporting(0);
date_default_timezone_set('Africa/Maputo');

$idfuncionario = (int)$idUser;
$dia = date('d');
$mes = date('m');
$ano = date('Y');
$hora_atual = date('H:i:s');
$siva_caixa_alert = null;

if (isset($_POST['btnaddorder'])) {
  $data = date('Y-m-d');
  $raw_valor = isset($_POST['txtvalor_inicial']) ? str_replace(',', '.', trim((string)$_POST['txtvalor_inicial'])) : '0';

  if (!is_numeric($raw_valor) || (float)$raw_valor < 0) {
    $siva_caixa_alert = [
      'type' => 'warning',
      'title' => 'Valor Inicial Inválido',
      'message' => 'Informe um valor inicial igual ou superior a 0.00 MT para abrir o caixa.',
    ];
  } else {
    $valor_inicial = (float)$raw_valor;
    $valor_final = 0.00;
    $hora = date('H:i:s');
    $hora_final = '00:00:00';
    $data_final = '0000-00-00';
    $estado = 1;
    $closed_by = 0;

    $stmt = $mysqli->prepare("INSERT INTO tbl_caixa (valor_inicial, valor_final, id_user, data, hora, hora_final, data_final, estado, closed_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
    if ($stmt) {
      $stmt->bind_param('ddissssii', $valor_inicial, $valor_final, $idfuncionario, $data, $hora, $hora_final, $data_final, $estado, $closed_by);
      if ($stmt->execute()) {
        $stmt->close();
        if (session_status() === PHP_SESSION_NONE) {
          session_start();
        }
        $_SESSION['siva_flash_alert'] = [
          'type' => 'success',
          'title' => 'Caixa Aberto com Sucesso',
          'message' => 'Turno iniciado às ' . $hora . ' com fundo de ' . number_format($valor_inicial, 2) . ' MT.',
        ];
        header('Location: mesa.php');
        exit;
      } else {
        $siva_caixa_alert = [
          'type' => 'error',
          'title' => 'Erro ao Abrir Caixa',
          'message' => 'Não foi possível registar na base de dados: ' . $stmt->error,
        ];
        $stmt->close();
      }
    } else {
      $siva_caixa_alert = [
        'type' => 'error',
        'title' => 'Erro de Ligação SQL',
        'message' => 'Não foi possível preparar a abertura do caixa.',
      ];
    }
  }
}

include_once 'cabecalho_user.php';
if (!empty($siva_caixa_alert)) {
  echo sivaEmitAlertScript($siva_caixa_alert['type'], $siva_caixa_alert['title'], $siva_caixa_alert['message']);
}

// Verificar se existe caixa aberto para o operador (tbl_caixa)
$caixa_ativo = null;
$stmt_check = $mysqli->prepare("SELECT id, valor_inicial, data, hora
  FROM tbl_caixa
  WHERE id_user = ?
    AND estado = 1
    AND closed_by = 0
    AND data_final = '0000-00-00'
    AND id = (SELECT MAX(id) FROM tbl_caixa WHERE id_user = ?)");
if ($stmt_check) {
  $stmt_check->bind_param('ii', $idfuncionario, $idfuncionario);
  $stmt_check->execute();
  $res_check = $stmt_check->get_result();
  $caixa_ativo = $res_check ? $res_check->fetch_assoc() : null;
  $stmt_check->close();
}

$operador = isset($Nome)
  ? htmlspecialchars($Nome, ENT_QUOTES, 'UTF-8')
  : (isset($_SESSION['username']) ? htmlspecialchars($_SESSION['username'], ENT_QUOTES, 'UTF-8') : 'Operador');
?>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@600;700&family=Public+Sans:wght@400;500;600&display=swap" rel="stylesheet">

<style>
  .siva-caixa-wrap {
    --bg-page: #eef2f7;
    --bg-surface: #ffffff;
    --bg-subtle: #f8fafc;
    --text-main: #0f172a;
    --text-muted: #64748b;
    --border-line: #e2e8f0;
    --navy: #12427a;
    --navy-hover: #0d325e;
    --green: #15803d;
    font-family: 'Public Sans', -apple-system, BlinkMacSystemFont, sans-serif;
    background-color: var(--bg-page);
    color: var(--text-main);
    min-height: calc(100vh - 100px);
    padding: 1.5rem 1.25rem 3rem;
  }

  body.siva-dark .siva-caixa-wrap {
    --bg-page: #020617;
    --bg-surface: #0f172a;
    --bg-subtle: #1e293b;
    --text-main: #f8fafc;
    --text-muted: #94a3b8;
    --border-line: #1e293b;
    --green: #34d399;
  }

  body.siva-dark .siva-caixa-table th { background: #1e293b; color: #e2e8f0; }
  body.siva-dark .siva-caixa-table td { border-bottom-color: #1e293b; color: #f1f5f9; }
  body.siva-dark .siva-caixa-input { background: #020617; color: #f8fafc; border-color: #334155; }

  .siva-caixa-container {
    max-width: 960px;
    margin: 0 auto;
  }

  .siva-caixa-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1.25rem;
  }

  .siva-caixa-title {
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 1.65rem;
    font-weight: 700;
    margin: 0;
  }

  .siva-caixa-sub {
    font-size: 0.96rem;
    color: var(--text-muted);
    margin-top: 0.25rem;
  }

  .siva-caixa-card {
    background: var(--bg-surface);
    border: 1px solid var(--border-line);
    border-top: 3px solid var(--navy);
    border-radius: 12px;
    padding: 1.5rem;
    box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
  }

  .siva-caixa-kpis {
    display: grid;
    grid-template-columns: repeat(1, 1fr);
    gap: 1rem;
    margin-bottom: 1.25rem;
  }

  @media (min-width: 640px) {
    .siva-caixa-kpis {
      grid-template-columns: repeat(3, 1fr);
    }
  }

  .siva-caixa-kpi {
    background: var(--bg-subtle);
    border: 1px solid var(--border-line);
    border-radius: 10px;
    padding: 1rem;
  }

  .siva-caixa-kpi-label {
    font-size: 0.72rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--text-muted);
  }

  .siva-caixa-kpi-val {
    font-family: 'JetBrains Mono', monospace;
    font-size: 1.2rem;
    font-weight: 700;
    margin-top: 0.3rem;
  }

  .siva-caixa-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.875rem;
    margin-bottom: 1.25rem;
  }

  .siva-caixa-table th {
    background: var(--bg-subtle);
    text-align: left;
    padding: 0.75rem 0.9rem;
    border-bottom: 1px solid var(--border-line);
    font-weight: 600;
  }

  .siva-caixa-table td {
    padding: 0.85rem 0.9rem;
    border-bottom: 1px solid var(--border-line);
  }

  .siva-caixa-input {
    width: 100%;
    height: 46px;
    padding: 0 0.95rem;
    border: 1px solid var(--border-line);
    border-radius: 9px;
    background: var(--bg-subtle);
    font-family: 'JetBrains Mono', monospace;
    font-size: 1rem;
    font-weight: 600;
    outline: none;
  }

  .siva-caixa-input:focus { border-color: var(--navy); }

  .siva-caixa-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin-top: 1.25rem;
  }

  .siva-btn-navy {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    height: 42px;
    padding: 0 1.4rem;
    border: none;
    border-radius: 8px;
    background: var(--navy);
    color: #ffffff;
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 0.875rem;
    font-weight: 600;
    text-decoration: none;
    cursor: pointer;
  }

  .siva-btn-navy:hover { background: var(--navy-hover); color: #ffffff; text-decoration: none; }

  .siva-btn-danger {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    height: 40px;
    padding: 0 1.15rem;
    border-radius: 8px;
    background: #dc2626;
    color: #ffffff;
    font-size: 0.82rem;
    font-weight: 600;
    text-decoration: none;
  }

  .siva-btn-danger:hover { background: #b91c1c; color: #ffffff; text-decoration: none; }
</style>

<div class="content-wrapper siva-caixa-wrap">
  <div class="siva-caixa-container">
    <header class="siva-caixa-header">
      <div>
        <h1 class="siva-caixa-title">Controlo de Caixa</h1>
        <div class="siva-caixa-sub">Operador: <strong><?php echo $operador; ?></strong></div>
      </div>
      <a href="mesa.php" class="btn btn-default btn-sm">Ir para Mesas</a>
    </header>

    <?php if ($caixa_ativo) {
      $horas_db = date('H:i:s', strtotime($caixa_ativo['hora']));
      $data_db = date('d/m/Y', strtotime($caixa_ativo['data']));
      $valor_ini_db = number_format((float)$caixa_ativo['valor_inicial'], 2);
      $id_caixa = (int)$caixa_ativo['id'];
    ?>
      <section class="siva-caixa-card">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.75rem;margin-bottom:1.25rem;">
          <h2 style="font-family:'Plus Jakarta Sans',sans-serif;font-size:1.1rem;font-weight:700;margin:0;">
            Caixa inicializado em <?php echo $data_db; ?> às <?php echo $horas_db; ?>
          </h2>
          <span style="font-size:0.78rem;font-weight:700;color:var(--green);">Estado: Aberto</span>
        </div>

        <div class="siva-caixa-kpis">
          <div class="siva-caixa-kpi">
            <div class="siva-caixa-kpi-label">Data de Abertura</div>
            <div class="siva-caixa-kpi-val"><?php echo $data_db; ?></div>
          </div>
          <div class="siva-caixa-kpi">
            <div class="siva-caixa-kpi-label">Hora Inicial</div>
            <div class="siva-caixa-kpi-val"><?php echo $horas_db; ?></div>
          </div>
          <div class="siva-caixa-kpi">
            <div class="siva-caixa-kpi-label">Valor Inicial</div>
            <div class="siva-caixa-kpi-val"><?php echo $valor_ini_db; ?> MT</div>
          </div>
        </div>

        <div style="overflow-x:auto;">
          <table class="siva-caixa-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Valor Inicial</th>
                <th>Hora Inicial</th>
                <th>Ação</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>1</td>
                <td style="font-family:'JetBrains Mono',monospace;font-weight:700;"><?php echo $valor_ini_db; ?> MT</td>
                <td style="font-family:'JetBrains Mono',monospace;"><?php echo $horas_db; ?></td>
                <td>
                  <a href="fechar_caixa.php?id=<?php echo $id_caixa; ?>" class="siva-btn-danger">Fechar Caixa</a>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="siva-caixa-actions">
          <span style="font-size:0.8rem;color:var(--text-muted);">O turno encontra-se ativo para registos nas mesas e balcão.</span>
          <a href="mesa.php" class="siva-btn-navy">Continuar Atendimento</a>
        </div>
      </section>
    <?php } else { ?>
      <section class="siva-caixa-card" style="max-width:560px;">
        <h2 style="font-family:'Plus Jakarta Sans',sans-serif;font-size:1.15rem;font-weight:700;margin:0 0 0.35rem;">
          Abertura de Caixa
        </h2>
        <p style="font-size:0.85rem;color:var(--text-muted);margin:0 0 1.25rem;">
          Dia <?php echo $dia . '/' . $mes . '/' . $ano; ?> &middot; Hora <?php echo $hora_atual; ?>
        </p>

        <form action="" method="post" id="formAbrirCaixa">
          <div class="form-group">
            <label for="txtvalor_inicial" style="font-weight:600;margin-bottom:0.5rem;display:block;font-size:0.95rem;">Valor Inicial (MT)</label>
            <input
              type="number"
              step="0.01"
              min="0"
              id="txtvalor_inicial"
              name="txtvalor_inicial"
              class="siva-caixa-input"
              placeholder="0.00"
              value="0"
              autocomplete="off"
              required
            >
          </div>

          <div class="siva-caixa-actions">
            <span style="font-size:0.85rem;color:var(--text-muted);">
            <button type="submit" class="siva-btn-navy" name="btnaddorder">Continuar</button>
          </div>
        </form>
      </section>
    <?php } ?>
  </div>
</div>

<script>
  $(document).ready(function () {
    $('#formAbrirCaixa').on('submit', function (e) {
      var val = parseFloat($('#txtvalor_inicial').val());
      if (isNaN(val) || val < 0) {
        e.preventDefault();
        if (window.sivaAlert) {
          window.sivaAlert({
            type: 'warning',
            title: 'Valor Inicial Inválido',
            message: 'Introduza um valor numérico igual ou superior a 0.00 MT.',
          });
        }
        $('#txtvalor_inicial').focus();
      }
    });
  });
</script>

<?php include_once 'footer.php'; ?>
