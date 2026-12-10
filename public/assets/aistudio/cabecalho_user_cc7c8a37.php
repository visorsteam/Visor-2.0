<?php
  include_once '../conexao.php';
  if (file_exists(__DIR__ . '/config_atendente.php')) {
    include_once __DIR__ . '/config_atendente.php';
  }

  $siva_prefs = function_exists('sivaGetAttendantPrefs')
    ? sivaGetAttendantPrefs()
    : [
        'theme' => 'light',
        'auto_refresh' => 15,
        'default_filter' => 'all',
        'comfort_scale' => 'normal',
        'default_unit' => 'un',
        'sound_feedback' => 1,
        'confirm_remove' => 0,
      ];

  $sql3 = mysqli_query($mysqli, "SELECT * FROM empresa");
  $res3 = mysqli_fetch_array($sql3);
  $nome_db = isset($res3['nome']) ? htmlspecialchars($res3['nome'], ENT_QUOTES, 'UTF-8') : 'SiVA ERP';
  $operador_nome = isset($Nome) ? htmlspecialchars($Nome, ENT_QUOTES, 'UTF-8') : (isset($_SESSION['username']) ? htmlspecialchars($_SESSION['username'], ENT_QUOTES, 'UTF-8') : 'Operador');
  $is_dark = ($siva_prefs['theme'] === 'dark');

  if (!function_exists('sivaEmitAlertScript')) {
    function sivaEmitAlertScript($type, $title, $message, $redirectUrl = '', $delayMs = 1300) {
      $payload = json_encode([
        'type' => $type,
        'title' => $title,
        'message' => $message,
        'redirectUrl' => $redirectUrl,
        'duration' => $redirectUrl !== '' ? (int)$delayMs : 4500,
      ]);
      return '<script>document.addEventListener("DOMContentLoaded",function(){if(window.sivaAlert){window.sivaAlert(' . $payload . ');}});</script>';
    }
  }

  if (!function_exists('sivaSetFlashAlert')) {
    function sivaSetFlashAlert($type, $title, $message) {
      if (session_status() === PHP_SESSION_NONE) {
        session_start();
      }
      $_SESSION['siva_flash_alert'] = [
        'type' => $type,
        'title' => $title,
        'message' => $message,
      ];
    }
  }

  $siva_flash_alert = null;
  if (isset($_SESSION['siva_flash_alert']) && is_array($_SESSION['siva_flash_alert'])) {
    $siva_flash_alert = $_SESSION['siva_flash_alert'];
    unset($_SESSION['siva_flash_alert']);
  }
?>
<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="utf-8">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>SiVA | Operador</title>
  <meta content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" name="viewport">
  <link rel="shortcut icon" href="../siva.ico">

  <!-- Dependências do Sistema -->
  <script src="../bower_components/jquery/dist/jquery.min.js"></script>
  <script src="../bower_components/bootstrap/dist/js/bootstrap.min.js"></script>
  <script src="../dist/js/adminlte.min.js"></script>
  <script src="../bower_components/sweetalert/sweetalert.js"></script>
  <script src="../bower_components/datatables.net/js/jquery.dataTables.min.js"></script>
  <script src="../bower_components/datatables.net-bs/js/dataTables.bootstrap.min.js"></script>
  <script src="../Chart.js-2.8.0/dist/Chart.min.js"></script>
  <script src="../bower_components/bootstrap-daterangepicker/daterangepicker.js"></script>
  <script src="../bower_components/bootstrap-datepicker/dist/js/bootstrap-datepicker.min.js"></script>
  <script src="../plugins/iCheck/icheck.min.js"></script>
  <script src="../bower_components/select2/dist/js/select2.full.min.js"></script>

  <link rel="stylesheet" href="../bower_components/bootstrap/dist/css/bootstrap.min.css">
  <link rel="stylesheet" href="../bower_components/select2/dist/css/select2.min.css">
  <link rel="stylesheet" href="../bower_components/font-awesome/css/font-awesome.min.css">
  <link rel="stylesheet" href="../bower_components/Ionicons/css/ionicons.min.css">
  <link rel="stylesheet" href="../dist/css/AdminLTE.min.css">
  <link rel="stylesheet" href="../dist/css/skins/skin-blue.min.css">
  <link rel="stylesheet" href="../bower_components/datatables.net-bs/css/dataTables.bootstrap.min.css">
  <link rel="stylesheet" href="../bower_components/bootstrap-daterangepicker/daterangepicker.css">
  <link rel="stylesheet" href="../bower_components/bootstrap-datepicker/dist/css/bootstrap-datepicker.min.css">
  <link rel="stylesheet" href="../plugins/iCheck/all.css">

  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700&family=Public+Sans:wght@400;500;600&display=swap" rel="stylesheet">

  <!-- Tema Executivo SiVA: Cabeçalho/Footer Fixos + Scroll Independente do Sidebar + Alertas Modernos -->
  <style>
    :root {
      --siva-navy-deep: #0b264a;
      --siva-navy-royal: #12427a;
      --siva-navy-hover: #195194;
      --siva-navy-border: rgba(255, 255, 255, 0.12);
      --siva-white: #ffffff;
      --siva-white-muted: rgba(255, 255, 255, 0.84);
      --siva-header-h: 58px;
      --siva-footer-h: 44px;
    }

    body {
      font-family: 'Public Sans', -apple-system, BlinkMacSystemFont, sans-serif;
      background-color: #eef2f7;
      transition: background-color 180ms ease, color 180ms ease;
    }

    body[data-siva-scale="large"] {
      font-size: 15.5px;
    }

    /* Cabeçalho Superior FIXO no topo */
    .skin-blue .main-header {
      position: fixed !important;
      top: 0;
      left: 0;
      right: 0;
      height: var(--siva-header-h);
      z-index: 1030;
      background: linear-gradient(90deg, var(--siva-navy-deep) 0%, var(--siva-navy-royal) 100%);
      border-bottom: 1px solid var(--siva-navy-border);
      box-shadow: 0 2px 12px rgba(11, 38, 74, 0.18);
    }

    .skin-blue .main-header .logo {
      background-color: var(--siva-navy-deep) !important;
      color: var(--siva-white) !important;
      border-right: 1px solid var(--siva-navy-border);
      border-bottom: 1px solid var(--siva-navy-border);
      font-family: 'Plus Jakarta Sans', sans-serif;
      font-weight: 700;
      letter-spacing: -0.01em;
      height: var(--siva-header-h);
      line-height: var(--siva-header-h);
      transition: background-color 150ms ease;
    }

    .skin-blue .main-header .logo:hover {
      background-color: #0e305d !important;
    }

    .skin-blue .main-header .navbar {
      background: transparent !important;
      min-height: var(--siva-header-h);
    }

    .skin-blue .main-header .navbar .sidebar-toggle {
      color: var(--siva-white) !important;
      padding: 19px 18px;
      transition: background-color 150ms ease;
    }

    .skin-blue .main-header .navbar .sidebar-toggle:hover {
      background-color: rgba(255, 255, 255, 0.1) !important;
      color: var(--siva-white) !important;
    }

    .skin-blue .main-header .navbar .nav > li > a {
      color: var(--siva-white) !important;
      height: var(--siva-header-h);
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 0 16px;
      font-weight: 500;
      transition: background-color 150ms ease;
    }

    .skin-blue .main-header .navbar .nav > li > a:hover,
    .skin-blue .main-header .navbar .nav > .open > a {
      background-color: rgba(255, 255, 255, 0.12) !important;
      color: var(--siva-white) !important;
    }

    .siva-config-link {
      border-right: 1px solid rgba(255, 255, 255, 0.1);
    }

    /* Menu Dropdown do Operador */
    .skin-blue .main-header li.user-header {
      background: linear-gradient(135deg, var(--siva-navy-deep), var(--siva-navy-royal)) !important;
      height: auto !important;
      padding: 20px 16px !important;
    }

    .skin-blue .main-header li.user-header p {
      color: var(--siva-white) !important;
      font-family: 'Plus Jakarta Sans', sans-serif;
      font-weight: 600;
      margin: 8px 0 0;
    }

    .navbar-nav > .user-menu > .dropdown-menu {
      border: 1px solid #cbd5e1;
      border-radius: 10px;
      overflow: hidden;
      box-shadow: 0 12px 30px rgba(15, 23, 42, 0.18);
      margin-top: 6px;
    }

    .navbar-nav > .user-menu > .dropdown-menu > .user-footer {
      background-color: #f8fafc;
      padding: 12px;
      display: flex;
      justify-content: space-between;
      gap: 8px;
    }

    .navbar-nav > .user-menu > .dropdown-menu > .user-footer .btn {
      border-radius: 7px;
      font-weight: 600;
      font-size: 12px;
      padding: 7px 12px;
    }

    /* Barra Lateral Esquerda FIXA com SCROLL PRÓPRIO INDEPENDENTE e botão Configurações na base */
    .skin-blue .main-sidebar,
    .skin-blue .left-side {
      position: fixed !important;
      top: var(--siva-header-h) !important;
      bottom: var(--siva-footer-h) !important;
      left: 0 !important;
      height: auto !important;
      min-height: 0 !important;
      padding-top: 0 !important;
      display: flex !important;
      flex-direction: column !important;
      overflow: hidden !important;
      z-index: 1020;
      background: linear-gradient(180deg, var(--siva-navy-deep) 0%, #091f3d 100%) !important;
      border-right: 1px solid var(--siva-navy-border);
    }

    .skin-blue .main-sidebar .sidebar {
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto !important;
      overflow-x: hidden !important;
      padding: 10px 0 14px;
      scrollbar-width: thin;
      scrollbar-color: rgba(255, 255, 255, 0.25) transparent;
    }

    .skin-blue .main-sidebar .sidebar::-webkit-scrollbar {
      width: 6px;
    }

    .skin-blue .main-sidebar .sidebar::-webkit-scrollbar-thumb {
      background: rgba(255, 255, 255, 0.24);
      border-radius: 999px;
    }

    .skin-blue .sidebar-menu > li {
      margin: 4px 8px;
    }

    .skin-blue .sidebar-menu > li > a,
    .skin-blue .sidebar-menu > li > form > button.siva-nav-btn,
    .siva-cfg-sidebar-btn {
      color: var(--siva-white-muted) !important;
      border-left: none !important;
      border-radius: 9px;
      padding: 9px 12px;
      display: flex;
      align-items: center;
      gap: 11px;
      font-size: 14px;
      font-weight: 500;
      width: 100%;
      background: transparent;
      border: none;
      text-align: left;
      cursor: pointer;
      transition: background-color 150ms ease, color 150ms ease, transform 150ms ease;
    }

    .skin-blue .sidebar-menu > li:hover > a,
    .skin-blue .sidebar-menu > li.active > a,
    .skin-blue .sidebar-menu > li.menu-open > a,
    .skin-blue .sidebar-menu > li > form > button.siva-nav-btn:hover,
    .siva-cfg-sidebar-btn:hover {
      background-color: var(--siva-navy-hover) !important;
      color: var(--siva-white) !important;
    }

    /* Ícones coloridos e elegantes do Sidebar */
    .skin-blue .sidebar-menu > li > a > i,
    .skin-blue .sidebar-menu > li > form > button.siva-nav-btn > i,
    .siva-cfg-sidebar-btn > i {
      width: 30px;
      height: 30px;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 15px;
      flex-shrink: 0;
      transition: transform 150ms ease, box-shadow 150ms ease;
    }

    .skin-blue .sidebar-menu > li:hover > a > i,
    .skin-blue .sidebar-menu > li > form > button.siva-nav-btn:hover > i,
    .siva-cfg-sidebar-btn:hover > i {
      transform: scale(1.06);
    }

    .siva-ico-mesas     { background: rgba(56, 189, 248, 0.2);  color: #38bdf8 !important; box-shadow: inset 0 0 0 1px rgba(56, 189, 248, 0.3); }
    .siva-ico-caixa     { background: rgba(52, 211, 153, 0.2);  color: #34d399 !important; box-shadow: inset 0 0 0 1px rgba(52, 211, 153, 0.3); }
    .siva-ico-ajuste    { background: rgba(251, 191, 36, 0.2);  color: #fbbf24 !important; box-shadow: inset 0 0 0 1px rgba(251, 191, 36, 0.3); }
    .siva-ico-balcao    { background: rgba(251, 113, 133, 0.2); color: #fb7185 !important; box-shadow: inset 0 0 0 1px rgba(251, 113, 133, 0.3); }
    .siva-ico-relatorio { background: rgba(167, 139, 250, 0.2); color: #a78bfa !important; box-shadow: inset 0 0 0 1px rgba(167, 139, 250, 0.3); }
    .siva-ico-config    { background: rgba(34, 211, 238, 0.2);  color: #22d3ee !important; box-shadow: inset 0 0 0 1px rgba(34, 211, 238, 0.32); }

    .siva-sub-diario    { color: #38bdf8 !important; }
    .siva-sub-devedores { color: #fbbf24 !important; }
    .siva-sub-acesso    { color: #34d399 !important; }

    .skin-blue .sidebar-menu > li > .treeview-menu {
      background: rgba(255, 255, 255, 0.05) !important;
      border-radius: 8px;
      margin: 4px 0 6px;
      padding: 4px 0;
    }

    .skin-blue .sidebar-menu .treeview-menu > li > a {
      color: rgba(255, 255, 255, 0.84) !important;
      padding: 8px 14px 8px 34px;
      font-size: 13.5px;
      display: flex;
      align-items: center;
      gap: 9px;
      transition: color 150ms ease, background-color 150ms ease;
    }

    .skin-blue .sidebar-menu .treeview-menu > li > a:hover {
      color: var(--siva-white) !important;
      background-color: rgba(255, 255, 255, 0.08);
    }

    .siva-sidebar-footer {
      flex: 0 0 auto;
      padding: 8px;
      border-top: 1px solid var(--siva-navy-border);
      background: rgba(6, 20, 40, 0.55);
    }

    .sidebar-collapse .sidebar-menu > li {
      margin: 4px 6px;
    }

    .sidebar-collapse .sidebar-menu > li > a,
    .sidebar-collapse .sidebar-menu > li > form > button.siva-nav-btn {
      justify-content: center;
      padding: 9px 0;
    }

    @media (min-width: 768px) {
      body.sidebar-collapse .siva-sidebar-footer {
        padding: 8px 6px;
      }
      body.sidebar-collapse .siva-cfg-sidebar-btn {
        justify-content: center;
        padding: 9px 0;
      }
      body.sidebar-collapse .siva-cfg-sidebar-btn span {
        display: none;
      }
      body.sidebar-collapse .main-sidebar:hover .siva-cfg-sidebar-btn {
        justify-content: flex-start;
        padding: 9px 12px;
      }
      body.sidebar-collapse .main-sidebar:hover .siva-cfg-sidebar-btn span {
        display: inline;
      }
    }

    /* Área de conteúdo com margem para cabeçalho e rodapé fixos */
    .content-wrapper,
    .right-side {
      margin-top: var(--siva-header-h) !important;
      padding-bottom: calc(var(--siva-footer-h) + 24px) !important;
      min-height: calc(100vh - var(--siva-header-h)) !important;
    }

    /* Footer FIXO na base da janela em todas as páginas */
    .main-footer {
      position: fixed !important;
      bottom: 0 !important;
      right: 0 !important;
      left: 230px;
      height: var(--siva-footer-h) !important;
      display: flex !important;
      align-items: center;
      justify-content: space-between;
      padding: 0 20px !important;
      margin-left: 0 !important;
      background-color: #ffffff;
      border-top: 1px solid #e2e8f0;
      color: #475569;
      font-size: 12.5px;
      z-index: 1015;
      transition: left 0.3s ease-in-out;
    }

    @media (min-width: 768px) {
      body.sidebar-collapse .main-footer {
        left: 50px !important;
      }
    }

    @media (max-width: 767px) {
      .main-footer {
        left: 0 !important;
        padding: 0 12px !important;
        font-size: 12px;
      }
    }

    /* ============================================================
       MODO ESCURO GLOBAL (Todas as páginas do ambiente Atendente)
       ============================================================ */
    body.siva-dark,
    body.siva-dark .content-wrapper,
    body.siva-dark .right-side {
      background-color: #020617 !important;
      color: #f1f5f9 !important;
    }

    body.siva-dark .main-footer {
      background-color: #0f172a !important;
      border-top-color: #1e293b !important;
      color: #94a3b8 !important;
    }

    body.siva-dark .box,
    body.siva-dark .panel,
    body.siva-dark .well,
    body.siva-dark .modal-content,
    body.siva-dark .dropdown-menu {
      background-color: #0f172a !important;
      border-color: #1e293b !important;
      color: #f1f5f9 !important;
    }

    body.siva-dark .box-header,
    body.siva-dark .modal-header,
    body.siva-dark .modal-footer,
    body.siva-dark .navbar-nav > .user-menu > .dropdown-menu > .user-footer {
      border-color: #1e293b !important;
      background-color: #0f172a !important;
      color: #f1f5f9 !important;
    }

    body.siva-dark .table > thead > tr > th,
    body.siva-dark .table > tbody > tr > td {
      border-color: #1e293b !important;
      color: #e2e8f0 !important;
    }

    body.siva-dark .table-striped > tbody > tr:nth-of-type(odd) {
      background-color: #162033 !important;
    }

    body.siva-dark .form-control,
    body.siva-dark select.form-control,
    body.siva-dark input[type="text"],
    body.siva-dark input[type="number"],
    body.siva-dark input[type="search"],
    body.siva-dark input[type="password"] {
      background-color: #020617 !important;
      border-color: #334155 !important;
      color: #f8fafc !important;
    }

    body.siva-dark .btn-default {
      background-color: #1e293b !important;
      border-color: #334155 !important;
      color: #f1f5f9 !important;
    }

    body.siva-dark .btn-default:hover {
      background-color: #334155 !important;
    }

    /* ============================================================
       SISTEMA GLOBAL DE ALERTAS MODERNOS (SiVA Alert Toast)
       ============================================================ */
    #sivaAlertContainer {
      position: fixed;
      top: 72px;
      right: 20px;
      z-index: 9999;
      display: flex;
      flex-direction: column;
      gap: 10px;
      width: min(410px, calc(100vw - 28px));
      pointer-events: none;
    }

    .siva-toast {
      pointer-events: auto;
      position: relative;
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 14px 16px;
      border-radius: 12px;
      background: #ffffff;
      color: #0f172a;
      border: 1px solid #e2e8f0;
      border-left: 4px solid #12427a;
      box-shadow: 0 14px 32px rgba(15, 23, 42, 0.16);
      animation: sivaToastIn 220ms cubic-bezier(0.16, 1, 0.3, 1);
      overflow: hidden;
    }

    body.siva-dark .siva-toast {
      background: #0f172a;
      color: #f8fafc;
      border-color: #1e293b;
      box-shadow: 0 18px 38px rgba(0, 0, 0, 0.5);
    }

    .siva-toast.is-success { border-left-color: #10b981; }
    .siva-toast.is-error   { border-left-color: #ef4444; }
    .siva-toast.is-warning { border-left-color: #f59e0b; }
    .siva-toast.is-info    { border-left-color: #0ea5e9; }

    .siva-toast-icon {
      width: 34px;
      height: 34px;
      border-radius: 9px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      font-size: 16px;
    }

    .siva-toast.is-success .siva-toast-icon { background: #ecfdf5; color: #059669; }
    .siva-toast.is-error   .siva-toast-icon { background: #fef2f2; color: #dc2626; }
    .siva-toast.is-warning .siva-toast-icon { background: #fffbeb; color: #d97706; }
    .siva-toast.is-info    .siva-toast-icon { background: #eff6ff; color: #0284c7; }

    body.siva-dark .siva-toast.is-success .siva-toast-icon { background: rgba(16, 185, 129, 0.18); color: #34d399; }
    body.siva-dark .siva-toast.is-error   .siva-toast-icon { background: rgba(239, 68, 68, 0.18); color: #f87171; }
    body.siva-dark .siva-toast.is-warning .siva-toast-icon { background: rgba(245, 158, 11, 0.18); color: #fbbf24; }
    body.siva-dark .siva-toast.is-info    .siva-toast-icon { background: rgba(14, 165, 233, 0.18); color: #38bdf8; }

    .siva-toast-body {
      flex: 1;
      min-width: 0;
    }

    .siva-toast-title {
      font-family: 'Plus Jakarta Sans', sans-serif;
      font-size: 14px;
      font-weight: 700;
      line-height: 1.3;
      margin: 0 0 3px;
    }

    .siva-toast-msg {
      font-size: 13px;
      line-height: 1.45;
      color: #475569;
      margin: 0;
    }

    body.siva-dark .siva-toast-msg {
      color: #cbd5e1;
    }

    .siva-toast-close {
      border: none;
      background: transparent;
      color: #94a3b8;
      font-size: 16px;
      line-height: 1;
      padding: 2px 6px;
      border-radius: 6px;
      cursor: pointer;
    }

    .siva-toast-close:hover {
      background: rgba(148, 163, 184, 0.16);
      color: inherit;
    }

    @keyframes sivaToastIn {
      from { opacity: 0; transform: translateY(-10px) scale(0.98); }
      to   { opacity: 1; transform: translateY(0) scale(1); }
    }

    /* Estilos do Modal Compacto de Configurações do Atendente */
    .siva-cfg-modal .modal-dialog {
      max-width: 420px;
      width: calc(100% - 24px);
      margin: 36px auto;
    }

    .siva-cfg-modal .modal-content {
      border-radius: 12px;
      overflow: hidden;
      border: 1px solid #cbd5e1;
      box-shadow: 0 18px 40px rgba(15, 23, 42, 0.22);
    }

    .siva-cfg-header {
      background: linear-gradient(90deg, var(--siva-navy-deep), var(--siva-navy-royal));
      color: #ffffff;
      padding: 12px 16px;
      border-bottom: none;
    }

    .siva-cfg-header .close {
      color: #ffffff;
      opacity: 0.85;
      text-shadow: none;
    }

    .siva-cfg-section-title {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: #64748b;
      margin: 0 0 4px;
    }

    .siva-cfg-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 6px 0;
      border-bottom: 1px solid #e2e8f0;
      font-size: 12.5px;
    }

    body.siva-dark .siva-cfg-row {
      border-bottom-color: #1e293b;
    }

    .siva-cfg-row:last-child {
      border-bottom: none;
    }

    .siva-cfg-select {
      width: 136px !important;
      height: 31px !important;
      padding: 3px 8px !important;
      font-size: 12px !important;
      border-radius: 6px !important;
    }
  </style>
  <script>
    window.SIVA_PREFS = <?php echo json_encode($siva_prefs); ?>;
    window.sivaAlert = function (opts) {
      var cfg = typeof opts === 'string' ? { type: 'info', title: 'Aviso', message: opts } : (opts || {});
      var type = cfg.type || 'info';
      var title = cfg.title || (type === 'success' ? 'Sucesso' : type === 'error' ? 'Erro' : type === 'warning' ? 'Atenção' : 'Informação');
      var message = cfg.message || '';
      var duration = typeof cfg.duration === 'number' ? cfg.duration : 4500;
      var redirectUrl = cfg.redirectUrl || '';

      var container = document.getElementById('sivaAlertContainer');
      if (!container) {
        container = document.createElement('div');
        container.id = 'sivaAlertContainer';
        document.body.appendChild(container);
      }

      var iconClass = type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-times-circle' : type === 'warning' ? 'fa-exclamation-triangle' : 'fa-info-circle';
      var toast = document.createElement('div');
      toast.className = 'siva-toast is-' + type;
      toast.setAttribute('role', type === 'error' ? 'alert' : 'status');

      var iconWrap = document.createElement('div');
      iconWrap.className = 'siva-toast-icon';
      iconWrap.innerHTML = '<i class="fa ' + iconClass + '" aria-hidden="true"></i>';

      var body = document.createElement('div');
      body.className = 'siva-toast-body';
      var tEl = document.createElement('div');
      tEl.className = 'siva-toast-title';
      tEl.textContent = title;
      var mEl = document.createElement('p');
      mEl.className = 'siva-toast-msg';
      mEl.textContent = message;
      body.appendChild(tEl);
      if (message) body.appendChild(mEl);

      var closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'siva-toast-close';
      closeBtn.setAttribute('aria-label', 'Fechar alerta');
      closeBtn.innerHTML = '&times;';
      closeBtn.onclick = function () { toast.remove(); };

      toast.appendChild(iconWrap);
      toast.appendChild(body);
      toast.appendChild(closeBtn);
      container.appendChild(toast);

      if (redirectUrl) {
        setTimeout(function () {
          window.location.href = redirectUrl;
        }, duration > 0 ? duration : 1200);
      } else if (duration > 0) {
        setTimeout(function () {
          if (toast.parentNode) toast.remove();
        }, duration);
      }
    };
  </script>
</head>
<body
  class="hold-transition skin-blue sidebar-mini-expand-feature sidebar-collapse <?php echo $is_dark ? 'siva-dark' : ''; ?>"
  data-siva-scale="<?php echo htmlspecialchars($siva_prefs['comfort_scale'], ENT_QUOTES, 'UTF-8'); ?>"
>
  <div id="sivaAlertContainer" aria-live="polite" aria-atomic="true"></div>

  <?php if (!empty($siva_flash_alert)) { ?>
    <script>
      document.addEventListener('DOMContentLoaded', function () {
        if (window.sivaAlert) {
          window.sivaAlert(<?php echo json_encode($siva_flash_alert); ?>);
        }
      });
    </script>
  <?php } ?>

  <div class="wrapper">
    <header class="main-header">
      <a href="mesa.php" class="logo">
        <span class="logo-mini"><b>SI</b>VA</span>
        <span class="logo-lg"><b><?php echo $nome_db; ?></b></span>
      </a>
      <nav class="navbar navbar-static-top" role="navigation">
        <a href="#" class="sidebar-toggle" data-toggle="push-menu" role="button" aria-label="Alternar menu lateral">
          <span class="sr-only">Alternar navegação</span>
        </a>
        <div class="navbar-custom-menu">
          <ul class="nav navbar-nav">
            <li class="dropdown user user-menu">
              <a href="#" class="dropdown-toggle" data-toggle="dropdown">
                <i class="fa fa-user-circle-o" aria-hidden="true"></i>
                <span class="hidden-xs"><?php echo $operador_nome; ?></span>
                <i class="fa fa-angle-down" aria-hidden="true" style="font-size:12px;opacity:0.85;"></i>
              </a>
              <ul class="dropdown-menu">
                <li class="user-header">
                  <i class="fa fa-user-circle-o" style="font-size:36px;color:#ffffff;" aria-hidden="true"></i>
                  <p><?php echo $operador_nome; ?></p>
                  <small style="color:rgba(255,255,255,0.75);display:block;">Operador &middot; <?php echo $nome_db; ?></small>
                </li>
                <li class="user-footer">
                  <a href="changepassword.php" class="btn btn-default btn-flat">Alterar Senha</a>
                  <a href="../logout.php" class="btn btn-primary btn-flat" style="background:#12427a;border-color:#12427a;color:#fff;">Sair</a>
                </li>
              </ul>
            </li>
          </ul>
        </div>
      </nav>
    </header>

    <aside class="main-sidebar">
      <section class="sidebar">
        <ul class="sidebar-menu" data-widget="tree">
          <li>
            <a href="mesa.php">
              <i class="fa fa-th-large siva-ico-mesas" aria-hidden="true"></i>
              <span>Mesas</span>
            </a>
          </li>
          <li>
            <a href="abrir_caixa.php">
              <i class="fa fa-calculator siva-ico-caixa" aria-hidden="true"></i>
              <span>Caixa</span>
            </a>
          </li>
          <li>
            <a href="ajust_list.php" title="Registar Quebras">
              <i class="fa fa-sliders siva-ico-ajuste" aria-hidden="true"></i>
              <span>Ajuste</span>
            </a>
          </li>
          <li>
            <form action="balcao.php" method="POST" style="margin:0;">
              <input type="hidden" name="txtnome" value="55">
              <input type="hidden" name="id" value="55">
              <button type="submit" class="siva-nav-btn">
                <i class="fa fa-shopping-cart siva-ico-balcao" aria-hidden="true"></i>
                <span>Balcão</span>
              </button>
            </form>
          </li>
          <li class="treeview">
            <a href="#">
              <i class="fa fa-bar-chart siva-ico-relatorio" aria-hidden="true"></i>
              <span>Relatório</span>
              <span class="pull-right-container">
                <i class="fa fa-angle-left pull-right"></i>
              </span>
            </a>
            <ul class="treeview-menu">
              <li><a href="diario.php"><i class="fa fa-calendar siva-sub-diario" aria-hidden="true"></i> <span>Diário</span></a></li>
              <li><a href="relatorio_devedor.php"><i class="fa fa-address-book-o siva-sub-devedores" aria-hidden="true"></i> <span>Devedores</span></a></li>
              <li><a href="acesso_rela.php"><i class="fa fa-shield siva-sub-acesso" aria-hidden="true"></i> <span>Acesso</span></a></li>
            </ul>
          </li>
        </ul>
      </section>

      <div class="siva-sidebar-footer">
        <button
          type="button"
          class="siva-cfg-sidebar-btn"
          data-toggle="modal"
          data-target="#sivaAttendantConfigModal"
          title="Configurações do Atendente"
        >
          <i class="fa fa-cog siva-ico-config" aria-hidden="true"></i>
          <span>Configurações</span>
        </button>
      </div>
    </aside>

    <!-- Modal Compacto: Configurações do Atendente (aplica a todas as páginas) -->
    <div class="modal fade siva-cfg-modal" id="sivaAttendantConfigModal" tabindex="-1" role="dialog" aria-labelledby="sivaCfgTitle">
      <div class="modal-dialog modal-sm" role="document">
        <form id="sivaAttendantConfigForm" action="config_atendente.php" method="POST" class="modal-content">
          <input type="hidden" name="siva_action" value="save_prefs">
          <input type="hidden" name="ajax" value="1">
          <div class="modal-header siva-cfg-header">
            <button type="button" class="close" data-dismiss="modal" aria-label="Fechar"><span aria-hidden="true">&times;</span></button>
            <h4 class="modal-title" id="sivaCfgTitle" style="font-weight:700;font-size:15px;">
              <i class="fa fa-cog" aria-hidden="true" style="color:#22d3ee;margin-right:6px;"></i>Configurações
            </h4>
          </div>

          <div class="modal-body" style="padding:12px 16px;">
            <p class="siva-cfg-section-title">Aparência</p>
            <div class="siva-cfg-row">
              <strong>Tema Global</strong>
              <select name="theme" id="cfgTheme" class="form-control siva-cfg-select">
                <option value="light" <?php echo $siva_prefs['theme'] === 'light' ? 'selected' : ''; ?>>Modo Claro</option>
                <option value="dark" <?php echo $siva_prefs['theme'] === 'dark' ? 'selected' : ''; ?>>Modo Escuro</option>
              </select>
            </div>

            <div class="siva-cfg-row">
              <strong>Escala do Texto</strong>
              <select name="comfort_scale" id="cfgScale" class="form-control siva-cfg-select">
                <option value="normal" <?php echo $siva_prefs['comfort_scale'] === 'normal' ? 'selected' : ''; ?>>Normal</option>
                <option value="large" <?php echo $siva_prefs['comfort_scale'] === 'large' ? 'selected' : ''; ?>>Ampliado</option>
              </select>
            </div>

            <p class="siva-cfg-section-title" style="margin-top:10px;">Mesas &amp; Pedidos</p>
            <div class="siva-cfg-row">
              <strong>Atualização Mesas</strong>
              <select name="auto_refresh" id="cfgRefresh" class="form-control siva-cfg-select">
                <option value="15" <?php echo (int)$siva_prefs['auto_refresh'] === 15 ? 'selected' : ''; ?>>15 segundos</option>
                <option value="30" <?php echo (int)$siva_prefs['auto_refresh'] === 30 ? 'selected' : ''; ?>>30 segundos</option>
                <option value="60" <?php echo (int)$siva_prefs['auto_refresh'] === 60 ? 'selected' : ''; ?>>60 segundos</option>
                <option value="0" <?php echo (int)$siva_prefs['auto_refresh'] === 0 ? 'selected' : ''; ?>>Manual</option>
              </select>
            </div>

            <div class="siva-cfg-row">
              <strong>Filtro Inicial</strong>
              <select name="default_filter" id="cfgFilter" class="form-control siva-cfg-select">
                <option value="all" <?php echo $siva_prefs['default_filter'] === 'all' ? 'selected' : ''; ?>>Todas</option>
                <option value="1" <?php echo $siva_prefs['default_filter'] === '1' ? 'selected' : ''; ?>>A pagar</option>
                <option value="0" <?php echo $siva_prefs['default_filter'] === '0' ? 'selected' : ''; ?>>Livres</option>
              </select>
            </div>

            <div class="siva-cfg-row">
              <strong>Unidade Padrão</strong>
              <select name="default_unit" id="cfgUnit" class="form-control siva-cfg-select">
                <option value="un" <?php echo $siva_prefs['default_unit'] === 'un' ? 'selected' : ''; ?>>Unidade (un)</option>
                <option value="kg" <?php echo $siva_prefs['default_unit'] === 'kg' ? 'selected' : ''; ?>>Quilo (Kg)</option>
              </select>
            </div>

            <div class="siva-cfg-row">
              <strong>Sinal Sonoro</strong>
              <input type="checkbox" name="sound_feedback" value="1" <?php echo !empty($siva_prefs['sound_feedback']) ? 'checked' : ''; ?>>
            </div>

            <div class="siva-cfg-row">
              <strong>Confirmar Remoção</strong>
              <input type="checkbox" name="confirm_remove" value="1" <?php echo !empty($siva_prefs['confirm_remove']) ? 'checked' : ''; ?>>
            </div>
          </div>

          <div class="modal-footer" style="display:flex;justify-content:space-between;align-items:center;padding:10px 16px;">
            <button type="button" id="sivaCfgResetBtn" class="btn btn-default btn-xs">Repor</button>
            <div>
              <button type="button" class="btn btn-default btn-xs" data-dismiss="modal">Fechar</button>
              <button type="submit" class="btn btn-primary btn-xs" style="background:#12427a;border-color:#12427a;padding:4px 12px;">Guardar</button>
            </div>
          </div>
        </form>
      </div>
    </div>

    <script>
      (function () {
        var form = document.getElementById('sivaAttendantConfigForm');
        var resetBtn = document.getElementById('sivaCfgResetBtn');
        var themeSelect = document.getElementById('cfgTheme');
        var scaleSelect = document.getElementById('cfgScale');

        function applyVisualPrefs(theme, scale) {
          if (theme === 'dark') {
            document.body.classList.add('siva-dark');
          } else {
            document.body.classList.remove('siva-dark');
          }
          document.body.setAttribute('data-siva-scale', scale || 'normal');
        }

        if (themeSelect) {
          themeSelect.addEventListener('change', function () {
            applyVisualPrefs(themeSelect.value, scaleSelect ? scaleSelect.value : 'normal');
          });
        }

        if (scaleSelect) {
          scaleSelect.addEventListener('change', function () {
            applyVisualPrefs(themeSelect ? themeSelect.value : 'light', scaleSelect.value);
          });
        }

        if (form) {
          form.addEventListener('submit', function (e) {
            e.preventDefault();
            var data = new FormData(form);
            fetch('config_atendente.php', { method: 'POST', body: data })
              .then(function (r) { return r.json(); })
              .then(function (res) {
                if (res && res.prefs) {
                  window.SIVA_PREFS = res.prefs;
                  applyVisualPrefs(res.prefs.theme, res.prefs.comfort_scale);
                }
                if (window.jQuery) {
                  window.jQuery('#sivaAttendantConfigModal').modal('hide');
                }
                if (window.sivaAlert) {
                  window.sivaAlert({
                    type: 'success',
                    title: 'Preferências guardadas',
                    message: 'As configurações do atendente foram aplicadas a todas as páginas.',
                    duration: 900,
                    redirectUrl: window.location.href
                  });
                } else {
                  window.location.reload();
                }
              })
              .catch(function () {
                if (window.sivaAlert) {
                  window.sivaAlert({
                    type: 'error',
                    title: 'Erro ao guardar',
                    message: 'Não foi possível guardar as preferências. A submeter diretamente...'
                  });
                }
                form.submit();
              });
          });
        }

        if (resetBtn) {
          resetBtn.addEventListener('click', function () {
            var data = new FormData();
            data.append('siva_action', 'reset_prefs');
            data.append('ajax', '1');
            fetch('config_atendente.php', { method: 'POST', body: data })
              .then(function () {
                if (window.sivaAlert) {
                  window.sivaAlert({
                    type: 'info',
                    title: 'Padrões repostos',
                    message: 'As preferências do atendente voltaram aos valores iniciais.',
                    duration: 900,
                    redirectUrl: window.location.href
                  });
                } else {
                  window.location.reload();
                }
              })
              .catch(function () {
                if (window.sivaAlert) {
                  window.sivaAlert({
                    type: 'error',
                    title: 'Falha ao repor padrões',
                    message: 'Verifique a ligação ao servidor e tente novamente.'
                  });
                }
              });
          });
        }
      })();
    </script>
