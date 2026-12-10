<?php
include("conexao.php");

if (!function_exists('verificarLicenca')) {
  function verificarLicenca() {
    $arquivo_licenca = 'licenca.txt';
    if (!file_exists($arquivo_licenca)) return false;
    $licenca = trim(file_get_contents($arquivo_licenca));
    if (empty($licenca)) return false;
    $partes = explode('|', $licenca);
    if (count($partes) != 2) return false;
    $data_expiracao = $partes[0];
    $hash = $partes[1];
    $hoje = date('Y-m-d');
    if ($hoje > $data_expiracao) return false;
    $chave_secreta = 'maphezu_sistema';
    $hash_esperado = md5($data_expiracao . $chave_secreta);
    return ($hash === $hash_esperado);
  }
}

if (!verificarLicenca()) {
  header('Location: licenca_expirada.php');
  exit();
}

$login = trim($_POST['txt_email'] ?? '');
$entrar = $_POST['btn_login'] ?? null;
$senha = trim($_POST['txt_senha'] ?? ''); // PURA, SEM MD5

if (isset($entrar)) 
{
    $stmt = $mysqli->prepare("SELECT * FROM tbl_user WHERE BINARY useremail = ? AND BINARY password = ? LIMIT 1");
    $stmt->bind_param("ss", $login, $senha);
    $stmt->execute();
    $result = $stmt->get_result();

    if($result->num_rows > 0)
    {
        $user = $result->fetch_assoc();
        session_start();
        setcookie("txt_email", $login, time() + (86400 * 30), "/"); 
        $_SESSION['txt_email'] = $login; 
        $_SESSION['txt_senha'] = $senha;
        $_SESSION['role'] = $user['role'];

        if($user['role'] == 'Caixa'){
            header("Location:venda/mesa.php");
        } else {
            header("Location:gestor/darshboard.php");
        }
        exit();
    }
    else
    {
        echo "<script>alert('Nome de usuario e/ou senha incorretos');window.location.href='index.php';</script>";
        exit();
    }
}
?>