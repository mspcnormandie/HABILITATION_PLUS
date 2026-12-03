/*
 * HABILITATION_PLUS — js/api.js — Version 1.0.0 — 3 décembre 2026
 *
 * Communication avec le serveur Apps Script et gestion de la session élève.
 * La session (jeton de 30 min) est gardée dans l'onglet du navigateur
 * (sessionStorage) : elle disparaît à la fermeture de l'onglet.
 */
(function () {
  'use strict';
  var CLE_SESSION = 'hp_session';

  function creerErreur(message, code) {
    var e = new Error(message);
    e.code = code || '';
    return e;
  }

  function lireStockage(nom) {
    try { return window.sessionStorage.getItem(nom); } catch (e) { return null; }
  }
  function ecrireStockage(nom, valeur) {
    try {
      if (valeur === null) window.sessionStorage.removeItem(nom);
      else window.sessionStorage.setItem(nom, valeur);
    } catch (e) { /* navigation privée stricte : la session reste en mémoire */ }
  }

  var sessionMemoire = null;

  function session() {
    var s = sessionMemoire;
    if (!s) {
      try { s = JSON.parse(lireStockage(CLE_SESSION) || 'null'); } catch (e) { s = null; }
    }
    if (!s || !s.jeton || !s.expire || s.expire < Date.now()) return null;
    return s;
  }

  function enregistrerSession(jeton, eleve, dureeSecondes) {
    sessionMemoire = { jeton: jeton, eleve: eleve, expire: Date.now() + (dureeSecondes - 30) * 1000 };
    ecrireStockage(CLE_SESSION, JSON.stringify(sessionMemoire));
  }

  function effacerSession() {
    sessionMemoire = null;
    ecrireStockage(CLE_SESSION, null);
  }

  /** Appelle une action du serveur. Renvoie la réponse, ou lève une erreur lisible. */
  async function appel(action, donnees) {
    var url = (window.HP_CONFIG || {}).API_URL;
    if (!url) throw creerErreur('Serveur non configuré : compléter API_URL dans js/config.js.', 'CONFIG');
    var corps = Object.assign({}, donnees || {}, { action: action });
    var controle = new AbortController();
    var minuteur = setTimeout(function () { controle.abort(); }, 30000);
    var reponse;
    try {
      reponse = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(corps),
        redirect: 'follow',
        credentials: 'omit',
        signal: controle.signal
      });
    } catch (e) {
      throw creerErreur(e.name === 'AbortError'
        ? 'Le serveur ne répond pas (délai dépassé). Réessaie.'
        : 'Connexion au serveur impossible. Vérifie le réseau.', 'RESEAU');
    } finally {
      clearTimeout(minuteur);
    }
    if (!reponse.ok) throw creerErreur('Serveur indisponible (erreur ' + reponse.status + ').', 'RESEAU');
    var d;
    try { d = await reponse.json(); } catch (e) { throw creerErreur('Réponse du serveur illisible.', 'RESEAU'); }
    if (!d || d.ok !== true) {
      var err = creerErreur((d && d.erreur) || 'Demande refusée.', d && d.code);
      if (err.code === 'SESSION') effacerSession();
      throw err;
    }
    return d;
  }

  /** Crée un élément HTML avec un texte (jamais de HTML injecté). */
  function el(balise, texte, classe) {
    var e = document.createElement(balise);
    if (texte !== undefined && texte !== null) e.textContent = texte;
    if (classe) e.className = classe;
    return e;
  }

  function formaterNote(n) {
    return (Math.round(n * 100) / 100).toLocaleString('fr-FR');
  }

  window.HP = {
    appel: appel,
    session: session,
    enregistrerSession: enregistrerSession,
    effacerSession: effacerSession,
    el: el,
    formaterNote: formaterNote
  };
})();
