/*
 * HABILITATION_PLUS — js/jeu.js — Version 1.2.0 — 3 décembre 2026
 * Historique : 1.2.0 sans session, renvoi vers la connexion puis retour direct à l'activité (liens et QR codes).
 *
 * Moteur unique des jeux (jeux/jeu.html) et des évaluations (evaluations/evaluation.html).
 * La page indique son mode avec <body data-type="JEU"> ou <body data-type="EVAL">.
 *
 *  JEU  : une question par écran, correction immédiate, 3 boucliers, XP, missions.
 *  EVAL : une question par écran, aucune correction avant la fin ; les bonnes
 *         réponses restent sur le serveur, qui corrige et renvoie le bilan.
 *
 * La note officielle est toujours calculée par le serveur.
 */
(function () {
  'use strict';
  var TYPE = document.body.getAttribute('data-type') === 'EVAL' ? 'EVAL' : 'JEU';
  var ID = new URLSearchParams(location.search).get('id') || '';
  var LETTRES = ['A', 'B', 'C', 'D', 'E', 'F'];
  var el = HP.el;
  var zone = document.getElementById('zone');
  var bulle = document.getElementById('bulle');

  var partie = null;   // données renvoyées par le serveur
  var etat = null;     // progression locale
  var verrou = false;

  function dire(texte) { bulle.textContent = texte; }

  /** Page de connexion qui ramène directement à cette activité après la connexion. */
  function lienConnexion() {
    var page = (TYPE === 'EVAL' ? 'evaluations/evaluation.html' : 'jeux/jeu.html') + '?id=' + encodeURIComponent(ID);
    return '../connexion.html?suite=' + encodeURIComponent(page);
  }

  /* ---------- Synthèse vocale et sons ---------- */

  function lire(texte) {
    if (!('speechSynthesis' in window)) { dire('Lecture vocale indisponible sur cet appareil.'); return; }
    speechSynthesis.cancel();
    var u = new SpeechSynthesisUtterance(texte);
    u.lang = 'fr-FR';
    u.rate = 0.95;
    speechSynthesis.speak(u);
  }

  var boutonSons = document.getElementById('sons');
  function majBoutonSons() { boutonSons.textContent = HPSons.actif() ? '🔊 Sons : oui' : '🔇 Sons : non'; }
  boutonSons.addEventListener('click', function () { HPSons.basculer(); majBoutonSons(); if (HPSons.actif()) HPSons.jouer(true); });
  majBoutonSons();

  document.getElementById('lire').addEventListener('click', function () {
    if (!etat || etat.index >= partie.questions.length) { lire(document.title); return; }
    var q = partie.questions[etat.index];
    lire(q.question + '. ' + q.options.map(function (o, i) { return 'Réponse ' + LETTRES[i] + ' : ' + o + '.'; }).join(' '));
  });

  /* ---------- Démarrage ---------- */

  function afficherErreur(e) {
    zone.replaceChildren();
    zone.append(el('h2', 'Activité indisponible'));
    var m = el('div', e.message, 'message erreur');
    zone.append(m);
    var actions = el('div', null, 'actions');
    var retour = el('a', e.code === 'SESSION' ? 'Me reconnecter' : 'Retour à mes activités', 'btn');
    retour.href = e.code === 'SESSION' ? lienConnexion() : '../connexion.html';
    actions.append(retour);
    if (e.code === 'RESEAU') actions.append(bouton('Réessayer', demarrer, true));
    zone.append(actions);
    dire(e.code === 'SESSION' ? 'Ta session a expiré : reconnecte-toi.' : 'Un problème est survenu.');
  }

  function bouton(texte, action, second) {
    var b = el('button', texte, 'btn' + (second ? ' second' : ''));
    b.type = 'button';
    b.addEventListener('click', action);
    return b;
  }

  async function demarrer() {
    var s = HP.session();
    if (!s) { location.href = lienConnexion(); return; }
    document.getElementById('qui').textContent = s.eleve.prenom + ' ' + s.eleve.nom + ' — ' + s.eleve.classe;
    zone.replaceChildren(el('p', 'Préparation de l\'activité…', 'doux'));
    try {
      partie = await HP.appel('demarrer', { jeton: s.jeton, type: TYPE, id: ID });
    } catch (e) {
      afficherErreur(e);
      return;
    }
    document.title = partie.titre + ' — HABILITATION_PLUS';
    etat = { index: 0, reponses: [], bonnes: 0, xp: 0, boucliers: 3, bouclierUtilise: false, envoye: false, resultat: null };
    accueil();
  }

  function accueil() {
    zone.replaceChildren();
    zone.append(el('div', TYPE === 'EVAL' ? 'Évaluation' : 'Jeu', 'mission'));
    zone.append(el('h1', partie.titre));
    var n = partie.questions.length;
    if (TYPE === 'JEU') {
      zone.append(el('p', n + ' défis répartis en ' + partie.missions.length + ' mission' + (partie.missions.length > 1 ? 's' : '') +
        '. Correction immédiate après chaque réponse. Tu disposes de 3 boucliers : chacun élimine une mauvaise réponse, sans pénalité.'));
      var ul = el('ol');
      partie.missions.forEach(function (m) { ul.append(el('li', m)); });
      zone.append(ul);
    } else {
      zone.append(el('p', n + ' questions. Aucune correction pendant l\'évaluation : tu découvriras ta note et la correction à la fin.'));
      zone.append(el('p', 'Choisis une réponse puis valide. Tu ne pourras pas revenir en arrière.', 'doux'));
    }
    var go = el('div', null, 'actions');
    go.append(bouton(TYPE === 'EVAL' ? 'Commencer l\'évaluation' : 'Commencer la mission 1', afficherQuestion));
    zone.append(go);
    dire(TYPE === 'EVAL' ? 'Prends ton temps et lis bien chaque question.' : 'Prêt ? Lis bien chaque question avant de répondre.');
  }

  /* ---------- Une question par écran ---------- */

  function afficherQuestion() {
    verrou = false;
    etat.bouclierUtilise = false;
    var total = partie.questions.length;
    var q = partie.questions[etat.index];
    var nbMissions = partie.missions.length;
    zone.replaceChildren();

    if (nbMissions > 1) zone.append(el('div', 'Mission ' + q.mission + ' / ' + nbMissions + ' — ' + partie.missions[q.mission - 1], 'mission'));
    zone.append(el('h2', (TYPE === 'EVAL' ? 'Question ' : 'Défi ') + (etat.index + 1) + ' / ' + total));

    var prog = el('div', null, 'progression');
    var jauge = el('div', null, 'jauge');
    var rempli = el('div');
    rempli.style.width = Math.round(etat.index / total * 100) + '%';
    jauge.append(rempli);
    jauge.setAttribute('role', 'progressbar');
    jauge.setAttribute('aria-valuenow', Math.round(etat.index / total * 100));
    prog.append(jauge);
    zone.append(prog);

    if (TYPE === 'JEU') {
      var stats = el('div', null, 'stats');
      stats.append(el('span', '⭐ ' + etat.xp + ' XP'));
      stats.append(el('span', '🛡️ ' + etat.boucliers + ' bouclier' + (etat.boucliers > 1 ? 's' : '')));
      stats.append(el('span', '✔ ' + etat.bonnes + ' bonne' + (etat.bonnes > 1 ? 's' : '') + ' réponse' + (etat.bonnes > 1 ? 's' : '')));
      zone.append(stats);
    }

    var titre = el('h3', q.question, 'question apparait');
    zone.append(titre);
    if (q.illustration) {
      var img = el('img', null, 'illustration-question');
      img.src = q.illustration;
      img.alt = 'Illustration : ' + q.question;
      img.addEventListener('error', function () { img.remove(); });
      zone.append(img);
    }

    var options = el('div', null, 'options');
    q.options.forEach(function (texte, i) {
      var b = el('button', null, 'option');
      b.type = 'button';
      b.append(el('span', LETTRES[i], 'lettre'), el('span', texte));
      b.addEventListener('click', function () { TYPE === 'JEU' ? repondreJeu(i, options) : choisirEval(i, options); });
      options.append(b);
    });
    zone.append(options);

    var actions = el('div', null, 'actions');
    if (TYPE === 'JEU') {
      var bouclier = bouton('🛡️ Utiliser un bouclier', function () { utiliserBouclier(options, bouclier); }, true);
      bouclier.id = 'bouclier';
      bouclier.disabled = etat.boucliers <= 0;
      actions.append(bouclier);
    } else {
      var valider = bouton('Valider ma réponse', function () { validerEval(options); });
      valider.id = 'valider';
      valider.disabled = true;
      actions.append(valider);
    }
    zone.append(actions);
    titre.setAttribute('tabindex', '-1');
    titre.focus({ preventScroll: true });
    dire(['Analyse la situation et choisis la meilleure réponse.', 'Observe bien avant de décider.', 'Tu peux le faire ! Lis chaque proposition.'][etat.index % 3]);
  }

  function utiliserBouclier(options, b) {
    if (verrou || etat.bouclierUtilise || etat.boucliers <= 0) return;
    var q = partie.questions[etat.index];
    var fausses = [];
    Array.prototype.forEach.call(options.children, function (o, i) { if (i !== q.correcte && !o.disabled) fausses.push(i); });
    if (fausses.length < 2) return;
    var choisie = fausses[Math.floor(Math.random() * fausses.length)];
    options.children[choisie].disabled = true;
    options.children[choisie].classList.add('eliminee');
    etat.boucliers--;
    etat.bouclierUtilise = true;
    b.disabled = true;
    zone.querySelector('.stats').children[1].textContent = '🛡️ ' + etat.boucliers + ' bouclier' + (etat.boucliers > 1 ? 's' : '');
    dire('Bouclier utilisé : une mauvaise réponse est éliminée.');
  }

  function repondreJeu(i, options) {
    if (verrou || options.children[i].disabled) return;
    verrou = true;
    var q = partie.questions[etat.index];
    var juste = i === q.correcte;
    etat.reponses.push(i);
    if (juste) { etat.bonnes++; etat.xp += 100; }
    Array.prototype.forEach.call(options.children, function (o, j) {
      o.disabled = true;
      if (j === q.correcte) o.classList.add('bonne');
      else if (j === i) o.classList.add('fausse');
    });
    var b = document.getElementById('bouclier');
    if (b) b.disabled = true;
    HPSons.jouer(juste);
    var retour = el('div', (juste ? '✅ Bonne réponse ! ' : '❌ Réponse incorrecte. ') + (q.explication || ''), 'retour apparait ' + (juste ? 'bonne' : 'fausse'));
    retour.setAttribute('role', 'status');
    zone.insertBefore(retour, options.nextSibling);
    var dernier = etat.index === partie.questions.length - 1;
    var finMission = !dernier && partie.questions[etat.index + 1].mission !== q.mission;
    var suivant = bouton(dernier ? 'Voir mon bilan' : finMission ? 'Mission suivante' : 'Défi suivant', function () {
      etat.index++;
      if (dernier) terminer();
      else if (finMission) transitionMission(q.mission);
      else afficherQuestion();
    });
    zone.querySelector('.actions').append(suivant);
    suivant.focus({ preventScroll: true });
    dire(juste ? 'Bravo ! ' + (q.explication || '') : 'Pas de panique ! ' + (q.explication || ''));
  }

  function choisirEval(i, options) {
    if (verrou) return;
    Array.prototype.forEach.call(options.children, function (o, j) { o.classList.toggle('choisie', j === i); });
    options.dataset.choix = i;
    document.getElementById('valider').disabled = false;
  }

  function validerEval(options) {
    if (verrou || options.dataset.choix === undefined) return;
    verrou = true;
    etat.reponses.push(parseInt(options.dataset.choix, 10));
    etat.index++;
    if (etat.index >= partie.questions.length) terminer();
    else afficherQuestion();
  }

  function transitionMission(numero) {
    var questions = partie.questions.filter(function (q) { return q.mission === numero; });
    var debut = partie.questions.indexOf(questions[0]);
    var bonnes = 0;
    questions.forEach(function (q, k) { if (etat.reponses[debut + k] === q.correcte) bonnes++; });
    zone.replaceChildren();
    zone.append(el('div', '🏆 Mission ' + numero + ' terminée', 'mission'));
    zone.append(el('h2', bonnes === questions.length ? 'Mission parfaite !' : bonnes >= questions.length / 2 ? 'Bravo, mission accomplie !' : 'Mission terminée, continue tes efforts !'));
    zone.append(el('p', bonnes + ' bonne' + (bonnes > 1 ? 's' : '') + ' réponse' + (bonnes > 1 ? 's' : '') + ' sur ' + questions.length + '.'));
    zone.append(el('div', 'Prochaine mission', 'mission'));
    zone.append(el('h3', partie.missions[numero]));
    var suite = el('div', null, 'actions');
    suite.append(bouton('🚀 Commencer la mission ' + (numero + 1), afficherQuestion));
    zone.append(suite);
    dire('Mission ' + numero + ' terminée : ' + bonnes + ' sur ' + questions.length + '. Prépare-toi pour la suite !');
  }

  /* ---------- Fin : envoi au serveur et bilan ---------- */

  async function terminer() {
    zone.replaceChildren();
    zone.append(el('h2', '🏁 Bilan'));
    var statut = el('div', 'Envoi de tes réponses au serveur…', 'message');
    statut.setAttribute('role', 'status');
    zone.append(statut);
    var s = HP.session();
    if (!s) { statut.className = 'message erreur'; statut.textContent = 'Session expirée : reconnecte-toi, puis recommence l\'activité.'; return; }
    try {
      var r = await HP.appel('terminer', { jeton: s.jeton, tentativeId: partie.tentativeId, reponses: etat.reponses });
      etat.envoye = true;
      etat.resultat = r;
      afficherBilan(r);
    } catch (e) {
      statut.className = 'message erreur';
      statut.textContent = 'Résultat non enregistré : ' + e.message;
      var actions = el('div', null, 'actions');
      if (e.code !== 'SESSION' && e.code !== 'TENTATIVE') actions.append(bouton('Réessayer l\'envoi', terminer));
      var retour = el('a', 'Retour à mes activités', 'btn second');
      retour.href = '../connexion.html';
      actions.append(retour);
      zone.append(actions);
      dire('L\'envoi a échoué. Réessaie dans un instant.');
    }
  }

  function afficherBilan(r) {
    zone.replaceChildren();
    zone.append(el('div', partie.titre, 'mission'));
    zone.append(el('h2', '🏁 ' + r.statut));
    var grille = el('div', null, 'bilan');
    var cases = [['Note / 20', HP.formaterNote(r.note)], ['Bonnes réponses', r.bonnes + ' / ' + r.total]];
    if (TYPE === 'JEU') {
      cases.push(['XP', r.xp], ['Badge', r.badge]);
      if (partie.missions.length > 1) {
        r.missions.forEach(function (m, i) { cases.push(['Mission ' + (i + 1), m.bonnes + ' / ' + m.total]); });
      }
    }
    cases.forEach(function (c) {
      var d = el('div');
      d.append(el('small', c[0]), el('strong', String(c[1])));
      grille.append(d);
    });
    zone.append(grille);
    if (r.avis) zone.append(el('div', r.avis, 'retour ' + (r.note >= partie.seuil ? 'bonne' : 'fausse')));
    zone.append(el('p', r.dejaEnregistre ? 'Résultat déjà enregistré.' : '✅ Résultat enregistré.', 'doux petit'));

    if (r.correction) {
      zone.append(el('h3', 'Correction'));
      var liste = el('ol', null, 'correction');
      r.correction.forEach(function (c, i) {
        var li = el('li', null, c.juste ? 'juste' : '');
        li.append(el('strong', (c.juste ? '✅ ' : '❌ ') + c.question));
        var q = partie.questions[i];
        var choix = etat.reponses[i];
        li.append(el('p', 'Ta réponse : ' + (choix >= 0 && q ? q.options[choix] : 'aucune'), 'petit'));
        if (!c.juste) li.append(el('p', 'Bonne réponse : ' + c.bonneReponse, 'petit'));
        if (c.explication) li.append(el('p', c.explication, 'doux petit'));
        liste.append(li);
      });
      zone.append(liste);
    }

    var actions = el('div', null, 'actions');
    var retour = el('a', 'Retour à mes activités', 'btn');
    retour.href = '../connexion.html';
    actions.append(retour);
    if (TYPE === 'JEU') actions.append(bouton('Rejouer', function () { demarrer(); }, true));
    actions.append(bouton('Imprimer le bilan', function () { window.print(); }, true));
    zone.append(actions);
    dire('Terminé ! Tu obtiens ' + HP.formaterNote(r.note) + ' sur 20. ' + (r.avis || ''));
  }

  /* ---------- Clavier : touches A à D ou 1 à 4 ---------- */

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.altKey || e.metaKey || !etat || etat.index >= (partie ? partie.questions.length : 0)) return;
    var k = e.key.toUpperCase();
    var i = LETTRES.indexOf(k);
    if (i < 0 && /^[1-6]$/.test(k)) i = parseInt(k, 10) - 1;
    var options = zone.querySelector('.options');
    if (i < 0 || !options || !options.children[i] || options.children[i].disabled) return;
    options.children[i].click();
  });

  window.addEventListener('beforeunload', function (e) {
    if (etat && etat.reponses.length && !etat.envoye) { e.preventDefault(); e.returnValue = ''; }
  });

  demarrer();
})();
