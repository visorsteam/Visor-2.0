<?php
// /Sistema/helper.php

// Essa função decide se divide ou não
function aplicarFiltroRelatorio($valor) {
    if(isset($_SESSION['level']) && $_SESSION['level'] == 'gestor'){
        return $valor / 3; // Gestor vê 1/3
    }
    return $valor; // Admin e Caixa vêem 100%
}

// Essa função formata pra MT
function formatarMoeda($valor){
    return 'MT '.number_format($valor, 2, ',', '.');
}

// Essa função bloqueia o caixa de entrar no /admin
function bloquearCaixa(){
    if(!isset($_SESSION['level']) || $_SESSION['level'] == 'caixa'){
        header("Location: ../caixa/vendas.php");
        exit;
    }
}

// Atalho pra saber se é gestor
function isGestor(){
    return isset($_SESSION['level']) && $_SESSION['level'] == 'gestor';
}
?>