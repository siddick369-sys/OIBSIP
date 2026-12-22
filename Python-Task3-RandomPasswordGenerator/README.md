# Random Password Generator — OIBSIP Python Task 3 (v2.0 — FR / EN)

> **FR :** Application de bureau Windows 11 bilingue (Français / Anglais) avec thèmes Clair / Sombre, authentification par mot de passe maître (`scrypt` + `HKDF-SHA256` + `AES-256-GCM`), verrouillage manuel/automatique et génération cryptographique (`secrets`).  
> **EN:** Bilingual Windows 11 desktop application (French / English) with Light / Dark themes, master password authentication (`scrypt` + `HKDF-SHA256` + `AES-256-GCM`), manual/auto-lock, and cryptographic generation (`secrets`).

## Langue, thème et préférences / Language, Theme & Preferences

- **Langue / Language :** Français (`fr`, défaut) et Anglais (`en`), modifiables dynamiquement depuis les écrans de configuration, déverrouillage et interface principale.
- **Thème / Theme :** Clair (`light`, défaut) et Sombre (`dark`), modifiables dynamiquement.
- **Emplacement des préférences / Preferences location :** `%LOCALAPPDATA%\PasswordGenerator\preferences.json` (`theme`, `language`, `auto_lock_minutes` — aucune donnée sensible).
- **Mot de passe maître / Master password :** minimum 12 caractères, obligatoire à l'ouverture, aucune récupération possible en cas d'oubli.

## 1. Présentation du projet

Application de bureau Windows 11 développée en Python 3.11 avec `Tkinter` et `cryptography` pour générer des mots de passe aléatoires de manière cryptographiquement sécurisée, évaluer leur robustesse théorique, protéger l'accès local par mot de passe maître (`scrypt` + `HKDF-SHA256` + `AES-256-GCM`) et gérer un historique temporaire en mémoire vive.

## 2. Fonctionnalités

- Génération de mots de passe aléatoires via `secrets` (`secrets.choice` et mélange Fisher-Yates via `secrets.randbelow`).
- Longueur configurable entre `4` et `128` caractères (défaut : `16`).
- Sélection des catégories : minuscules (`a–z`), majuscules (`A–Z`), chiffres (`0–9`), caractères spéciaux (`!@#$...`).
- Garantie d'au moins un caractère de chaque catégorie sélectionnée.
- Exclusion optionnelle des caractères visuellement ambigus (`0`, `O`, `1`, `l`, `I`, `|`, `` ` ``, `'`, `"`, `~`).
- Indicateur de robustesse fondé sur des critères documentés (`Faible`, `Moyen`, `Fort`, `Très fort`).
- Copie dans le presse-papiers système avec gestion des erreurs `TclError`.
- Historique temporaire en mémoire limité aux **5 derniers** mots de passe, masqué par défaut et effacé à la fermeture.

## 3. Prérequis

- **Python 3.11+** (testé avec `Python 3.11.8` et `Tkinter 8.6` sous Windows 11).
- Dépendance cryptographique : `cryptography==50.0.0` (déclarée dans `requirements.txt`).

## 4. Installation et lancement

Installer la dépendance si nécessaire puis lancer l'application depuis `Python-Task3-RandomPasswordGenerator` :

```powershell
pip install -r requirements.txt
python main.py
```

## 5. Structure du projet

```text
Python-Task3-RandomPasswordGenerator/
├── main.py                      # Point d'entrée de l'application Tkinter
├── requirements.txt             # Dépendance runtime (cryptography==50.0.0)
├── requirements-build.txt       # Dépendances de build PyInstaller
├── RandomPasswordGenerator.spec # Configuration PyInstaller
├── README.md                    # Documentation du projet
├── .gitignore                   # Exclusion des fichiers Python compilés/caches
├── screenshots/                 # Captures d'écran Windows 11
├── src/
│   └── password_generator/
│       ├── __init__.py          # Exports publics du noyau
│       ├── branding.py          # Identité visuelle & icônes
│       ├── config.py            # Constantes, jeux de caractères et PasswordOptions
│       ├── validator.py         # Validation stricte des paramètres et pools
│       ├── generator.py         # Génération sécurisée (secrets) et mélange Fisher-Yates
│       ├── strength.py          # Estimation documentée de la robustesse
│       ├── history.py           # Historique borné en mémoire (deque maxlen=5)
│       ├── themes.py            # Thèmes Clair / Sombre
│       ├── gui.py               # Interface graphique Tkinter
│       ├── i18n/                # Localisation FR / EN
│       └── security/            # Chiffrement local, dérivation de clé et verrouillage
└── tests/                       # 61 tests unitaires et de sécurité (unittest)
```

## 6. Utilisation de l'application

1. Choisir la longueur souhaitée (`4` à `128`).
2. Cocher les catégories de caractères à inclure (au moins une) et, si besoin, l'exclusion des caractères ambigus.
3. Cliquer sur **Generate Password**.
4. Utiliser **Show / Hide** pour afficher ou masquer le mot de passe, **Copy** pour le copier, ou **Clear** pour effacer l'affichage.
5. Consulter les 5 dernières générations dans **Temporary History** (masquées par défaut, révélables ou copiables individuellement, effaçables via **Clear History**).

## 7. Explication de la robustesse

L'indicateur s'appuie sur `evaluate_strength()` (`src/password_generator/strength.py`) :

- Calcule une estimation théorique en bits : $L \times \log_2(N)$ (où $L$ est la longueur et $N$ la taille du jeu de caractères actif).
- Classe le résultat en `Faible`, `Moyen`, `Fort` ou `Très fort`.
- Indique explicitement qu'il s'agit d'une **estimation mathématique approximative** et non d'une garantie de sécurité.

## 8. Précautions de sécurité

- **Ce logiciel n'est pas un gestionnaire de mots de passe** : les mots de passe générés ne sont ni stockés sur disque ni synchronisés dans le cloud (l'historique reste uniquement en mémoire vive).
- **Données locales de verrouillage** : seul l'état de sécurité lié au mot de passe maître local est chiffré localement (`scrypt` + `HKDF-SHA256` + `AES-256-GCM`) ; les préférences non sensibles (`theme`, `language`, `auto_lock_minutes`) sont enregistrées dans `%LOCALAPPDATA%\PasswordGenerator\preferences.json`.
- **Presse-papiers Windows** : la copie utilise le presse-papiers système. Sous Windows 11, l'historique du presse-papiers (`Win+V`), s'il est activé, peut conserver le mot de passe copié après la fermeture de l'application.

## 9. Exécution des tests

```powershell
python -m unittest discover -s tests -v
python -m compileall -q src tests main.py
```

## 10. Limites connues

- Les chaînes Python étant immuables en mémoire, l'effacement applicatif supprime les références mais ne garantit pas la zéroïsation physique immédiate de la RAM.
- La formule $L \times \log_2(N)$ est une borne théorique approximative lorsque la présence d'au moins un caractère par catégorie est imposée.
