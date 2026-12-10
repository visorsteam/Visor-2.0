<?php
  // Sistema de licença
  function verificarLicenca() {
    $arquivo_licenca = 'licenca.txt';

    if (!file_exists($arquivo_licenca)) {
      return false;
    }

    $licenca = trim(file_get_contents($arquivo_licenca));
    if (empty($licenca)) {
      return false;
    }

    $partes = explode('|', $licenca);
    if (count($partes) != 2) {
      return false;
    }

    $data_expiracao = $partes[0];
    $hash = $partes[1];

    $hoje = date('Y-m-d');
    if ($hoje > $data_expiracao) {
      return false;
    }

    $chave_secreta = 'maphezu_sistema';
    $hash_esperado = md5($data_expiracao . $chave_secreta);

    return hash_equals($hash_esperado, $hash);
  }

  if (!verificarLicenca()) {
    header('Location: licenca_expirada.php');
    exit();
  }

  include_once 'conexao.php';
  include_once 'config_imagem.php';

  $sql1 = mysqli_query($mysqli, "SELECT * FROM empresa LIMIT 1");
  $res1 = mysqli_fetch_array($sql1);
  $nome_db = isset($res1['nome']) ? htmlspecialchars($res1['nome'], ENT_QUOTES, 'UTF-8') : 'SiVA ERP';
  $nuit_db = isset($res1['nuit']) ? htmlspecialchars($res1['nuit'], ENT_QUOTES, 'UTF-8') : '';
  $contacto_db = isset($res1['contacto']) ? htmlspecialchars($res1['contacto'], ENT_QUOTES, 'UTF-8') : '';
  $logo_src = isset($nome_imagem_logo) ? htmlspecialchars($nome_imagem_logo, ENT_QUOTES, 'UTF-8') : '';

  $estado = 1; // 1 = ativo, 2 = inativo
?>
<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>SiVA | Iniciar Sessão</title>

  <!-- PWA SIVA -->
  <link rel="manifest" href="/manifest.json">
  <meta name="theme-color" content="#0984e3">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
  <meta name="apple-mobile-web-app-title" content="SiVA">
  <link rel="apple-touch-icon" href="/images/siva-icon-192.png">
  <link rel="shortcut icon" href="siva.ico">

  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@600;700&family=Public+Sans:wght@400;500;600&display=swap" rel="stylesheet">

  <style>
    :root {
      --bg-canvas: #ffffff;
      --bg-subtle: #f8fafc;
      --bg-panel: #0b1324;
      --text-primary: #0f172a;
      --text-secondary: #475569;
      --text-muted: #64748b;
      --border-hairline: #e2e8f0;
      --accent: #0984e3;
      --accent-hover: #0770c2;
      --accent-ring: rgba(9, 132, 227, 0.22);
      --danger: #dc2626;
    }

    @media (prefers-color-scheme: dark) {
      :root {
        --bg-canvas: #0f172a;
        --bg-subtle: #1e293b;
        --bg-panel: #070d1a;
        --text-primary: #f8fafc;
        --text-secondary: #cbd5e1;
        --text-muted: #94a3b8;
        --border-hairline: #1e293b;
      }
    }

    *, *::before, *::after {
      box-sizing: border-box;
    }

    html, body {
      margin: 0;
      padding: 0;
      min-height: 100%;
      font-family: 'Public Sans', -apple-system, BlinkMacSystemFont, sans-serif;
      background-color: var(--bg-canvas);
      color: var(--text-primary);
      -webkit-font-smoothing: antialiased;
    }

    .auth-shell {
      display: grid;
      grid-template-columns: 1fr;
      min-height: 100vh;
    }

    @media (min-width: 1024px) {
      .auth-shell {
        grid-template-columns: 5fr 7fr;
      }
    }

    /* Painel Institucional */
    .brand-panel {
      position: relative;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 2rem 1.5rem;
      background:
        radial-gradient(circle at 18% 20%, rgba(9, 132, 227, 0.28), transparent 55%),
        linear-gradient(160deg, #0b1324 0%, #0f1c36 55%, #070d1a 100%);
      color: #ffffff;
      overflow: hidden;
    }

    @media (min-width: 1024px) {
      .brand-panel {
        padding: 3rem;
      }
    }

    .brand-grid-lines {
      position: absolute;
      inset: 0;
      background-image:
      background-size: 48px 48px;
      pointer-events: none;
    }

    .brand-top {
      position: relative;
      z-index: 1;
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }

    .brand-logo-img {
      max-height: 44px;
      width: auto;
      object-fit: contain;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.96);
      padding: 4px 8px;
    }

    .brand-copy {
      position: relative;
      z-index: 1;
      margin-top: 2.5rem;
    }

    @media (max-width: 1023px) {
      .brand-copy {
        display: none;
      }
    }

    .brand-headline {
      font-family: 'Plus Jakarta Sans', sans-serif;
      font-size: clamp(1.75rem, 2.5vw, 2.5rem);
      font-weight: 700;
      line-height: 1.15;
      letter-spacing: -0.02em;
      margin: 0 0 1rem;
      max-width: 18ch;
      text-wrap: balance;
    }

    .brand-subtext {
      font-size: 0.95rem;
      line-height: 1.6;
      color: rgba(226, 232, 240, 0.82);
      max-width: 38ch;
      margin: 0 0 1.75rem;
    }

    .brand-pillars {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.65rem;
      font-size: 0.8125rem;
      color: rgba(203, 213, 225, 0.85);
    }

    /* Painel de Formulário */
    .form-panel {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 1.5rem;
      background-color: var(--bg-canvas);
    }

    @media (min-width: 640px) {
      .form-panel {
        padding: 2.5rem 3rem;
      }
    }

    .company-strip {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem 1rem;
      font-size: 0.8125rem;
      color: var(--text-muted);
    }

    .mono-num {
      font-family: 'JetBrains Mono', monospace;
      font-variant-numeric: tabular-nums;
    }

    .form-container {
      width: 100%;
      max-width: 420px;
      margin: auto;
      padding: 2rem 0;
    }

    .form-title {
      font-family: 'Plus Jakarta Sans', sans-serif;
      font-size: clamp(1.625rem, 2vw, 2rem);
      font-weight: 700;
      letter-spacing: -0.02em;
      margin: 0 0 0.5rem;
      color: var(--text-primary);
    }

    .form-subtitle {
      font-size: 0.9375rem;
      line-height: 1.55;
      color: var(--text-secondary);
      margin: 0 0 2rem;
    }

    .field-group {
      margin-bottom: 1.25rem;
    }

    .field-label {
      display: block;
      font-size: 0.875rem;
      font-weight: 500;
      color: var(--text-primary);
      margin-bottom: 0.5rem;
    }

    .input-wrap {
      position: relative;
      display: flex;
      align-items: center;
    }

    .input-icon {
      position: absolute;
      left: 0.875rem;
      width: 18px;
      height: 18px;
      color: var(--text-muted);
      pointer-events: none;
    }

    .field-input {
      width: 100%;
      height: 46px;
      padding: 0 2.75rem 0 2.65rem;
      font-size: 0.9375rem;
      font-family: inherit;
      color: var(--text-primary);
      background-color: var(--bg-subtle);
      border: 1px solid var(--border-hairline);
      border-radius: 10px;
      outline: none;
      transition: border-color 150ms ease, box-shadow 150ms ease, background-color 150ms ease;
    }

    .field-input:focus {
      background-color: var(--bg-canvas);
      border-color: var(--accent);
      box-shadow: 0 0 0 3px var(--accent-ring);
    }

    .toggle-pw {
      position: absolute;
      right: 0.25rem;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 40px;
      height: 40px;
      background: transparent;
      border: none;
      color: var(--text-muted);
      cursor: pointer;
      border-radius: 8px;
    }

    .toggle-pw:hover {
      color: var(--text-primary);
    }

    .form-options {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      margin: 1rem 0 1.5rem;
      font-size: 0.875rem;
      color: var(--text-secondary);
    }

    .remember-label {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
      cursor: pointer;
      min-height: 36px;
    }

    .remember-label input {
      width: 16px;
      height: 16px;
      accent-color: var(--accent);
      cursor: pointer;
    }

    .btn-submit {
      width: 100%;
      height: 48px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      background-color: var(--accent);
      color: #ffffff;
      border: none;
      border-radius: 10px;
      font-family: 'Plus Jakarta Sans', sans-serif;
      font-size: 0.95rem;
      font-weight: 600;
      cursor: pointer;
      transition: background-color 150ms ease, transform 120ms ease;
    }

    .btn-submit:hover {
      background-color: var(--accent-hover);
    }

    .btn-submit:active {
      transform: translateY(1px);
    }

    .btn-submit:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }

    .form-footer {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem 1rem;
      padding-top: 1.5rem;
      border-top: 1px solid var(--border-hairline);
      font-size: 0.8125rem;
      color: var(--text-muted);
    }

    .inactive-box {
      max-width: 440px;
      margin: auto;
      padding: 2.25rem;
      border: 1px solid var(--border-hairline);
      border-radius: 14px;
      background: var(--bg-subtle);
      text-align: center;
    }
  </style>
</head>
<body>
<?php if ($estado == 1) { ?>
  <main class="auth-shell">
    <aside class="brand-panel">
      <div class="brand-grid-lines" aria-hidden="true"></div>
      <div class="brand-top">
        <?php if (!empty($logo_src)) { ?>
          <img src="<?php echo $logo_src; ?>" alt="<?php echo $nome_db; ?>" class="brand-logo-img">
        <?php } else { ?>
          <strong style="font-family:'Plus Jakarta Sans',sans-serif;font-size:1.25rem;letter-spacing:-0.02em;">SiVA</strong>
        <?php } ?>
      </div>

      <div class="brand-copy">
        <h2 class="brand-headline">Gestão empresarial integrada com clareza e rigor.</h2>
        <p class="brand-subtext">
          Aceda aos módulos de faturação, controlo de stock e relatórios fiscais da sua organização num ambiente seguro.
        </p>
        <div class="brand-pillars">
          <span>Faturação</span>
          <span aria-hidden="true">&middot;</span>
          <span>Inventário</span>
          <span aria-hidden="true">&middot;</span>
          <span>Controlo Fiscal</span>
        </div>
      </div>
    </aside>

    <section class="form-panel">
      <div class="company-strip">
        <span><?php echo $nome_db; ?></span>
        <?php if (!empty($nuit_db)) { ?>
          <span class="mono-num">NUIT <?php echo $nuit_db; ?></span>
        <?php } ?>
      </div>

      <div class="form-container">
        <h1 class="form-title">Bem-vindo ao SiVA</h1>
        <p class="form-subtitle">Introduza as suas credenciais para aceder à sua conta.</p>

        <form action="login.php" method="post">
          <div class="field-group">
            <label for="txt_email" class="field-label">Usuário</label>
            <div class="input-wrap">
              <svg class="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                <circle cx="12" cy="7" r="4"></circle>
              </svg>
              <input
                id="txt_email"
                type="text"
                name="txt_email"
                class="field-input"
                placeholder="Nome de usuário ou e-mail"
                required
                autocomplete="username"
              >
            </div>
          </div>

          <div class="field-group">
            <label for="txt_senha" class="field-label">Senha</label>
            <div class="input-wrap">
              <svg class="input-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
              </svg>
              <input
                id="txt_senha"
                type="password"
                name="txt_senha"
                class="field-input"
                placeholder="Introduza a sua senha"
                required
                autocomplete="current-password"
              >
              <button
                type="button"
                class="toggle-pw"
                id="togglePasswordBtn"
                aria-label="Mostrar ou ocultar senha"
              >
                <svg id="eyeIcon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                  <circle cx="12" cy="12" r="3"></circle>
                </svg>
              </button>
            </div>
          </div>

          <div class="form-options">
            <label class="remember-label">
              <input type="checkbox" name="remember_me" value="1">
              <span>Manter sessão iniciada</span>
            </label>
          </div>

          <button type="submit" name="btn_login" class="btn-submit">
            <span>Acessar</span>
          </button>
        </form>
      </div>

      <footer class="form-footer">
        <span>Powered by <strong>SIVA SOFTWARE</strong></span>
        <?php if (!empty($contacto_db)) { ?>
          <span class="mono-num">Suporte: +258 874515502
        <?php } ?>
      </footer>
    </section>
  </main>

  <script>
    (function () {
      var btn = document.getElementById('togglePasswordBtn');
      var input = document.getElementById('txt_senha');
      if (!btn || !input) return;
      btn.addEventListener('click', function () {
        var isHidden = input.type === 'password';
        input.type = isHidden ? 'text' : 'password';
        btn.setAttribute('aria-pressed', isHidden ? 'true' : 'false');
      });
    })();
  </script>
<?php } else { ?>
  <main style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:1.5rem;">
    <section class="inactive-box">
      <h1 class="form-title" style="font-size:1.5rem;">Serviço Temporariamente Indisponível</h1>
      <p class="form-subtitle" style="margin-bottom:0;">
        O acesso na nuvem encontra-se desativado para esta instância (OUT OF CLOUD). Contacte o suporte técnico da SIVA Software.
      </p>
    </section>
  </main>
<?php } ?>
</body>
</html>
