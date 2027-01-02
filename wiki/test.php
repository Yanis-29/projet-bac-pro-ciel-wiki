<?php
// Vérifie que le serveur peut faire tourner le wiki. À supprimer ensuite.
header('Content-Type: text/plain; charset=utf-8');
header('Cache-Control: no-store');
echo 'PHP ' . PHP_VERSION . (version_compare(PHP_VERSION, '8.1', '>=') ? " : OK\n" : " : trop ancien (8.1 minimum)\n");
$d = __DIR__ . '/data';
echo 'Dossier data/ : ' . (is_writable($d) && is_writable($d . '/historique') ? 'modifiable : OK' : 'NON modifiable : vérifie les droits d\'écriture du compte PHP sur data/') . "\n";
echo 'Dossier uploads/ : ' . (is_writable(__DIR__ . '/uploads') ? 'modifiable : OK' : 'NON modifiable : vérifie les droits d\'écriture du compte PHP sur uploads/') . "\n";
echo 'Code propriétaire : ' . (file_exists($d . '/codes.php') ? 'défini : OK' : 'non défini : copie outils/setup.php dans le dossier du site, puis ouvre-le') . "\n";
echo 'mbstring : ' . (function_exists('mb_substr') ? 'OK' : 'absent (accents possiblement tronqués)') . "\n";
echo 'json : ' . (function_exists('json_encode') ? 'OK' : 'ABSENT : le wiki ne peut pas fonctionner') . "\n";
echo 'Téléversement d\'images : ' . (ini_get('file_uploads') ? 'OK (maximum ' . ini_get('upload_max_filesize') . ')' : 'désactivé dans php.ini') . "\n";
echo "Supprime test.php une fois la vérification terminée.\n";
