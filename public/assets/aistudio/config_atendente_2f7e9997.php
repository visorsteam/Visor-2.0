<?php
/**
 * Gestor de Configurações Pessoais do Atendente (SiVA POS)
 * Escopo estrito de operador/atendente (sem definições administrativas ou de gestão).
 * Armazena preferências em sessão e cookie persistente para todas as páginas.
 */

if (session_status() === PHP_SESSION_NONE) {
  session_start();
}

function sivaDefaultAttendantPrefs() {
  return [
    'theme' => 'light',           // 'light' | 'dark'
    'auto_refresh' => 15,         // 15 | 30 | 60 | 0
    'default_filter' => 'all',    // 'all' | '1' | '0'
    'comfort_scale' => 'normal',  // 'normal' | 'large'
    'default_unit' => 'un',       // 'un' | 'kg'
    'sound_feedback' => 1,        // 1 | 0
    'confirm_remove' => 0,        // 1 | 0
  ];
}

function sivaSanitizeAttendantPrefs($raw) {
  $defaults = sivaDefaultAttendantPrefs();
  if (!is_array($raw)) {
    return $defaults;
  }

  $theme = (isset($raw['theme']) && $raw['theme'] === 'dark') ? 'dark' : 'light';

  $allowedRefresh = [0, 15, 30, 60];
  $refresh = isset($raw['auto_refresh']) ? (int)$raw['auto_refresh'] : 15;
  if (!in_array($refresh, $allowedRefresh, true)) {
    $refresh = 15;
  }

  $allowedFilters = ['all', '1', '0'];
  $filter = isset($raw['default_filter']) ? (string)$raw['default_filter'] : 'all';
  if (!in_array($filter, $allowedFilters, true)) {
    $filter = 'all';
  }

  $scale = (isset($raw['comfort_scale']) && $raw['comfort_scale'] === 'large') ? 'large' : 'normal';
  $unit = (isset($raw['default_unit']) && $raw['default_unit'] === 'kg') ? 'kg' : 'un';
  $sound = !empty($raw['sound_feedback']) ? 1 : 0;
  $confirm = !empty($raw['confirm_remove']) ? 1 : 0;

  return [
    'theme' => $theme,
    'auto_refresh' => $refresh,
    'default_filter' => $filter,
    'comfort_scale' => $scale,
    'default_unit' => $unit,
    'sound_feedback' => $sound,
    'confirm_remove' => $confirm,
  ];
}

function sivaGetAttendantPrefs() {
  if (isset($_SESSION['siva_attendant_prefs']) && is_array($_SESSION['siva_attendant_prefs'])) {
    return sivaSanitizeAttendantPrefs($_SESSION['siva_attendant_prefs']);
  }

  if (!empty($_COOKIE['siva_attendant_prefs'])) {
    $decoded = json_decode($_COOKIE['siva_attendant_prefs'], true);
    if (is_array($decoded)) {
      $prefs = sivaSanitizeAttendantPrefs($decoded);
      $_SESSION['siva_attendant_prefs'] = $prefs;
      return $prefs;
    }
  }

  return sivaDefaultAttendantPrefs();
}

function sivaSaveAttendantPrefs($input) {
  $prefs = sivaSanitizeAttendantPrefs($input);
  $_SESSION['siva_attendant_prefs'] = $prefs;

  $cookiePayload = json_encode($prefs);
  if (!headers_sent()) {
    setcookie('siva_attendant_prefs', $cookiePayload, [
      'expires' => time() + (30 * 24 * 60 * 60),
      'path' => '/',
      'httponly' => false,
      'samesite' => 'Lax',
    ]);
  }

  return $prefs;
}

// Endpoint direto quando chamado via POST (AJAX ou formulário tradicional)
if (basename($_SERVER['SCRIPT_FILENAME']) === 'config_atendente.php' && $_SERVER['REQUEST_METHOD'] === 'POST') {
  $action = isset($_POST['siva_action']) ? $_POST['siva_action'] : 'save_prefs';

  if ($action === 'reset_prefs') {
    $saved = sivaSaveAttendantPrefs(sivaDefaultAttendantPrefs());
  } else {
    $saved = sivaSaveAttendantPrefs($_POST);
  }

  $isAjax = (
    (!empty($_SERVER['HTTP_X_REQUESTED_WITH']) && strtolower($_SERVER['HTTP_X_REQUESTED_WITH']) === 'xmlhttprequest') ||
    (isset($_POST['ajax']) && $_POST['ajax'] === '1')
  );

  if ($isAjax) {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => true, 'prefs' => $saved]);
    exit;
  }

  $back = !empty($_SERVER['HTTP_REFERER']) ? $_SERVER['HTTP_REFERER'] : 'mesa.php';
  header('Location: ' . $back);
  exit;
}
