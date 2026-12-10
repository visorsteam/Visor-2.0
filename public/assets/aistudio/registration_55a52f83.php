<?php 
 include_once '../dbconnect.php';
 include_once "../session.php";
 include_once '../conexao.php';  
 include_once 'header.php';
 error_reporting(1);
 $email_logado = isset($_SESSION['txt_email']) ? $_SESSION['txt_email'] : ''; 
 $is_master = ($email_logado == 'admin');
 $role_logado = '';
 $sql_role = $pdo->prepare("SELECT role FROM tbl_user WHERE useremail = :email");
 $sql_role->bindParam(':email', $email_logado);
 $sql_role->execute();
 if($row_role = $sql_role->fetch(PDO::FETCH_OBJ)){
    $role_logado = $row_role->role;
 }
 $is_admin = ($role_logado == 'admin');
 if (isset($_GET['id']) && !empty($_GET['id'])) {
    $id = intval($_GET['id']); 
    $delete = $pdo->prepare("DELETE FROM tbl_user WHERE userid = :id");
    $delete->bindParam(':id', $id, PDO::PARAM_INT);
    if ($delete->execute()) {
        echo '<script>jQuery(function(){ Swal.fire({position:"top-end",icon:"success",title:"Deletado com sucesso!",showConfirmButton:true,timer:3000}); });</script>';
    }
 } 
 if (isset($_POST['btn_reg'])) {
  $username = trim($_POST['txt_name']);
  $useremail = trim($_POST['txt_email']);
  $userpassword = trim($_POST['txt_senha']); // SENHA PURA
  $userrole = $_POST['selec_option'];
  if(($userrole == 'user' || $userrole == 'master') && !$is_master){
    echo '<script>jQuery(function(){ Swal.fire({position:"top-end",icon:"error",title:"Apenas Admin Master pode criar Gestor e Master!",showConfirmButton:true,timer:3000}); });</script>';
    $userrole = ''; 
  }
  if($userrole != ''){
    $select= $pdo->prepare("select useremail from tbl_user where useremail=:email");
    $select->bindParam(':email', $useremail);
    $select->execute();
    if($select->rowCount() > 0){
      echo '<script>jQuery(function(){ Swal.fire({position:"top-end",icon:"warning",title:"Já existe um usuario com esse email!",showConfirmButton:true,timer:3000}); });</script>';
    }else{
      $insert=$pdo->prepare("insert into tbl_user(username,useremail,password,role) values(:nome,:email,:senha,:role)");
      $insert->bindParam(':nome',$username);
      $insert->bindParam(':email',$useremail);
      $insert->bindParam(':senha',$userpassword);
      $insert->bindParam(':role',$userrole);
      if($insert->execute()) {
        echo '<script>jQuery(function(){ Swal.fire({position:"top-end",icon:"success",title:"Usuario registado com sucesso",showConfirmButton:true,timer:2000}); });</script>';
      }
    }
  }
 } 
 ?>
  <div class="content-wrapper">
    <section class="content-header"><h1>Cadastro de usúario</h1></section>
    <section class="content container-fluid">
      <div class="box box-info">
            <div class="box-header with-border"><h3 class="box-title">Formulario de Cadastro</h3></div>
            <form role="form" action="" method="post">
              <div class="box-body">
              <div class="col-md-4">
                <div class="form-group"><label>Nome</label><input type="text" class="form-control" name="txt_name" required autocomplete="off"></div>
                <div class="form-group"><label>Username</label><input type="text" class="form-control" name="txt_email" required autocomplete="off"></div>
                <div class="form-group"><label>Senha</label><input type="password" class="form-control" name="txt_senha" required autocomplete="off"></div>
                <div class="form-group">
                  <label>Nivel de Acesso</label>
                  <select class="form-control" name="selec_option" required="">
                    <option value="" disabled selected="">Seleciona o Nivel de Acesso</option>
                    <?php if($is_master): ?>
                      <option value="admin">Administrador</option>
                      <option value="Caixa">Caixa</option>  
                      <option value="user">Gestor</option> 
                      <option value="master">Admin Master</option>
                    <?php elseif($is_admin): ?>
                      <option value="admin">Administrador</option>
                      <option value="Caixa">Caixa</option>  
                    <?php endif; ?>
                  </select>
                </div>
                <button type="submit" class="btn btn-info" name="btn_reg">Registar</button>
              </div>
              <div class="col-md-8">
                <a href="../recibos/usuario.php" class="btn btn-info"><span class="glyphicon glyphicon-print"></span> Imprimir</a>
                <br><br>
                <table class="table table-striped" id="tabela_registation">
                  <thead><tr><th>#</th><th>Nome</th><th>Usuario</th><th>Senha</th><th>Nivel de Acesso</th><th>Delete</th></tr></thead>
                  <tbody>
                    <?php 
                    $select=$pdo->prepare("select * from tbl_user order by userid desc");
                    $select-> execute();
                    while ($row=$select->fetch(PDO::FETCH_OBJ)) {
                      $nivel = $row->role;
                      if($nivel == 'user') { $nivel = 'Gestor'; }
                      if($nivel == 'Caixa') { $nivel = 'Caixa'; }
                      if($nivel == 'admin') { $nivel = 'Administrador'; }
                      if($nivel == 'master') { $nivel = 'Admin Master'; }
                      $btn_delete = '';
                      if($is_master || ($is_admin && $row->role != 'user' && $row->role != 'master')){
                        $btn_delete = '<a href="registration.php?id='.$row->userid.'" class="btn btn-danger" onclick="return confirm(\'Tem certeza?\')"><span class="glyphicon glyphicon-trash"></span></a>';
                      }
                      // AQUI ESTÁ OCULTO COM ********
                      echo '<tr><td>'.$row->userid.'</td><td>'.$row->username.'</td><td>'.$row->useremail.'</td><td>********</td><td>'.$nivel.'</td><td>'.$btn_delete.'</td></tr>';
                    }
                     ?>
                  </tbody>
                </table>
              </div>
              </div>
            </form>
          </div>
    </section>
  </div>
  <script>$(document).ready(function(){$('#tabela_registation').DataTable();});</script>
  <?php include_once 'footer.php' ?>