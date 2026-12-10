<?php
  if (session_status() === PHP_SESSION_NONE) {
    session_start();
  }

  include_once '../conexao.php';
  $sql3 = mysqli_query($mysqli, "SELECT * FROM empresa");
  $res3 = mysqli_fetch_array($sql3);
  $nome_db = isset($res3['nome']) ? htmlspecialchars($res3['nome'], ENT_QUOTES, 'UTF-8') : 'SiVA ERP';
  $admin_nome = isset($Nome) ? htmlspecialchars($Nome, ENT_QUOTES, 'UTF-8') : (isset($_SESSION['username']) ? htmlspecialchars($_SESSION['username'], ENT_QUOTES, 'UTF-8') : 'Administrador');

  // Preferências visuais do ambiente Administrador (via cookie persistente + sessão)
  $siva_admin_prefs = [
    'theme' => 'light',
    'comfort_scale' => 'normal',
    'sidebar_collapsed' => 0,
  ];
  if (!empty($_COOKIE['siva_admin_prefs'])) {
    $decoded_prefs = json_decode($_COOKIE['siva_admin_prefs'], true);
    if (is_array($decoded_prefs)) {
      $siva_admin_prefs['theme'] = (isset($decoded_prefs['theme']) && $decoded_prefs['theme'] === 'dark') ? 'dark' : 'light';
      $siva_admin_prefs['comfort_scale'] = (isset($decoded_prefs['comfort_scale']) && $decoded_prefs['comfort_scale'] === 'large') ? 'large' : 'normal';
      $siva_admin_prefs['sidebar_collapsed'] = !empty($decoded_prefs['sidebar_collapsed']) ? 1 : 0;
    }
  }
  $_SESSION['siva_admin_prefs'] = $siva_admin_prefs;
  $is_dark = ($siva_admin_prefs['theme'] === 'dark');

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

  $current_route = basename($_SERVER['PHP_SELF']);
?>
<!DOCTYPE html>
<html lang="pt">
<head>
  <meta charset="utf-8">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>Administrador | Dashboard</title>
  <meta content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" name="viewport">
  <link rel="shortcut icon" href="../siva.ico">

  <!-- Scripts Originais do Ambiente Administrador -->
  <script src="../bower_components/jquery/dist/jquery.min.js"></script>
  <script src="../bower_components/bootstrap/dist/js/bootstrap.min.js"></script>
  <script src="../dist/js/adminlte.min.js"></script>
  <script src="../dist/push.min.js"></script>
  <script src="../Chart.js-2.8.0/dist/Chart.min.js"></script>
  <script src="../bower_components/sweetalert/sweetalert2.all.min.js"></script>
  <script src="../bower_components/datatables.net/js/jquery.dataTables.min.js"></script>
  <script src="../bower_components/datatables.net-bs/js/dataTables.bootstrap.min.js"></script>
  <script src="../plugins/iCheck/icheck.min.js"></script>
  <script src="../bower_components/bootstrap-daterangepicker/daterangepicker.js"></script>
  <script src="../bower_components/bootstrap-datepicker/dist/js/bootstrap-datepicker.min.js"></script>
  <script src="../bower_components/select2/dist/js/select2.full.min.js"></script>
  <script src="https://code.jquery.com/ui/1.12.1/jquery-ui.js"></script>
  <script src="../jsalert/push.min.js"></script>

  <!-- Estilos Originais do Sistema -->
  <link rel="stylesheet" href="../bower_components/bootstrap/dist/css/bootstrap.min.css">
  <link rel="stylesheet" href="../bower_components/font-awesome/css/font-awesome.min.css">
  <link rel="stylesheet" href="../bower_components/Ionicons/css/ionicons.min.css">
  <link rel="stylesheet" href="../dist/css/AdminLTE.min.css">
  <link rel="stylesheet" href="../dist/css/skins/skin-blue.min.css">
  <link rel="stylesheet" href="../bower_components/bootstrap-daterangepicker/daterangepicker.css">
  <link rel="stylesheet" href="../bower_components/bootstrap-datepicker/dist/css/bootstrap-datepicker.min.css">
  <link rel="stylesheet" href="../bower_components/select2/dist/css/select2.min.css">
  <link rel="stylesheet" href="../plugins/iCheck/all.css">
  <link rel="stylesheet" href="../bower_components/datatables.net-bs/css/dataTables.bootstrap.min.css">
  <link rel="stylesheet" href="//code.jquery.com/ui/1.12.1/themes/base/jquery-ui.css">

  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700&family=Public+Sans:wght@400;500;600&display=swap" rel="stylesheet">

  <!-- Arquitetura SiVA Executivo (Admin): Cabeçalho/Footer Fixos + Sidebar com Scroll Independente + Modo Claro/Escuro + Alertas -->
  <style>
    :root {
      --siva-navy-deep: #0b264a;
      --siva-navy-royal: #12427a;
      --siva-navy-hover: #195194;
      --siva-navy-border: rgba(255, 255, 255, 0.12);
      --siva-white: #ffffff;
      --siva-white-muted: rgba(255, 255, 255, 0.85);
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

    /* Cabeçalho Superior FIXO em Azul Marinho Real Profundo */
    .skin-blue .main-header {
      position: fixed !important;
      top: 0;
      left: 0;
      right: 0;
      height: var(--siva-header-h);
      z-index: 1030;
      background: linear-gradient(90deg, var(--siva-navy-deep) 0%, var(--siva-navy-royal) 100%);
      border-bottom: 1px solid var(--siva-navy-border);
      box-shadow: 0 2px 12px rgba(11, 38, 74, 0.22);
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

    .siva-admin-badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 9px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.14);
      border: 1px solid rgba(255, 255, 255, 0.22);
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: #ffffff;
    }

    .siva-nav-divider {
      border-right: 1px solid rgba(255, 255, 255, 0.1);
    }

    /* Menu Dropdown do Administrador */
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

    /* Barra Lateral Esquerda FIXA com SCROLL PRÓPRIO INDEPENDENTE */
    .skin-blue .main-sidebar,
    .skin-blue .left-side {
      position: fixed !important;
      top: var(--siva-header-h) !important;
      bottom: var(--siva-footer-h) !important;
      left: 0 !important;
      height: auto !important;
      min-height: 0 !important;
      padding-top: 0 !important;
      overflow-y: auto !important;
      overflow-x: hidden !important;
      z-index: 1020;
      background: linear-gradient(180deg, var(--siva-navy-deep) 0%, #091f3d 100%) !important;
      border-right: 1px solid var(--siva-navy-border);
      scrollbar-width: thin;
      scrollbar-color: rgba(255, 255, 255, 0.25) transparent;
    }

    .skin-blue .main-sidebar::-webkit-scrollbar {
      width: 6px;
    }

    .skin-blue .main-sidebar::-webkit-scrollbar-thumb {
      background: rgba(255, 255, 255, 0.24);
      border-radius: 999px;
    }

    .skin-blue .main-sidebar .sidebar {
      padding: 10px 0 22px;
    }

    .skin-blue .sidebar-menu > li.header {
      background: transparent !important;
      color: rgba(255, 255, 255, 0.48) !important;
      font-size: 10.5px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      padding: 10px 18px 6px;
    }

    .skin-blue .sidebar-menu > li:not(.header) {
      margin: 4px 8px;
    }

    .skin-blue .sidebar-menu > li > a {
      color: var(--siva-white-muted) !important;
      border-left: none !important;
      border-radius: 8px;
      padding: 11px 14px;
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 14px;
      font-weight: 500;
      transition: background-color 150ms ease, color 150ms ease;
    }

    .skin-blue .sidebar-menu > li:hover > a,
    .skin-blue .sidebar-menu > li.active > a,
    .skin-blue .sidebar-menu > li.menu-open > a {
      background-color: var(--siva-navy-hover) !important;
      color: var(--siva-white) !important;
    }

    .skin-blue .sidebar-menu > li > a > i,
    .skin-blue .sidebar-menu > li > a > img {
      width: 20px;
      text-align: center;
      font-size: 16px;
      color: var(--siva-white);
      flex-shrink: 0;
    }

    .skin-blue .sidebar-menu > li > a > img {
      height: 18px;
      object-fit: contain;
      filter: brightness(0) invert(1);
    }

    .skin-blue .sidebar-menu > li > a > span:not(.pull-right-container) {
      flex: 1;
      min-width: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .skin-blue .sidebar-menu > li > a > .pull-right-container {
      position: static !important;
      margin-top: 0 !important;
      margin-left: auto;
      display: inline-flex;
      align-items: center;
    }

    .skin-blue .sidebar-menu > li > .treeview-menu {
      background: rgba(255, 255, 255, 0.05) !important;
      border-radius: 8px;
      margin: 4px 0 6px;
      padding: 4px 0;
    }

    .skin-blue .sidebar-menu .treeview-menu > li > a {
      color: rgba(255, 255, 255, 0.8) !important;
      padding: 8px 14px 8px 34px;
      font-size: 13px;
      display: flex;
      align-items: center;
      gap: 10px;
      border-radius: 6px;
      margin: 1px 6px;
      transition: color 150ms ease, background-color 150ms ease;
    }

    .skin-blue .sidebar-menu .treeview-menu > li > a > i {
      width: 16px;
      text-align: center;
      font-size: 13px !important;
      color: rgba(255, 255, 255, 0.85) !important;
      flex-shrink: 0;
    }

    .skin-blue .sidebar-menu .treeview-menu > li > a:hover,
    .skin-blue .sidebar-menu .treeview-menu > li.active > a {
      color: var(--siva-white) !important;
      background-color: rgba(255, 255, 255, 0.1);
    }

    /* Item Desenvolvedor */
    .skin-blue .sidebar-menu > li.siva-dev-item > a,
    .skin-blue .sidebar-menu > li.siva-dev-item > a > i,
    .skin-blue .sidebar-menu > li.siva-dev-item .treeview-menu > li > a,
    .skin-blue .sidebar-menu > li.siva-dev-item .treeview-menu > li > a > i {
      color: #fda4af !important;
    }

    .sidebar-collapse .sidebar-menu > li:not(.header) {
      margin: 4px 6px;
    }

    .sidebar-collapse .sidebar-menu > li > a {
      justify-content: center;
      padding: 12px 0;
    }

    /* Área de conteúdo alinhada ao cabeçalho e rodapé fixos */
    .content-wrapper,
    .right-side {
      margin-top: var(--siva-header-h) !important;
      padding-bottom: calc(var(--siva-footer-h) + 24px) !important;
      min-height: calc(100vh - var(--siva-header-h)) !important;
    }

    /* Footer FIXO compatível com todas as páginas Admin */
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
       MODO ESCURO GLOBAL (Todas as páginas do ambiente Administrador)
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
    body.siva-dark .info-box,
    body.siva-dark .modal-content,
    body.siva-dark .dropdown-menu {
      background-color: #0f172a !important;
      border-color: #1e293b !important;
      color: #f1f5f9 !important;
    }

    body.siva-dark .box-header,
    body.siva-dark .box-footer,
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
    body.siva-dark input[type="date"],
    body.siva-dark input[type="email"],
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

    .siva-toast-body { flex: 1; min-width: 0; }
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
    body.siva-dark .siva-toast-msg { color: #cbd5e1; }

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
    .siva-toast-close:hover { background: rgba(148, 163, 184, 0.16); color: inherit; }

    @keyframes sivaToastIn {
      from { opacity: 0; transform: translateY(-10px) scale(0.98); }
      to   { opacity: 1; transform: translateY(0) scale(1); }
    }

    /* Modal de Aparência do Administrador */
    .siva-cfg-modal .modal-content {
      border-radius: 14px;
      overflow: hidden;
      border: 1px solid #cbd5e1;
    }
    .siva-cfg-header {
      background: linear-gradient(90deg, var(--siva-navy-deep), var(--siva-navy-royal));
      color: #ffffff;
      padding: 16px 22px;
      border-bottom: none;
    }
    .siva-cfg-header .close { color: #ffffff; opacity: 0.85; text-shadow: none; }
    .siva-cfg-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      padding: 12px 0;
      border-bottom: 1px solid #e2e8f0;
    }
    body.siva-dark .siva-cfg-row { border-bottom-color: #1e293b; }
    .siva-cfg-row:last-child { border-bottom: none; }
  </style>

  <script>
    window.SIVA_ADMIN_PREFS = <?php echo json_encode($siva_admin_prefs); ?>;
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
  class="hold-transition skin-blue sidebar-mini <?php echo !empty($siva_admin_prefs['sidebar_collapsed']) ? 'sidebar-collapse ' : ''; ?><?php echo $is_dark ? 'siva-dark ' : ''; ?><?php echo isset($body_class) ? htmlspecialchars($body_class, ENT_QUOTES, 'UTF-8') : ''; ?>"
  data-siva-scale="<?php echo htmlspecialchars($siva_admin_prefs['comfort_scale'], ENT_QUOTES, 'UTF-8'); ?>"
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
    <!-- Main Header -->
    <header class="main-header">
      <a href="darshboard" class="logo">
        <span class="logo-mini"><b>Si</b>VA</span>
        <span class="logo-lg"><b><?php echo $nome_db; ?></b></span>
      </a>

      <nav class="navbar navbar-static-top" role="navigation">
        <a href="#" class="sidebar-toggle" data-toggle="push-menu" role="button" aria-label="Alternar menu lateral">
          <span class="sr-only">Toggle navigation</span>
        </a>

        <div class="navbar-custom-menu">
          <ul class="nav navbar-nav">
            <li class="siva-nav-divider hidden-xs">
              <a href="#" id="sivaAdminQuickThemeBtn" title="Alternar Modo Claro / Escuro">
                <i class="fa <?php echo $is_dark ? 'fa-sun-o' : 'fa-moon-o'; ?>" id="sivaAdminThemeIcon" aria-hidden="true"></i>
                <span class="hidden-sm hidden-xs"><?php echo $is_dark ? 'Claro' : 'Escuro'; ?></span>
              </a>
            </li>

            <li class="siva-nav-divider">
              <a href="#" data-toggle="modal" data-target="#sivaAdminPrefsModal" title="Aparência da Interface Administrativa">
                <i class="fa fa-sliders" aria-hidden="true"></i>
                <span class="hidden-xs">Aparência</span>
              </a>
            </li>

            <!-- User Account Menu -->
            <li class="dropdown user user-menu">
              <a href="#" class="dropdown-toggle" data-toggle="dropdown">
                <i class="fa fa-user-circle-o" aria-hidden="true"></i>
                <span class="hidden-xs">Olá <b><?php echo $admin_nome; ?></b></span>
                <span class="siva-admin-badge hidden-sm hidden-xs">Admin</span>
                <i class="fa fa-angle-down" aria-hidden="true" style="font-size:12px;opacity:0.85;"></i>
              </a>
              <ul class="dropdown-menu">
                <li class="user-header">
                  <i class="fa fa-user-circle-o" style="font-size:38px;color:#ffffff;" aria-hidden="true"></i>
                  <p>
                    <?php echo $admin_nome; ?>
                    <small style="color:rgba(255,255,255,0.78);display:block;margin-top:4px;">Powered by SiVA Software</small>
                  </p>
                </li>
                <li class="user-footer">
                  <a href="changepassword" class="btn btn-default btn-flat">Alterar Profile</a>
                  <a href="../logout" class="btn btn-primary btn-flat" style="background:#12427a;border-color:#12427a;color:#fff;">Sair</a>
                </li>
              </ul>
            </li>
          </ul>
        </div>
      </nav>
    </header>

    <!-- Left side column: Barra lateral fixa com scroll independente -->
    <aside class="main-sidebar">
      <section class="sidebar">
        <ul class="sidebar-menu" data-widget="tree">
          <li class="header">Administração</li>

          <li class="<?php echo ($current_route === 'darshboard.php' || $current_route === 'darshboard') ? 'active' : ''; ?>">
            <a href="darshboard">
              <img src="../images/icons8-speed1.png" alt="">
              <span>Dashboard</span>
            </a>
          </li>

          <!-- Registar -->
          <li class="treeview">
            <a href="#">
              <i class="fa fa-edit" aria-hidden="true"></i>
              <span>Registar</span>
              <span class="pull-right-container"><i class="fa fa-angle-left pull-right"></i></span>
            </a>
            <ul class="treeview-menu">
              <li class="hidden"><a href="addproduct"><i class="fa fa-circle-o-notch"></i><span>Produto</span></a></li>
              <li><a href="category"><i class="fa fa-circle-o-notch"></i><span>Categoria</span></a></li>
              <li><a href="expense_categories.php"><i class="fa fa-circle-o-notch"></i><span>Categoria Despesa</span></a></li>
              <li><a href="expenses.php"><i class="fa fa-circle-o-notch"></i><span>Despesas</span></a></li>
              <li><a href="registration"><i class="fa fa-user"></i><span>Usuário</span></a></li>
              <li><a href="forncedor"><i class="fa fa-users"></i><span>Fornecedores</span></a></li>
              <li><a href="mesa"><i class="fa fa-table"></i><span>Mesa</span></a></li>
              <li><a href="armazem"><i class="fa fa-archive"></i><span>Armazem</span></a></li>
            </ul>
          </li>

          <!-- Relatórios -->
          <li class="treeview">
            <a href="#">
              <i class="fa fa-bar-chart" aria-hidden="true"></i>
              <span>Relatórios</span>
              <span class="pull-right-container"><i class="fa fa-angle-left pull-right"></i></span>
            </a>
            <ul class="treeview-menu">
              <li><a href="diariobar"><i class="fa fa-calendar"></i><span>Movimentos Diários</span></a></li>
              <li><a href="tablereport"><i class="fa fa-calendar"></i><span>Movimentos Periódicos</span></a></li>
              <li><a href="transfer_history"><i class="fa fa-exchange"></i><span>Histórico de Transferência</span></a></li>
              <li><a href="entradas"><i class="fa fa-sign-in"></i><span>Entradas</span></a></li>
              <li><a href="relatorio_despesas.php"><i class="fa fa-file-text-o"></i><span>Relatório de Despesas</span></a></li>
              <li><a href="diariovendas"><i class="fa fa-line-chart"></i><span>Relatório de Vendas Diários</span></a></li>
              <li><a href="periodicovendas"><i class="fa fa-area-chart"></i><span>Relatório de Vendas Periódicos</span></a></li>
              <li><a href="relatorio_devedor"><i class="fa fa-address-book-o"></i><span>Relatório de Devedores</span></a></li>
              <li><a href="rela_acesso"><i class="fa fa-shield"></i><span>Acesso</span></a></li>
              <li><a href="acesso_user.php"><i class="fa fa-user-secret"></i><span>Acesso por Usuário</span></a></li>
              <li><a href="ajust_list.php"><i class="fa fa-sliders"></i><span>Relatório de Quebras</span></a></li>
              <li><a href="relatorio_financeiro.php"><i class="fa fa-pie-chart"></i><span>Relatório Financeiro</span></a></li>
            </ul>
          </li>

          <!-- Actualizar -->
          <li class="treeview">
            <a href="#">
              <i class="fa fa-refresh" aria-hidden="true"></i>
              <span>Actualizar</span>
              <span class="pull-right-container"><i class="fa fa-angle-left pull-right"></i></span>
            </a>
            <ul class="treeview-menu">
              <li><a href="actualiza_stock.php"><i class="fa fa-cubes"></i><span>Actualizar Stock</span></a></li>
              <li><a href="productlist.php"><i class="fa fa-list-alt"></i><span>Listagem de Produtos</span></a></li>
            </ul>
          </li>

          <!-- Inventário -->
          <li class="treeview">
            <a href="#">
              <i class="fa fa-calculator" aria-hidden="true"></i>
              <span>Inventário</span>
              <span class="pull-right-container"><i class="fa fa-angle-left pull-right"></i></span>
            </a>
            <ul class="treeview-menu">
              <li><a href="inventario.php"><i class="fa fa-clipboard"></i><span>Fazer Contagem</span></a></li>
              <li><a href="inventario_relatorio.php"><i class="fa fa-folder-open-o"></i><span>Relatorios</span></a></li>
            </ul>
          </li>

          <?php
          // Verificar se o usuário tem permissões de desenvolvedor
          if (isset($_SESSION['txt_email'])) {
              $safe_email = mysqli_real_escape_string($mysqli, $_SESSION['txt_email']);
              $sql_user_check = mysqli_query($mysqli, "SELECT role FROM tbl_user WHERE useremail = '" . $safe_email . "'");
              if ($sql_user_check) {
                  $user_check = mysqli_fetch_array($sql_user_check);
                  if (!empty($user_check['role']) && $user_check['role'] == 'dev') {
          ?>
          <li class="treeview siva-dev-item">
            <a href="#">
              <i class="fa fa-cogs" aria-hidden="true"></i>
              <span>Desenvolvedor</span>
              <span class="pull-right-container"><i class="fa fa-angle-left pull-right"></i></span>
            </a>
            <ul class="treeview-menu">
              <li><a href="dev_panel.php"><i class="fa fa-wrench"></i><span>Painel Dev</span></a></li>
            </ul>
          </li>
          <?php
                  }
              }
          }
          ?>
        </ul>
      </section>
    </aside>

    <!-- Modal: Aparência da Interface do Administrador -->
    <div class="modal fade siva-cfg-modal" id="sivaAdminPrefsModal" tabindex="-1" role="dialog" aria-labelledby="sivaAdminCfgTitle">
      <div class="modal-dialog" role="document">
        <form id="sivaAdminPrefsForm" class="modal-content">
          <div class="modal-header siva-cfg-header">
            <button type="button" class="close" data-dismiss="modal" aria-label="Fechar"><span aria-hidden="true">&times;</span></button>
            <h4 class="modal-title" id="sivaAdminCfgTitle" style="font-weight:700;">
              <i class="fa fa-sliders" aria-hidden="true"></i> Aparência do Painel Administrativo
            </h4>
            <small style="color:rgba(255,255,255,0.82);">Preferências visuais aplicadas em todas as páginas de administração.</small>
          </div>

          <div class="modal-body" style="padding:20px 22px;">
            <div class="siva-cfg-row">
              <div>
                <strong>Tema do Sistema</strong>
                <div class="text-muted" style="font-size:12px;">Alterna entre modo claro e escuro em todas as páginas.</div>
              </div>
              <select id="adminCfgTheme" class="form-control" style="width:170px;">
                <option value="light" <?php echo $siva_admin_prefs['theme'] === 'light' ? 'selected' : ''; ?>>Modo Claro</option>
                <option value="dark" <?php echo $siva_admin_prefs['theme'] === 'dark' ? 'selected' : ''; ?>>Modo Escuro</option>
              </select>
            </div>

            <div class="siva-cfg-row">
              <div>
                <strong>Escala de Leitura</strong>
                <div class="text-muted" style="font-size:12px;">Aumenta o conforto visual de tabelas e formulários.</div>
              </div>
              <select id="adminCfgScale" class="form-control" style="width:170px;">
                <option value="normal" <?php echo $siva_admin_prefs['comfort_scale'] === 'normal' ? 'selected' : ''; ?>>Normal</option>
                <option value="large" <?php echo $siva_admin_prefs['comfort_scale'] === 'large' ? 'selected' : ''; ?>>Ampliado</option>
              </select>
            </div>

            <div class="siva-cfg-row">
              <div>
                <strong>Menu Lateral Recolhido por Padrão</strong>
                <div class="text-muted" style="font-size:12px;">Mantém a barra lateral compacta para maior área de gráficos e tabelas.</div>
              </div>
              <input type="checkbox" id="adminCfgCollapsed" <?php echo !empty($siva_admin_prefs['sidebar_collapsed']) ? 'checked' : ''; ?>>
            </div>
          </div>

          <div class="modal-footer" style="display:flex;justify-content:space-between;align-items:center;">
            <button type="button" id="sivaAdminCfgResetBtn" class="btn btn-default btn-sm">Repor Padrões</button>
            <div>
              <button type="button" class="btn btn-default btn-sm" data-dismiss="modal">Fechar</button>
              <button type="submit" class="btn btn-primary btn-sm" style="background:#12427a;border-color:#12427a;">Aplicar Preferências</button>
            </div>
          </div>
        </form>
      </div>
    </div>

    <script>
      (function () {
        var form = document.getElementById('sivaAdminPrefsForm');
        var quickBtn = document.getElementById('sivaAdminQuickThemeBtn');
        var resetBtn = document.getElementById('sivaAdminCfgResetBtn');
        var themeSelect = document.getElementById('adminCfgTheme');
        var scaleSelect = document.getElementById('adminCfgScale');
        var collapsedCheck = document.getElementById('adminCfgCollapsed');

        function saveAdminPrefsCookie(prefs) {
          var maxAge = 30 * 24 * 60 * 60;
          document.cookie = 'siva_admin_prefs=' + encodeURIComponent(JSON.stringify(prefs)) + '; path=/; max-age=' + maxAge + '; SameSite=Lax';
          window.SIVA_ADMIN_PREFS = prefs;
        }

        function applyAdminVisualPrefs(prefs) {
          if (prefs.theme === 'dark') {
            document.body.classList.add('siva-dark');
          } else {
            document.body.classList.remove('siva-dark');
          }
          document.body.setAttribute('data-siva-scale', prefs.comfort_scale || 'normal');
          if (prefs.sidebar_collapsed) {
            document.body.classList.add('sidebar-collapse');
          } else {
            document.body.classList.remove('sidebar-collapse');
          }

          var icon = document.getElementById('sivaAdminThemeIcon');
          if (icon) {
            icon.className = 'fa ' + (prefs.theme === 'dark' ? 'fa-sun-o' : 'fa-moon-o');
            if (icon.nextElementSibling) {
              icon.nextElementSibling.textContent = prefs.theme === 'dark' ? 'Claro' : 'Escuro';
            }
          }
        }

        if (quickBtn) {
          quickBtn.addEventListener('click', function (e) {
            e.preventDefault();
            var current = window.SIVA_ADMIN_PREFS || { theme: 'light', comfort_scale: 'normal', sidebar_collapsed: 0 };
            var nextTheme = current.theme === 'dark' ? 'light' : 'dark';
            var nextPrefs = {
              theme: nextTheme,
              comfort_scale: current.comfort_scale || 'normal',
              sidebar_collapsed: current.sidebar_collapsed ? 1 : 0
            };
            if (themeSelect) themeSelect.value = nextTheme;
            saveAdminPrefsCookie(nextPrefs);
            applyAdminVisualPrefs(nextPrefs);
            if (window.sivaAlert) {
              window.sivaAlert({
                type: 'info',
                title: nextTheme === 'dark' ? 'Modo Escuro Ativado' : 'Modo Claro Ativado',
                message: 'A preferência visual foi aplicada a todas as páginas do administrador.',
                duration: 2400
              });
            }
          });
        }

        if (form) {
          form.addEventListener('submit', function (e) {
            e.preventDefault();
            var prefs = {
              theme: themeSelect ? themeSelect.value : 'light',
              comfort_scale: scaleSelect ? scaleSelect.value : 'normal',
              sidebar_collapsed: (collapsedCheck && collapsedCheck.checked) ? 1 : 0
            };
            saveAdminPrefsCookie(prefs);
            applyAdminVisualPrefs(prefs);
            if (window.jQuery) {
              window.jQuery('#sivaAdminPrefsModal').modal('hide');
            }
            if (window.sivaAlert) {
              window.sivaAlert({
                type: 'success',
                title: 'Aparência atualizada',
                message: 'As preferências visuais do painel administrativo foram guardadas.',
                duration: 2800
              });
            }
          });
        }

        if (resetBtn) {
          resetBtn.addEventListener('click', function () {
            var defaults = { theme: 'light', comfort_scale: 'normal', sidebar_collapsed: 0 };
            if (themeSelect) themeSelect.value = 'light';
            if (scaleSelect) scaleSelect.value = 'normal';
            if (collapsedCheck) collapsedCheck.checked = false;
            saveAdminPrefsCookie(defaults);
            applyAdminVisualPrefs(defaults);
            if (window.jQuery) {
              window.jQuery('#sivaAdminPrefsModal').modal('hide');
            }
            if (window.sivaAlert) {
              window.sivaAlert({
                type: 'info',
                title: 'Padrões repostos',
                message: 'A interface do administrador voltou ao tema claro e escala padrão.',
                duration: 2600
              });
            }
          });
        }
      })();
    </script>
