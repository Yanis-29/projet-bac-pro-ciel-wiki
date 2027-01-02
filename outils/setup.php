<?php
// À ouvrir une seule fois : enregistre le code propriétaire (haché) puis se verrouille.
// Les élèves n'ont pas de code : ils écrivent simplement leur nom en créant ou en modifiant un cours.
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('X-Frame-Options: DENY');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");

if (session_status() === PHP_SESSION_NONE) {
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ||
        (isset($_SERVER['HTTP_X_FORWARDED_PROTO']) && $_SERVER['HTTP_X_FORWARDED_PROTO'] === 'https');
    session_set_cookie_params([
        'httponly' => true,
        'secure' => $https,
        'samesite' => 'Strict'
    ]);
    session_start();
}
if (empty($_SESSION['setup_csrf'])) {
    $_SESSION['setup_csrf'] = bin2hex(random_bytes(32));
}

$f = __DIR__ . '/data/codes.php';
$msg = '';
if (file_exists($f)) { echo '<p>Le code propriétaire est déjà défini. Supprime setup.php du serveur.</p>'; exit; }
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $csrf = isset($_POST['csrf']) && is_string($_POST['csrf']) ? $_POST['csrf'] : '';
    if (!hash_equals($_SESSION['setup_csrf'], $csrf)) {
        http_response_code(403);
        $msg = 'Requête refusée. Recharge la page et réessaie.';
    }

    $a = isset($_POST['admin']) ? (string)$_POST['admin'] : '';
    $b = isset($_POST['confirme']) ? (string)$_POST['confirme'] : '';
    if ($msg !== '') {
        // Le jeton de session ne correspond pas : ne pas traiter le formulaire.
    } elseif (strlen($a) < 8 || strlen($a) > 72) {
        $msg = 'Le code doit faire entre 8 et 72 caractères.';
    } elseif ($a !== $b) {
        $msg = 'Les deux saisies ne sont pas identiques.';
    } elseif (!is_writable(__DIR__ . '/data')) {
        $msg = 'Dossier data/ non modifiable : vérifie que le compte PHP possède les droits d\'écriture.';
    } else {
        file_put_contents($f, "<?php exit; ?>\n" . json_encode(['admin' => password_hash($a, PASSWORD_DEFAULT)]), LOCK_EX);
        echo '<p>Code enregistré. Supprime setup.php du serveur, puis ouvre le site.</p>';
        exit;
    }
}
?>
<!DOCTYPE html>
<html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Définir le code propriétaire</title>
<body style="font:16px system-ui,sans-serif;max-width:420px;margin:48px auto;padding:0 16px">
<h1 style="font-size:24px">Définir le code propriétaire</h1>
<p>Ce code sert à administrer le wiki (supprimer, fermer pendant un contrôle, réglages). Les élèves n'en ont pas besoin.</p>
<?php if ($msg) echo '<p style="color:#b91c1c">' . htmlspecialchars($msg) . '</p>'; ?>
<form method="post">
<input type="hidden" name="csrf" value="<?php echo htmlspecialchars($_SESSION['setup_csrf'], ENT_QUOTES, 'UTF-8'); ?>">
<p><label>Code propriétaire (8 caractères minimum)<br><input name="admin" type="password" autocomplete="new-password" style="width:100%;padding:8px"></label></p>
<p><label>Même code, pour vérifier<br><input name="confirme" type="password" autocomplete="new-password" style="width:100%;padding:8px"></label></p>
<p><button style="padding:8px 16px">Enregistrer</button></p>
</form>
</html>
