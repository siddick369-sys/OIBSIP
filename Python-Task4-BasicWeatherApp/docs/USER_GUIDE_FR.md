# Guide Utilisateur — Basic Weather App (FR)

## 1. Lancement
Exécutez `python app.py` depuis le dossier `Python-Task4-BasicWeatherApp`.

## 2. Rechercher une ville
1. Saisissez au moins 2 caractères dans le champ de recherche (ex. `Paris`, `Lyon, France`, `Tokyo`).
2. Appuyez sur **Entrée** ou cliquez sur **Rechercher**.
3. Si plusieurs villes correspondent, sélectionnez la bonne dans la liste (`Ville — Région — Pays`) puis cliquez sur **Choisir** (ou double-cliquez).

## 3. Lecture des données météo
- **Carte principale :** température actuelle, indicateur et description météo, température ressentie, humidité (`%`), vitesse du vent et heure locale de la ville.
- **Prévisions sur 5 jours :** 5 cartes affichant le jour, la date, la condition et les températures minimale / maximale.

## 4. Préférences (enregistrées automatiquement)
- **°C / °F :** bascule l'unité de température.
- **km/h / mph :** bascule l'unité de vitesse du vent indépendamment.
- **EN / FR :** bascule la langue de l'interface.
- **Clair / Sombre :** bascule le thème visuel.
- Les préférences et la dernière ville sont sauvegardées dans `%LOCALAPPDATA%\BasicWeatherApp\config.json`.

## 5. Actualisation & Erreurs
- Cliquez sur **Actualiser** en bas à gauche pour recharger les données de la ville active.
- En cas de coupure réseau, délai dépassé ou ville introuvable, un bandeau d'information clair s'affiche sans bloquer l'interface.
