<?php
// API du wiki : lecture et écriture libres (seul le nom de l'auteur est demandé) ;
// les actions d'administration sont protégées par le code propriétaire (haché dans data/codes.php).
date_default_timezone_set('Europe/Paris');
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function repondre($code, $obj) {
    http_response_code($code);
    echo json_encode($obj, JSON_UNESCAPED_UNICODE);
    exit;
}
function coupe($s, $n) { return function_exists('mb_substr') ? mb_substr($s, 0, $n) : substr($s, 0, $n); }
function chaine($b, $k) { return (isset($b[$k]) && is_string($b[$k])) ? $b[$k] : ''; }
function txt($b, $k, $n) { return trim(coupe(chaine($b, $k), $n)); }
function borne($v, $min, $max) { return max($min, min($max, (int)$v)); }
function slug($s) {
    $s = strtr($s, ['à'=>'a','â'=>'a','ä'=>'a','é'=>'e','è'=>'e','ê'=>'e','ë'=>'e','î'=>'i','ï'=>'i','ô'=>'o','ö'=>'o','ù'=>'u','û'=>'u','ü'=>'u','ç'=>'c','œ'=>'oe','À'=>'a','Â'=>'a','É'=>'e','È'=>'e','Ê'=>'e','Î'=>'i','Ô'=>'o','Ù'=>'u','Û'=>'u','Ç'=>'c']);
    $s = trim(preg_replace('/[^a-z0-9]+/', '-', strtolower($s)), '-');
    return $s === '' ? 'sans-titre' : $s;
}
function idok($s) { return (is_string($s) && preg_match('/^[a-z0-9][a-z0-9-]{0,99}$/', $s)) ? $s : ''; }
function hm($s) { return (is_string($s) && preg_match('/^([01]\d|2[0-3]):([0-5]\d)$/', $s, $m)) ? (int)$m[1] * 60 + (int)$m[2] : null; }
function couleur($s) { return (is_string($s) && preg_match('/^#[0-9a-fA-F]{6}$/', $s)) ? strtolower($s) : ''; }
const POLICES = ['sans', 'serif', 'arrondie', 'manuscrit', 'mono'];
const TAILLES = ['petit', 'grand', 'tres-grand'];
function choix($v, $liste) { return in_array($v, $liste, true) ? $v : ''; }
function niveau($s) { return in_array($s, ['debutant', 'intermediaire', 'avance'], true) ? $s : ''; }
function trouve($liste, $id, $cle = 'id') {
    foreach ($liste as $i => $x) { if (isset($x[$cle]) && $x[$cle] === $id) return $i; }
    return null;
}
// Fichiers de données : leur première ligne arrête PHP, le navigateur ne peut donc pas les lire.
function lirej($f, $def) {
    if (!file_exists($f)) return $def;
    $h = fopen($f, 'r');
    flock($h, LOCK_SH);
    $t = stream_get_contents($h);
    flock($h, LOCK_UN);
    fclose($h);
    $d = json_decode(substr($t, strpos($t, "\n") + 1), true);
    return is_array($d) ? $d : $def;
}
function ecrirej($f, $v) {
    $j = json_encode($v, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    if ($j === false) repondre(400, ['erreur' => 'Texte invalide (encodage)']);
    file_put_contents($f, "<?php exit; ?>\n" . $j, LOCK_EX);
}
function lire($f) {
    $d = lirej($f, null);
    if ($d === null) {
        // Un fichier présent mais illisible n'est jamais remplacé par un wiki vide
        if (file_exists($f)) repondre(500, ['erreur' => 'Fichier de données illisible : restaure une version du dossier data/historique/.']);
        $d = [];
    }
    foreach (['cours', 'attente', 'versions', 'questions'] as $k) { if (!isset($d[$k]) || !is_array($d[$k])) $d[$k] = []; }
    return $d;
}
function ecrire($f, $d, $hist, $max) {
    // Chaque enregistrement conserve la version précédente du fichier dans data/historique/
    if (file_exists($f)) copy($f, $hist . '/' . date('Ymd-His') . '-' . bin2hex(random_bytes(2)) . '.php');
    ecrirej($f, $d);
    $liste = glob($hist . '/*.php');
    if ($liste && count($liste) > $max) { sort($liste); foreach (array_slice($liste, 0, count($liste) - $max) as $x) { @unlink($x); } }
}
// Une règle de fermeture programmée : jours (1 = lundi ... 7 = dimanche), heures de début et de fin le même jour, message.
function regle($x) {
    $j = [];
    foreach ((array)(isset($x['jours']) ? $x['jours'] : []) as $v) { $v = (int)$v; if ($v >= 1 && $v <= 7) $j[$v] = $v; }
    $a = hm(isset($x['debut']) ? $x['debut'] : null);
    $b = hm(isset($x['fin']) ? $x['fin'] : null);
    if (!$j || $a === null || $b === null || $a >= $b) return null;
    $msg = trim(coupe((string)(isset($x['message']) && is_string($x['message']) ? $x['message'] : ''), 200));
    ksort($j);
    return ['jours' => array_values($j), 'debut' => $x['debut'], 'fin' => $x['fin'], 'message' => $msg !== '' ? $msg : 'Le wiki est fermé pendant le contrôle.'];
}
function reglages($d) {
    $r = (isset($d['reglages']) && is_array($d['reglages'])) ? $d['reglages'] : [];
    $l = (isset($r['limites']) && is_array($r['limites'])) ? $r['limites'] : [];
    $prog = [];
    if (isset($r['programme']) && is_array($r['programme'])) { foreach ($r['programme'] as $x) { $g = is_array($x) ? regle($x) : null; if ($g) $prog[] = $g; } }
    return [
        'relecture' => isset($r['relecture']) ? !empty($r['relecture']) : true,
        'limites' => [
            'essais' => borne(isset($l['essais']) ? $l['essais'] : 5, 3, 20),
            'fenetre' => borne(isset($l['fenetre']) ? $l['fenetre'] : 10, 1, 120),
            'versions' => borne(isset($l['versions']) ? $l['versions'] : 10, 3, 30),
            'historique' => borne(isset($l['historique']) ? $l['historique'] : 60, 10, 300),
            'attente' => borne(isset($l['attente']) ? $l['attente'] : 200, 20, 1000),
            'rythme' => borne(isset($l['rythme']) ? $l['rythme'] : 60, 10, 300),
        ],
        'programme' => $prog,
    ];
}
// Fermeture manuelle (avec durée éventuelle) ou programmée : renvoie l'état courant
function fermeture($d) {
    $f = (isset($d['ferme']) && is_array($d['ferme'])) ? $d['ferme'] : [];
    $msg = (isset($f['message']) && $f['message'] !== '') ? $f['message'] : 'Le wiki est fermé.';
    if (!empty($f['actif']) && (empty($f['fin']) || time() < $f['fin'])) return ['actif' => true, 'message' => $msg, 'fin' => isset($f['fin']) ? $f['fin'] : null];
    $t = time(); $j = (int)date('N', $t); $m = (int)date('G', $t) * 60 + (int)date('i', $t);
    foreach (reglages($d)['programme'] as $r) {
        $a = hm($r['debut']); $b = hm($r['fin']);
        if (in_array($j, $r['jours'], true) && $m >= $a && $m < $b) return ['actif' => true, 'message' => $r['message'], 'fin' => mktime(intdiv($b, 60), $b % 60, 0)];
    }
    return ['actif' => false, 'message' => $msg, 'fin' => null];
}
function site_ok($s) {
    $w = (int)(isset($s['largeur']) ? $s['largeur'] : 272);
    return ['nom' => txt($s, 'nom', 40), 'titre' => txt($s, 'titre', 80), 'recherche' => txt($s, 'recherche', 80),
        'st' => couleur(isset($s['st']) ? $s['st'] : ''), 'amb' => couleur(isset($s['amb']) ? $s['amb'] : ''), 'sd' => couleur(isset($s['sd']) ? $s['sd'] : ''),
        'largeur' => in_array($w, [248, 272, 316], true) ? $w : 272];
}
function liste_images() {
    $r = [];
    $g = glob(__DIR__ . '/uploads/*');
    foreach ($g ? $g : [] as $f) {
        $n = basename($f);
        if (preg_match('/^[a-f0-9]{16}\.(png|jpg|gif|webp)$/', $n)) $r[] = ['nom' => $n, 'url' => 'uploads/' . $n, 'taille' => filesize($f), 'date' => filemtime($f)];
    }
    usort($r, function ($a, $b) { return $b['date'] - $a['date']; });
    return array_slice($r, 0, 100);
}
function lecon_existe($d, $lid) {
    foreach ($d['cours'] as $c) { if (trouve($c['lecons'], $lid) !== null) return true; }
    return false;
}
// Un wiki fermé ne renvoie aucun cours aux visiteurs ; le reste de l'administration est réservé au propriétaire.
function donnees($d, $role) {
    $fe = fermeture($d);
    $info = ['message' => $fe['message'], 'fin' => $fe['fin']];
    if ($fe['actif'] && $role !== 'admin') return ['cours' => [], 'ferme_actif' => true, 'ferme' => $info, 'site' => isset($d['site']) ? $d['site'] : (object)[], 'maintenant' => time()];
    $rg = reglages($d);
    // Chaque leçon indique combien de versions précédentes existent (le texte, lui, se demande à part)
    foreach ($d['cours'] as $i => $c) {
        if (!isset($c['lecons']) || !is_array($c['lecons'])) continue;
        foreach ($c['lecons'] as $j => $l) {
            $d['cours'][$i]['lecons'][$j]['nv'] = (isset($l['id'], $d['versions'][$l['id']]) && is_array($d['versions'][$l['id']])) ? count($d['versions'][$l['id']]) : 0;
        }
    }
    $d['maintenant'] = time();   // sert à afficher « il y a 5 min » même si l'horloge du poste est décalée
    $d['ferme_actif'] = $fe['actif'];
    $d['ferme'] = $info;
    if ($role === 'admin') {
        global $codes;
        $d['code_test'] = !empty($codes['test']);   // vrai tant que le code de test fourni avec le site n'a pas été changé
        $d['reglages'] = $rg;
        $d['images'] = liste_images();
        $v = lirej(__DIR__ . '/data/vues.php', ['n' => []]);
        $d['vues'] = isset($v['n']) ? $v['n'] : [];
    } else {
        unset($d['attente'], $d['versions']);
        $d['reglages'] = ['relecture' => $rg['relecture']];
    }
    return $d;
}
// Importe une sauvegarde : tout est revalidé champ par champ
function nettoyer($in) {
    $cours = []; $ids = []; $lids = [];
    $liste = (isset($in['cours']) && is_array($in['cours'])) ? array_slice($in['cours'], 0, 100) : [];
    foreach ($liste as $c) {
        if (!is_array($c)) continue;
        $id = idok(isset($c['id']) ? $c['id'] : '');
        $titre = txt($c, 'titre', 80);
        if ($id === '' || $titre === '' || isset($ids[$id])) continue;
        $ids[$id] = 1;
        $lecons = [];
        $ll = (isset($c['lecons']) && is_array($c['lecons'])) ? array_slice($c['lecons'], 0, 500) : [];
        foreach ($ll as $l) {
            if (!is_array($l)) continue;
            $lid = idok(isset($l['id']) ? $l['id'] : '');
            $lt = txt($l, 'titre', 120);
            if ($lid === '' || $lt === '' || isset($lids[$lid])) continue;
            $lids[$lid] = 1;
            $lecons[] = ['id' => $lid, 'titre' => $lt, 'texte' => coupe(chaine($l, 'texte'), 200000), 'par' => txt($l, 'par', 30), 'date' => max(0, (int)(isset($l['date']) ? $l['date'] : 0)), 'niveau' => niveau(isset($l['niveau']) ? $l['niveau'] : ''), 'police' => choix(isset($l['police']) ? $l['police'] : '', POLICES), 'taille' => choix(isset($l['taille']) ? $l['taille'] : '', TAILLES), 'cree' => max(0, (int)(isset($l['cree']) ? $l['cree'] : 0)), 'auteur' => txt($l, 'auteur', 30), 'rev' => max(0, (int)(isset($l['rev']) ? $l['rev'] : 0))];
        }
        $cours[] = ['id' => $id, 'titre' => $titre, 'couleur' => abs((int)(isset($c['couleur']) ? $c['couleur'] : 0)) % 7, 'lecons' => $lecons, 'par' => txt($c, 'par', 30), 'date' => max(0, (int)(isset($c['date']) ? $c['date'] : 0))];
    }
    $versions = [];
    if (isset($in['versions']) && is_array($in['versions'])) {
        foreach ($in['versions'] as $lid => $vs) {
            if (!isset($lids[$lid]) || !is_array($vs)) continue;
            foreach (array_slice(array_values($vs), -30) as $v) {
                if (is_array($v)) $versions[$lid][] = ['titre' => txt($v, 'titre', 120), 'texte' => coupe(chaine($v, 'texte'), 200000), 'par' => txt($v, 'par', 30), 'date' => max(0, (int)(isset($v['date']) ? $v['date'] : 0))];
            }
        }
    }
    $questions = [];
    if (isset($in['questions']) && is_array($in['questions'])) {
        foreach ($in['questions'] as $lid => $qs) {
            if (!isset($lids[$lid]) || !is_array($qs)) continue;
            foreach (array_slice(array_values($qs), 0, 30) as $q) {
                if (!is_array($q)) continue;
                $t = txt($q, 'texte', 500);
                $p = txt($q, 'par', 30);
                if ($t === '' || $p === '') continue;
                $questions[$lid][] = ['id' => bin2hex(random_bytes(4)), 'par' => $p, 'texte' => $t, 'date' => max(0, (int)(isset($q['date']) ? $q['date'] : 0)), 'rep' => txt($q, 'rep', 1000), 'repdate' => max(0, (int)(isset($q['repdate']) ? $q['repdate'] : 0))];
            }
        }
    }
    return ['cours' => $cours, 'versions' => $versions, 'questions' => $questions, 'site' => (isset($in['site']) && is_array($in['site'])) ? site_ok($in['site']) : null];
}
// Enregistre une leçon (nouvelle ou existante) en gardant l'ancienne version.
// « rev » compte les enregistrements : il sert à repérer deux personnes qui modifient la même leçon en même temps.
function appliquer(&$d, $ci, $lid, $titre, $texte, $par, $opts, $max) {
    $li = ($lid === null) ? null : trouve($d['cours'][$ci]['lecons'], $lid);
    $t = time();
    $nouv = ['titre' => $titre, 'texte' => $texte, 'par' => $par, 'date' => $t] + $opts;
    if ($li === null) {
        $lid = slug($titre) . '-' . bin2hex(random_bytes(2));
        $d['cours'][$ci]['lecons'][] = ['id' => $lid] + $nouv + ['cree' => $t, 'auteur' => $par, 'rev' => 1];
        return $lid;
    }
    $o = $d['cours'][$ci]['lecons'][$li];
    $d['versions'][$lid][] = ['titre' => $o['titre'], 'texte' => $o['texte'], 'par' => isset($o['par']) ? $o['par'] : '', 'date' => isset($o['date']) ? $o['date'] : 0];
    $d['versions'][$lid] = array_slice($d['versions'][$lid], -$max);
    $d['cours'][$ci]['lecons'][$li] = ['id' => $lid] + $nouv + [
        'cree' => !empty($o['cree']) ? (int)$o['cree'] : (isset($o['date']) ? (int)$o['date'] : $t),
        'auteur' => !empty($o['auteur']) ? $o['auteur'] : (isset($o['par']) && $o['par'] !== '' ? $o['par'] : $par),
        'rev' => (isset($o['rev']) ? (int)$o['rev'] : 0) + 1,
    ];
    return $lid;
}
// Sans code, seule cette limite freine un abus : nombre d'enregistrements par adresse sur 10 minutes.
function rythme($f, $ip, $max) {
    $now = time();
    $h = [];
    foreach (lirej($f, []) as $k => $ts) {
        if (!is_array($ts)) continue;
        $ts = array_values(array_filter($ts, function ($t) use ($now) { return $now - (int)$t < 600; }));
        if ($ts) $h[$k] = $ts;
    }
    $mine = isset($h[$ip]) ? $h[$ip] : [];
    if (count($mine) >= $max) repondre(429, ['erreur' => "Beaucoup d'enregistrements d'un coup depuis ce poste : patiente quelques minutes."]);
    $mine[] = $now;
    $h[$ip] = $mine;
    if (count($h) > 500) $h = array_slice($h, -500, null, true);
    ecrirej($f, $h);
}
// Actions ouvertes à tous : un nom suffit. Toutes les autres demandent le code propriétaire.
const PUBLIQUES = ['lecon', 'cours', 'question'];

$dir = __DIR__ . '/data';
$fichier = $dir . '/cours.php';
$action = isset($_GET['action']) ? $_GET['action'] : 'data';

if ($action === 'data') repondre(200, donnees(lire($fichier), null));
// Version précédente d'une leçon : lisible par tous (c'est la « deuxième version » gardée à chaque enregistrement)
if ($action === 'precedente') {
    $d = lire($fichier);
    $lid = isset($_GET['id']) && is_string($_GET['id']) ? $_GET['id'] : '';
    if (fermeture($d)['actif']) repondre(403, ['erreur' => 'Le wiki est fermé pour le moment.']);
    $vs = (isset($d['versions'][$lid]) && is_array($d['versions'][$lid])) ? array_values($d['versions'][$lid]) : [];
    if (!$vs || !lecon_existe($d, $lid)) repondre(404, ['erreur' => "Cette leçon n'a pas de version précédente."]);
    $i = count($vs) - 1;
    repondre(200, ['v' => $i, 'titre' => $vs[$i]['titre'], 'texte' => $vs[$i]['texte'], 'par' => isset($vs[$i]['par']) ? $vs[$i]['par'] : '', 'date' => isset($vs[$i]['date']) ? $vs[$i]['date'] : 0]);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') repondre(405, ['erreur' => 'Méthode non autorisée']);

// Les écritures JSON ne doivent pas être déclenchables par un formulaire HTML intersite.
$type = strtolower(trim(explode(';', isset($_SERVER['CONTENT_TYPE']) ? $_SERVER['CONTENT_TYPE'] : '')[0]));
if ($action === 'televerser') {
    if ($type !== 'multipart/form-data') repondre(415, ['erreur' => 'Type de contenu non autorisé']);
} elseif ($type !== 'application/json') {
    repondre(415, ['erreur' => 'Cette API attend du JSON.']);
}
if (isset($_SERVER['HTTP_SEC_FETCH_SITE']) && $_SERVER['HTTP_SEC_FETCH_SITE'] === 'cross-site') {
    repondre(403, ['erreur' => 'Origine de requête refusée.']);
}

$brut = file_get_contents('php://input');
if (strlen($brut) > 3000000) repondre(413, ['erreur' => 'Données trop volumineuses']);
$b = json_decode($brut, true);
if ($action === 'televerser' && !is_array($b) && !empty($_POST)) $b = $_POST;
if (!is_array($b)) repondre(400, ['erreur' => 'Requête invalide']);
$ip = isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '?';

// Compteur de lectures : public, une lecture par visiteur, leçon et heure
if ($action === 'vue') {
    $lid = chaine($b, 'id');
    if (lecon_existe(lire($fichier), $lid) && is_dir($dir) && is_writable($dir)) {
        $h = fopen($dir . '/.verrou', 'c');
        flock($h, LOCK_EX);
        $fv = $dir . '/vues.php';
        $v = lirej($fv, ['n' => [], 'ip' => []]);
        foreach (['n', 'ip'] as $k) { if (!isset($v[$k]) || !is_array($v[$k])) $v[$k] = []; }
        $cle = substr(md5($ip . $lid), 0, 12);
        $now = time();
        foreach ($v['ip'] as $k => $t) { if ($now - $t > 3600) unset($v['ip'][$k]); }
        if (!isset($v['ip'][$cle]) && count($v['ip']) < 5000) {
            $v['ip'][$cle] = $now;
            $v['n'][$lid] = (isset($v['n'][$lid]) ? $v['n'][$lid] : 0) + 1;
            ecrirej($fv, $v);
        }
    }
    repondre(200, ['ok' => true]);
}

$codes = lirej($dir . '/codes.php', null);
if (!isset($codes['admin'])) repondre(500, ['erreur' => 'Code propriétaire non défini : copie outils/setup.php dans le dossier du site, puis ouvre-le dans le navigateur.']);
if (!is_dir($dir . '/historique')) @mkdir($dir . '/historique', 0750, true);
if (!is_writable($dir) || !is_writable($dir . '/historique')) {
    repondre(500, ['erreur' => "Le dossier data/ ou historique/ n'est pas modifiable : vérifie que le compte PHP possède les droits d'écriture."]);
}
$verrou = fopen($dir . '/.verrou', 'c');
flock($verrou, LOCK_EX);

$d = lire($fichier);
$rg = reglages($d);
$lim = $rg['limites'];

// Sans code : lecteur qui écrit sous son nom. Avec code : propriétaire.
// Blocage après trop de codes erronés depuis la même adresse (réglable dans l'administration).
$code = chaine($b, 'code');
if ($code === '') {
    if (!in_array($action, PUBLIQUES, true)) repondre(403, ['erreur' => 'Code incorrect']);
    $role = 'edit';
} else {
    $es = lirej($dir . '/essais.php', []);
    $e = isset($es[$ip]) ? $es[$ip] : [0, time()];
    $fen = $lim['fenetre'] * 60;
    if (time() - $e[1] > $fen) $e = [0, time()];
    if ($e[0] >= $lim['essais']) repondre(429, ['erreur' => "Trop d'essais : réessaie dans " . ceil(($e[1] + $fen - time()) / 60) . ' minute(s).']);
    if (!password_verify($code, $codes['admin'])) {
        foreach ($es as $k => $v) { if (time() - $v[1] > $fen) unset($es[$k]); }
        $es[$ip] = [$e[0] + 1, $e[1]];
        ecrirej($dir . '/essais.php', $es);
        repondre(403, ['erreur' => 'Code incorrect']);
    }
    if (isset($es[$ip])) { unset($es[$ip]); ecrirej($dir . '/essais.php', $es); }
    $role = 'admin';
}

if ($action === 'moi') repondre(200, ['role' => $role]);
if ($action === 'lire') repondre(200, ['data' => donnees($d, $role), 'role' => $role]);
$admin_seul = ['suppr', 'fermer', 'valider', 'ordre', 'renommer', 'couleur', 'deplacer', 'parametres', 'codes', 'importer', 'televerser', 'supprimg', 'reponse', 'supprq', 'restaurer'];
if (in_array($action, $admin_seul, true) && $role !== 'admin') {
    repondre(403, ['erreur' => 'Réservé au propriétaire : clique « Espace propriétaire » et entre le code.']);
}
if (fermeture($d)['actif'] && $role !== 'admin') repondre(403, ['erreur' => 'Le wiki est fermé pour le moment.']);
if ($role !== 'admin') rythme($dir . '/rythme.php', $ip, $lim['rythme']);

$cid = chaine($b, 'cours');
$ci = trouve($d['cours'], $cid);
$ident = null;
$attente = false;

if ($action === 'cours') {
    $titre = txt($b, 'titre', 80);
    $par = txt($b, 'par', 30);
    if ($titre === '') repondre(400, ['erreur' => 'Titre vide']);
    if ($par === '') { if ($role === 'admin') $par = 'Propriétaire'; else repondre(400, ['erreur' => 'Indique ton nom pour créer un cours.']); }
    if (count($d['cours']) >= 100) repondre(400, ['erreur' => 'Trop de cours (100 maximum).']);
    $ident = slug($titre);
    if (trouve($d['cours'], $ident) !== null) $ident .= '-' . bin2hex(random_bytes(2));
    $d['cours'][] = ['id' => $ident, 'titre' => $titre, 'couleur' => count($d['cours']) % 7, 'lecons' => [], 'par' => $par, 'date' => time()];
} elseif ($action === 'lecon') {
    $titre = txt($b, 'titre', 120);
    $par = txt($b, 'par', 30);
    $texte = coupe(chaine($b, 'texte'), 200000);
    $opts = ['niveau' => niveau(chaine($b, 'niveau')), 'police' => choix(chaine($b, 'police'), POLICES), 'taille' => choix(chaine($b, 'taille'), TAILLES)];
    $lid = chaine($b, 'id') !== '' ? chaine($b, 'id') : null;
    if ($ci === null || $titre === '' || $par === '') repondre(400, ['erreur' => 'Cours, titre ou nom manquant']);
    $li = ($lid === null) ? null : trouve($d['cours'][$ci]['lecons'], $lid);
    if ($lid !== null && $li === null) repondre(404, ['erreur' => 'Leçon introuvable']);
    if ($lid === null && count($d['cours'][$ci]['lecons']) >= 500) repondre(400, ['erreur' => 'Trop de leçons dans ce cours (500 maximum).']);
    if ($role === 'admin' || !$rg['relecture']) {
        // Quelqu'un a enregistré cette leçon depuis l'ouverture de l'éditeur : on n'écrase rien sans le dire.
        // « base » est le numéro de révision que l'éditeur avait sous les yeux ; « force » confirme le remplacement.
        if ($lid !== null && isset($b['base']) && empty($b['force'])) {
            $cur = $d['cours'][$ci]['lecons'][$li];
            if ((int)$b['base'] !== (isset($cur['rev']) ? (int)$cur['rev'] : 0)) {
                repondre(409, ['erreur' => 'conflit', 'actuelle' => ['par' => isset($cur['par']) ? $cur['par'] : '', 'date' => isset($cur['date']) ? $cur['date'] : 0]]);
            }
        }
        $ident = appliquer($d, $ci, $lid, $titre, $texte, $par, $opts, $lim['versions']);
    } else {
        // Les contributeurs proposent : le propriétaire valide avant publication
        if (count($d['attente']) >= $lim['attente']) repondre(429, ['erreur' => 'Trop de propositions en attente.']);
        $d['attente'][] = ['pid' => bin2hex(random_bytes(4)), 'cours' => $cid, 'lecon' => $lid, 'titre' => $titre, 'texte' => $texte, 'par' => $par, 'niveau' => $opts['niveau'], 'police' => $opts['police'], 'taille' => $opts['taille'], 'date' => time()];
        $attente = true;
    }
} elseif ($action === 'valider') {
    $pi = trouve($d['attente'], chaine($b, 'pid'), 'pid');
    if ($pi === null) repondre(404, ['erreur' => 'Proposition introuvable']);
    $p = $d['attente'][$pi];
    if (!empty($b['accepter'])) {
        $pc = trouve($d['cours'], $p['cours']);
        if ($pc === null) repondre(404, ['erreur' => 'Cours introuvable']);
        $pl = ($p['lecon'] !== null && trouve($d['cours'][$pc]['lecons'], $p['lecon']) !== null) ? $p['lecon'] : null;
        $ident = appliquer($d, $pc, $pl, $p['titre'], $p['texte'], $p['par'], ['niveau' => isset($p['niveau']) ? $p['niveau'] : '', 'police' => isset($p['police']) ? $p['police'] : '', 'taille' => isset($p['taille']) ? $p['taille'] : ''], $lim['versions']);
    }
    array_splice($d['attente'], $pi, 1);
} elseif ($action === 'suppr') {
    if ($ci === null) repondre(404, ['erreur' => 'Cours introuvable']);
    $sup = chaine($b, 'id');
    if ($sup !== '') {
        $d['cours'][$ci]['lecons'] = array_values(array_filter($d['cours'][$ci]['lecons'], function ($x) use ($sup) { return $x['id'] !== $sup; }));
        unset($d['versions'][$sup], $d['questions'][$sup]);
    } else {
        foreach ($d['cours'][$ci]['lecons'] as $x) { unset($d['versions'][$x['id']], $d['questions'][$x['id']]); }
        array_splice($d['cours'], $ci, 1);
        $d['attente'] = array_values(array_filter($d['attente'], function ($p) use ($cid) { return $p['cours'] !== $cid; }));
    }
} elseif ($action === 'ordre') {
    if ($ci === null) repondre(404, ['erreur' => 'Cours introuvable']);
    $sens = (isset($b['dir']) && (int)$b['dir'] < 0) ? -1 : 1;
    if (chaine($b, 'id') !== '') { $L = &$d['cours'][$ci]['lecons']; $i = trouve($L, chaine($b, 'id')); }
    else { $L = &$d['cours']; $i = $ci; }
    $j = ($i === null) ? -1 : $i + $sens;
    if ($j < 0 || $j >= count($L)) repondre(400, ['erreur' => 'Déplacement impossible']);
    $t = $L[$i]; $L[$i] = $L[$j]; $L[$j] = $t;
    unset($L);
} elseif ($action === 'restaurer') {
    if ($ci === null) repondre(404, ['erreur' => 'Cours introuvable']);
    $lid = chaine($b, 'id');
    $v = isset($b['v']) ? (int)$b['v'] : -1;
    $li = trouve($d['cours'][$ci]['lecons'], $lid);
    if ($li === null || !isset($d['versions'][$lid][$v])) repondre(404, ['erreur' => 'Version introuvable']);
    $o = $d['versions'][$lid][$v];
    $cur = $d['cours'][$ci]['lecons'][$li];
    $opts = ['niveau' => isset($cur['niveau']) ? $cur['niveau'] : '', 'police' => isset($cur['police']) ? $cur['police'] : '', 'taille' => isset($cur['taille']) ? $cur['taille'] : ''];
    $par = txt($b, 'par', 30);
    if ($par === '') { if ($role === 'admin') $par = 'Propriétaire'; else repondre(400, ['erreur' => 'Indique ton nom pour restaurer cette version.']); }
    $ident = appliquer($d, $ci, $lid, $o['titre'], $o['texte'], $par, $opts, $lim['versions']);
} elseif ($action === 'renommer') {
    if ($ci === null) repondre(404, ['erreur' => 'Cours introuvable']);
    $lid = chaine($b, 'id');
    $titre = txt($b, 'titre', $lid !== '' ? 120 : 80);
    if ($titre === '') repondre(400, ['erreur' => 'Titre vide']);
    if ($lid !== '') {
        $li = trouve($d['cours'][$ci]['lecons'], $lid);
        if ($li === null) repondre(404, ['erreur' => 'Leçon introuvable']);
        $d['cours'][$ci]['lecons'][$li]['titre'] = $titre;
    } else {
        $d['cours'][$ci]['titre'] = $titre;
    }
} elseif ($action === 'couleur') {
    if ($ci === null) repondre(404, ['erreur' => 'Cours introuvable']);
    $d['cours'][$ci]['couleur'] = abs((int)(isset($b['couleur']) ? $b['couleur'] : 0)) % 7;
} elseif ($action === 'deplacer') {
    $vers = trouve($d['cours'], chaine($b, 'vers'));
    $li = ($ci === null) ? null : trouve($d['cours'][$ci]['lecons'], chaine($b, 'id'));
    if ($ci === null || $vers === null || $li === null) repondre(404, ['erreur' => 'Cours ou leçon introuvable']);
    if ($vers !== $ci) {
        $l = $d['cours'][$ci]['lecons'][$li];
        array_splice($d['cours'][$ci]['lecons'], $li, 1);
        $d['cours'][$vers]['lecons'][] = $l;
    }
} elseif ($action === 'fermer') {
    $actif = !empty($b['actif']);
    $min = isset($b['minutes']) ? (int)$b['minutes'] : 0;
    $msg = txt($b, 'message', 200);
    $d['ferme'] = ['actif' => $actif, 'message' => $msg !== '' ? $msg : 'Le wiki est fermé.', 'fin' => ($actif && $min > 0) ? time() + $min * 60 : null];
} elseif ($action === 'parametres') {
    $r = $rg;
    if (isset($b['relecture'])) $r['relecture'] = !empty($b['relecture']);
    if (isset($b['limites']) && is_array($b['limites'])) {
        $l = $b['limites'];
        $r['limites'] = [
            'essais' => borne(isset($l['essais']) ? $l['essais'] : 5, 3, 20), 'fenetre' => borne(isset($l['fenetre']) ? $l['fenetre'] : 10, 1, 120),
            'versions' => borne(isset($l['versions']) ? $l['versions'] : 10, 3, 30), 'historique' => borne(isset($l['historique']) ? $l['historique'] : 60, 10, 300),
            'attente' => borne(isset($l['attente']) ? $l['attente'] : 200, 20, 1000), 'rythme' => borne(isset($l['rythme']) ? $l['rythme'] : 60, 10, 300),
        ];
    }
    if (isset($b['programme']) && is_array($b['programme'])) {
        $p = [];
        foreach (array_slice($b['programme'], 0, 10) as $x) {
            $g = is_array($x) ? regle($x) : null;
            if ($g === null) repondre(400, ['erreur' => 'Règle de fermeture invalide : choisis au moins un jour et une heure de fin après l\'heure de début.']);
            $p[] = $g;
        }
        $r['programme'] = $p;
    }
    $d['reglages'] = $r;
    if (isset($b['site']) && is_array($b['site'])) $d['site'] = site_ok($b['site']);
} elseif ($action === 'codes') {
    $na = chaine($b, 'nouveau_admin');
    if ($na === '') repondre(400, ['erreur' => 'Aucun nouveau code saisi']);
    if (strlen($na) < 8 || strlen($na) > 72) repondre(400, ['erreur' => 'Le code doit faire entre 8 et 72 caractères']);
    $codes = ['admin' => password_hash($na, PASSWORD_DEFAULT)];
    ecrirej($dir . '/codes.php', $codes);
    repondre(200, ['data' => donnees($d, $role), 'role' => 'admin']);
} elseif ($action === 'importer') {
    $n = nettoyer((isset($b['donnees']) && is_array($b['donnees'])) ? $b['donnees'] : []);
    if (!$n['cours']) repondre(400, ['erreur' => 'Sauvegarde vide ou invalide']);
    $d['cours'] = $n['cours'];
    $d['versions'] = $n['versions'];
    $d['questions'] = $n['questions'];
    $d['attente'] = [];
    if ($n['site'] !== null) $d['site'] = $n['site'];
} elseif ($action === 'televerser') {
    $f = isset($_FILES['fichier']) ? $_FILES['fichier'] : null;
    if (!$f || $f['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) repondre(400, ['erreur' => 'Aucun fichier reçu (2 Mo maximum)']);
    if ($f['size'] > 2 * 1024 * 1024) repondre(413, ['erreur' => 'Image trop lourde (2 Mo maximum)']);
    $inf = @getimagesize($f['tmp_name']);
    $types = [IMAGETYPE_PNG => 'png', IMAGETYPE_JPEG => 'jpg', IMAGETYPE_GIF => 'gif'];
    if (defined('IMAGETYPE_WEBP')) $types[IMAGETYPE_WEBP] = 'webp';
    if (!$inf || !isset($types[$inf[2]])) repondre(400, ['erreur' => 'Format non pris en charge (PNG, JPEG, GIF ou WebP)']);
    $rep = __DIR__ . '/uploads';
    if (!is_dir($rep)) @mkdir($rep, 0750, true);
    if (!is_writable($rep)) repondre(500, ['erreur' => "Le dossier uploads/ n'est pas modifiable : vérifie que le compte PHP possède les droits d'écriture."]);
    $nom = bin2hex(random_bytes(8)) . '.' . $types[$inf[2]];
    if (!move_uploaded_file($f['tmp_name'], $rep . '/' . $nom)) repondre(500, ['erreur' => "Échec de l'enregistrement de l'image"]);
    repondre(200, ['data' => donnees($d, $role), 'fichier' => 'uploads/' . $nom, 'role' => $role]);
} elseif ($action === 'supprimg') {
    $nom = chaine($b, 'nom');
    if (!preg_match('/^[a-f0-9]{16}\.(png|jpg|gif|webp)$/', $nom)) repondre(400, ['erreur' => 'Nom de fichier invalide']);
    @unlink(__DIR__ . '/uploads/' . $nom);
    repondre(200, ['data' => donnees($d, $role), 'role' => $role]);
} elseif ($action === 'question') {
    $lid = chaine($b, 'id');
    $texte = txt($b, 'texte', 500);
    $par = txt($b, 'par', 30);
    if ($texte === '' || $par === '' || !lecon_existe($d, $lid)) repondre(400, ['erreur' => 'Question, pseudo ou leçon manquant']);
    if (isset($d['questions'][$lid]) && count($d['questions'][$lid]) >= 30) repondre(429, ['erreur' => 'Trop de questions sur cette leçon.']);
    $d['questions'][$lid][] = ['id' => bin2hex(random_bytes(4)), 'par' => $par, 'texte' => $texte, 'date' => time(), 'rep' => '', 'repdate' => 0];
} elseif ($action === 'reponse' || $action === 'supprq') {
    $lid = chaine($b, 'id');
    $qi = (isset($d['questions'][$lid]) && is_array($d['questions'][$lid])) ? trouve($d['questions'][$lid], chaine($b, 'qid')) : null;
    if ($qi === null) repondre(404, ['erreur' => 'Question introuvable']);
    if ($action === 'supprq') {
        array_splice($d['questions'][$lid], $qi, 1);
        if (!$d['questions'][$lid]) unset($d['questions'][$lid]);
    } else {
        $rep = txt($b, 'texte', 1000);
        $d['questions'][$lid][$qi]['rep'] = $rep;
        $d['questions'][$lid][$qi]['repdate'] = $rep !== '' ? time() : 0;
    }
} else {
    repondre(404, ['erreur' => 'Action inconnue']);
}
ecrire($fichier, $d, $dir . '/historique', $lim['historique']);
repondre(200, ['data' => donnees($d, $role), 'id' => $ident, 'role' => $role, 'attente' => $attente]);
