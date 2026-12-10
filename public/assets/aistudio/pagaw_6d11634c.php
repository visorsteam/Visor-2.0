<?php
include_once '../dbconnect.php';
include_once '../session.php';
include_once '../conexao.php';

include_once 'cabecalho_user.php';

$ref = isset($_GET['id']) ? trim((string)$_GET['id']) : '';

if (isset($_POST['btnupdateorder'])) {
  $txt_total = $_POST['txttotal'];
  $mesa_text = $_POST['txtmesa'];
  $txt_mesas = $_POST['txt_mesa'];
  $txt_customer_name = $_POST['txtcustomer'];
  $txt_order_date = date('Y-m-d', strtotime($_POST['orderdate']));
  $disconto_text = $_POST['txtdiscount'];
  $pagar_text = $_POST['txtpaid'];
  $troco_text = $_POST['txtdue'];

  $insert_mesa = $pdo->prepare("UPDATE tbl_mesa SET status=:estado where cod_mesa=$txt_mesas");
  $insert_mesa->bindParam(':estado', $mesa_text);
  $insert_mesa->execute();
}

$pdf_url = '../recibo1/pdf.php?id=' . urlencode($ref);
?>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@600;700&family=Public+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">

<style>
  .siva-print-wrap {
    --bg-page: #eef2f7;
    --bg-surface: #ffffff;
    --bg-subtle: #f8fafc;
    --text-main: #0f172a;
    --text-muted: #64748b;
    --border-line: #e2e8f0;
    --navy: #12427a;
    --navy-hover: #0d325e;
    --green: #16a34a;
    --green-hover: #15803d;
    font-family: 'Public Sans', -apple-system, BlinkMacSystemFont, sans-serif;
    background-color: var(--bg-page);
    color: var(--text-main);
    min-height: calc(100vh - 102px);
    padding: 1.5rem 1.25rem 3rem;
  }

  body.siva-dark .siva-print-wrap {
    --bg-page: #020617;
    --bg-surface: #0f172a;
    --bg-subtle: #1e293b;
    --text-main: #f8fafc;
    --text-muted: #94a3b8;
    --border-line: #1e293b;
  }

  .siva-print-container { max-width: 960px; margin: 0 auto; }

  .siva-print-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1.25rem;
  }

  .siva-print-title {
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 1.65rem;
    font-weight: 700;
    margin: 0;
  }

  .siva-print-sub {
    font-size: 0.96rem;
    color: var(--text-muted);
    margin-top: 0.25rem;
  }

  .siva-print-card {
    background: var(--bg-surface);
    border: 1px solid var(--border-line);
    border-top: 3px solid var(--green);
    border-radius: 12px;
    overflow: hidden;
    box-shadow: 0 2px 6px rgba(15, 23, 42, 0.06);
  }

  .siva-print-card-head {
    background: var(--navy);
    color: #ffffff;
    padding: 0.95rem 1.25rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 1.02rem;
    font-weight: 700;
  }

  .siva-print-actions {
    padding: 1.35rem;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    border-bottom: 1px solid var(--border-line);
  }

  .siva-print-btn-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
  }

  .siva-btn-print {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    height: 46px;
    padding: 0 1.5rem;
    border: none;
    border-radius: 9px;
    background: var(--green);
    color: #ffffff;
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 0.96rem;
    font-weight: 700;
    cursor: pointer;
  }

  .siva-btn-print:hover { background: var(--green-hover); }

  .siva-btn-pdf {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    height: 46px;
    padding: 0 1.3rem;
    border-radius: 9px;
    background: var(--navy);
    color: #ffffff;
    font-family: 'Plus Jakarta Sans', sans-serif;
    font-size: 0.92rem;
    font-weight: 700;
    text-decoration: none;
  }

  .siva-btn-pdf:hover { background: var(--navy-hover); color: #ffffff; text-decoration: none; }

  .siva-btn-back {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    height: 44px;
    padding: 0 1.2rem;
    border-radius: 9px;
    background: #d97706;
    color: #ffffff;
    font-size: 0.9rem;
    font-weight: 700;
    text-decoration: none;
  }

  .siva-btn-back:hover { background: #b45309; color: #ffffff; text-decoration: none; }

  .siva-pdf-preview-box {
    background: var(--bg-subtle);
    padding: 1rem;
  }

  .siva-pdf-frame {
    width: 100%;
    height: 520px;
    border: 1px solid var(--border-line);
    border-radius: 8px;
    background: #ffffff;
  }
</style>

<div class="content-wrapper siva-print-wrap">
  <div class="siva-print-container">
    <header class="siva-print-header">
      <div>
        <h1 class="siva-print-title">Imprimir Recibo</h1>
        <div class="siva-print-sub">
          Fatura <strong style="font-family:'JetBrains Mono',monospace;">#<?php echo htmlspecialchars($ref, ENT_QUOTES, 'UTF-8'); ?></strong> &middot; Pagamento finalizado
        </div>
      </div>
      <a href="mesa.php" class="siva-btn-back">
        <i class="fa fa-arrow-left" aria-hidden="true"></i>
        <span>Voltar às Mesas</span>
      </a>
    </header>

    <section class="siva-print-card">
      <div class="siva-print-card-head">
        <span>Recibo da venda #<?php echo htmlspecialchars($ref, ENT_QUOTES, 'UTF-8'); ?></span>
        <span style="font-family:'JetBrains Mono',monospace;font-size:0.86rem;">PDF · Impressão Direta</span>
      </div>

      <div class="siva-print-actions">
        <div>
          <strong style="font-size:1.02rem;display:block;">Pronto para imprimir na impressora</strong>
          <span style="font-size:0.88rem;color:var(--text-muted);">Clique em Imprimir Recibo para enviar diretamente para a impressora configurada.</span>
        </div>

        <div class="siva-print-btn-group">
          <button type="button" id="btnPrintReceipt" class="siva-btn-print">
            <i class="fa fa-print" aria-hidden="true"></i>
            <span>Imprimir Recibo</span>
          </button>
          <a href="<?php echo htmlspecialchars($pdf_url, ENT_QUOTES, 'UTF-8'); ?>" target="_blank" class="siva-btn-pdf">
            <i class="fa fa-file-pdf-o" aria-hidden="true"></i>
            <span>Abrir PDF</span>
          </a>
        </div>
      </div>

      <div class="siva-pdf-preview-box">
        <iframe
          id="sivaReceiptFrame"
          class="siva-pdf-frame"
          src="<?php echo htmlspecialchars($pdf_url, ENT_QUOTES, 'UTF-8'); ?>"
          title="Recibo PDF da venda <?php echo htmlspecialchars($ref, ENT_QUOTES, 'UTF-8'); ?>"
        ></iframe>
      </div>
    </section>
  </div>
</div>

<script>
  (function () {
    var frame = document.getElementById('sivaReceiptFrame');
    var printBtn = document.getElementById('btnPrintReceipt');
    var autoPrinted = false;

    function triggerPrinter() {
      if (!frame || !frame.contentWindow) return;
      try {
        frame.contentWindow.focus();
        frame.contentWindow.print();
        if (window.sivaAlert) {
          window.sivaAlert({
            type: 'success',
            title: 'Recibo Enviado à Impressora',
            message: 'Diálogo de impressão aberto para a fatura #<?php echo htmlspecialchars($ref, ENT_QUOTES, 'UTF-8'); ?>.'
          });
        }
      } catch (err) {
        if (window.sivaAlert) {
          window.sivaAlert({
            type: 'warning',
            title: 'Impressão Direta Indisponível',
            message: 'Utilize o botão "Abrir PDF" para concluir a impressão do recibo.'
          });
        }
      }
    }

    if (frame) {
      frame.addEventListener('load', function () {
        if (!autoPrinted) {
          autoPrinted = true;
          setTimeout(triggerPrinter, 450);
        }
      });
    }

    if (printBtn) {
      printBtn.addEventListener('click', triggerPrinter);
    }
  })();
</script>

<?php include_once 'footer.php'; ?>
