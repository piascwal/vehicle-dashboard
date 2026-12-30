/* Toutes les répliques de la radio.
   [identifiant, ce qui s'affiche (deux ou trois mots), ce qui est dit]
   Chaque réplique a son enregistrement dans voix/<identifiant>.mp3.
   Après une modification : node outils/voix.mjs */
window.REPLIQUES = {
  parc: [
    ['parc-1', 'Prêt au départ', "Appareil prêt. Décollage quand vous voulez, pilote."],
    ['parc-2', 'Prêt au départ', "Les pleins sont faits. J'attends votre départ."],
    ['parc-3', 'Secteur calme', "Rien à signaler sur le secteur. La piste est à vous."],
  ],
  decollage: [
    ['decollage-1', 'Décollage', "Piste dégagée. Décollage autorisé."],
    ['decollage-2', 'Décollage', "Décollage autorisé. Bon vol, pilote."],
  ],
  moteur: [['moteur-1', 'Moteur en route', "Moteur en route."]],
  trainSorti: [['train-sorti', 'Train sorti', "Train sorti."]],
  trainRentre: [['train-rentre', 'Train rentré', "Train rentré."]],
  decrochage: [['decrochage-1', 'Décrochage', "Décrochage. Mettez les gaz."]],
  mission: [
    ['mission-1', 'Patrouille est', "Nouvelle mission. Patrouille sur le corridor est."],
    ['mission-2', 'Contacts au nord', "Nouvelle mission. Plusieurs contacts signalés au nord."],
    ['mission-3', 'Convoi au sud', "Nouvelle mission. Protégez le convoi au sud."],
    ['mission-4', 'Échos à l’ouest', "Le radar a perdu deux échos vers l'ouest. Allez voir."],
    ['mission-5', 'Vallée à surveiller', "Nouvelle mission. Reconnaissance au-dessus de la vallée."],
    ['mission-6', 'Escorte', "Nouvelle mission. Une escadrille amie rentre par le nord-est. Escortez-la."],
    ['mission-7', 'Secteur calme', "Rien sur les écrans. Restez attentif."],
  ],
  contact: [
    ['contact-1', 'Contact', "Contact radar."],
    ['contact-2', 'Contact', "Appareil en approche."],
  ],
  verrou: [['verrou-1', 'Cible verrouillée', "Cible verrouillée."]],
  abattu: [
    ['abattu-1', 'Cible détruite', "Cible détruite. Joli travail."],
    ['abattu-2', 'Cible détruite', "Touché. Continuez comme ça."],
    ['abattu-3', 'Cible détruite', "Excellent tir. La base confirme."],
  ],
  serie: [['serie-1', 'Belle série', "Cinq de plus. Vous faites honneur à l'escadrille."]],
  touche: [
    ['touche-1', 'Impact', "Vous êtes touché."],
    ['touche-2', 'Impact', "Impact confirmé. Dégagez de la zone."],
  ],
  critique: [['critique-1', 'Appareil critique', "Appareil sévèrement touché. Réparation immédiate."]],
  carburant: [['carburant-1', 'Carburant bas', "Carburant bas. Lancez le ravitaillement."]],
  panne: [['panne-1', 'Carburant critique', "Carburant critique. Ravitaillez maintenant."]],
  munitions: [['munitions-1', 'Munitions basses', "Munitions en baisse. Pensez au réarmement."]],
  vide: [['vide-1', 'Soutes vides', "Soutes vides. Réarmement immédiat."]],
  robot: [
    ['robot-carburant', 'Robot en route', "Robot de ravitaillement en route."],
    ['robot-etat', 'Robot en route', "Robot de réparation en route."],
    ['robot-munitions', 'Robot en route', "Robot de réarmement en route."],
  ],
  fini: [
    ['fini-carburant', 'Plein fait', "Le plein est fait."],
    ['fini-etat', 'Appareil réparé', "Appareil réparé."],
    ['fini-munitions', 'Soutes pleines', "Soutes pleines."],
  ],
  sol: [['sol-1', 'Remontez', "Trop bas. Remontez."]],
  retour: [['retour-1', 'Retour base', "Retour à la base. Je vous guide."]],
  pose: [['pose-1', 'Posé', "Appareil posé. Bon retour, pilote."]],
  route: [['route-1', 'Mode route', "Mode route. Je coupe le jeu. Bonne route."]],
  arret: [['arret-1', 'À l’arrêt', "Véhicule à l'arrêt."]],
  essai: [['essai-1', 'Essai radio', "Essai radio. Je vous reçois cinq sur cinq."]],
};
