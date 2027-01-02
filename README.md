# Wiki de cours d'informatique

Wiki collaboratif pour centraliser et partager des cours d'informatique entre élèves.

## Fonctionnalités

- Création, modification et organisation des cours et des leçons
- Recherche dans les contenus
- Questions et quiz
- Ajout d'images
- Historique des versions et restauration
- Espace d'administration protégé
- Personnalisation de l'affichage et mode sombre
- Sauvegarde et importation des cours

## Technologies

- PHP
- HTML et CSS
- JavaScript
- JSON pour le stockage des données

Le projet utilise des fichiers pour stocker les données et ne nécessite pas de base de données SQL.

## Installation

Le Wiki doit être installé sur un serveur compatible avec PHP (par exemple Apache).

1. Copier le dossier `wiki/` dans le répertoire web du serveur.
2. Donner au compte PHP les droits d'écriture sur `wiki/data/`, `wiki/data/historique/` et `wiki/uploads/`. Ne jamais utiliser `chmod 777`.
3. Copier `outils/setup.php` dans le dossier `wiki/` du serveur. Le script refuse de remplacer un code déjà créé.
4. Ouvrir `/wiki/setup.php` dans un navigateur et définir un code propriétaire personnel.
5. Supprimer immédiatement `setup.php` du serveur.
6. Ouvrir le Wiki à l'adresse `/wiki/`.

Le guide complet, avec les commandes pour Debian, Proxmox et Apache, se trouve dans [GUIDE-INSTALLATION.html](GUIDE-INSTALLATION.html).

## Aperçu

Le fichier [apercu.html](apercu.html) permet de tester une démonstration directement dans un navigateur, sans serveur PHP. Les données de cette démonstration restent dans le navigateur utilisé.

## Structure du dépôt

```text
.
├── wiki/                    # Application web
│   ├── api.php
│   ├── app.js
│   ├── index.html
│   ├── style.css
│   ├── data/                # Données créées à l'exécution
│   ├── fonts/
│   └── uploads/             # Images ajoutées au Wiki
├── outils/
│   └── setup.php            # Initialisation du code propriétaire
├── apercu.html              # Démonstration hors serveur
├── exemple-contenu.json     # Cours d'exemple
└── GUIDE-INSTALLATION.html  # Guide détaillé
```

## Sécurité

- Définir un code propriétaire personnel lors de l'installation.
- Ne jamais publier de mot de passe, de code propriétaire ou de données personnelles.
- Ne pas versionner les fichiers de données générés sur le serveur.
- Supprimer `setup.php` du serveur après avoir créé le code propriétaire.
- Supprimer également `test.php` après avoir terminé les vérifications d'installation.
- Les contributions sont mises en relecture par défaut sur une nouvelle installation ; le propriétaire peut modifier ce réglage.
- La restauration des versions précédentes est réservée au propriétaire.

## Statut

Projet scolaire réalisé dans le cadre du BAC PRO CIEL.
