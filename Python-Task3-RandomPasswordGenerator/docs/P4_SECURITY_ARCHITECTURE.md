# P4 Security Architecture — Password Generator 2.0

**Projet :** `Python-Task3-RandomPasswordGenerator`  
**Version de format :** `1` (`scrypt-hkdf-sha256-aes256gcm`)

---

## 1. Hiérarchie des clés (Architecture DEK / KEK)

1. **DEK (Data Encryption Key)** : clé aléatoire de 32 octets générée via `secrets.token_bytes(32)` lors de l'initialisation.
2. **Dérivation maître (`hashlib.scrypt`)** :
   - Sel aléatoire de 32 octets (`secrets.token_bytes(32)`).
   - Paramètres par défaut versionnés : `n = 32768 (2^15)`, `r = 8`, `p = 1`, `dklen = 32`.
   - Validation stricte : `n` puissance de 2 dans `[2^14, 2^20]`, `r` dans `[1, 32]`, `p` dans `[1, 16]`, mémoire maximale `128 MiB`.
3. **Séparation des clés (`HKDF-SHA256`)** :
   - **Clé d'authentification** (`32` octets) : dérivée avec `info = b"oibsip-pwgen-v1-auth"`.
   - **KEK (Key Encryption Key)** (`32` octets) : dérivée avec `info = b"oibsip-pwgen-v1-kek"`.
4. **Protection de la DEK** :
   - Chiffrement **AES-256-GCM** de la DEK par la KEK avec un nonce aléatoire de 12 octets (`secrets.token_bytes(12)`) et `associated_data = b"oibsip-pwgen-dek-v1"`.
   - Seuls le vérificateur d'authentification (`auth_verifier`) et la DEK chiffrée (`wrapped_dek_ciphertext` + `wrapped_dek_nonce`) sont stockés dans `auth_config.json`.

---

## 2. Rotation du mot de passe maître

1. Vérification de l'ancien mot de passe et déchiffrement de la DEK existante.
2. Génération d'un nouveau sel (32 octets) et dérivation d'un nouveau couple `(new_auth_key, new_kek)`.
3. Re-chiffrement de la **même DEK** avec `new_kek` (nouveau nonce 12 octets), suivi d'une vérification en mémoire avant écriture.
4. Écriture atomique (`os.replace`) de `auth_config.json` puis relecture/vérification ; restauration atomique de l'ancienne configuration en cas d'échec.
5. **Conséquence en cas d'oubli :** aucun mécanisme de récupération ni porte dérobée n'existe ; l'oubli du mot de passe maître rend les données chiffrées définitivement inaccessibles.

---

## 3. Format de stockage chiffré (`encrypted_storage.py`)

Enveloppe JSON versionnée (`version: 1`, `algorithm: "AES-256-GCM"`), limitée à `1 MiB` :
- `version` (`1`), `algorithm` (`"AES-256-GCM"`), `kdf_params`, `salt` (16+ octets base64), `nonce` (12 octets base64), `ciphertext` (base64 incluant le tag GCM 16 octets).
- Données associées (AAD) : `b"v1:AES-256-GCM" + salt`.

---

## 4. Emplacement des données & compatibilité PyInstaller

Toutes les données utilisateur sont stockées sous `%LOCALAPPDATA%\PasswordGenerator\` (jamais dans le code source ni dans `_MEIPASS`) :
- `security/auth_config.json` — Configuration d'authentification versionnée.
- `preferences.json` — Préférences non sensibles (`auto_lock_minutes`).
- `vault/` — Répertoire dédié aux conteneurs chiffrés.

---

## 5. Gestion de session, verrouillage & presse-papiers

- La DEK déverrouillée est conservée en mémoire dans un `bytearray` (`SessionManager`), mis à zéro au verrouillage (meilleur effort en Python, sans garantie physique de zéroïsation de toute copie en RAM).
- Verrouillage manuel (`Verrouiller l'application`) et automatique via `after()` sur inactivité clavier/souris (`1`, `5`, `10`, `15` min ou `Désactivé`).
- Effacement conditionnel du presse-papiers au verrouillage/fermeture **uniquement** si son contenu correspond encore au dernier mot de passe copié par l'application.
