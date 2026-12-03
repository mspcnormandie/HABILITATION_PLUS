/*
 * HABILITATION_PLUS — js/sons.js — Version 1.0.0 — 3 décembre 2026
 *
 * Sons de bonne et de mauvaise réponse, fabriqués par le navigateur
 * (aucun fichier audio à télécharger, fonctionne hors ligne).
 */
(function () {
  'use strict';

  function fabriquerWav(notes, duree) {
    var frequence = 22050;
    var n = Math.floor(frequence * duree);
    var tampon = new ArrayBuffer(44 + n * 2);
    var v = new DataView(tampon);
    function ecrire(pos, txt) { for (var i = 0; i < txt.length; i++) v.setUint8(pos + i, txt.charCodeAt(i)); }
    ecrire(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); ecrire(8, 'WAVE'); ecrire(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, frequence, true); v.setUint32(28, frequence * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); ecrire(36, 'data'); v.setUint32(40, n * 2, true);
    var parNote = n / notes.length;
    for (var i = 0; i < n; i++) {
      var note = notes[Math.min(notes.length - 1, Math.floor(i / parNote))];
      var t = i / frequence;
      var local = (i % parNote) / parNote;
      var enveloppe = Math.min(1, local * 20) * (1 - local) ;
      var echantillon = Math.sin(2 * Math.PI * note * t) * enveloppe * 0.35;
      v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, echantillon)) * 32767, true);
    }
    return URL.createObjectURL(new Blob([tampon], { type: 'audio/wav' }));
  }

  var actif = true;
  try { actif = window.localStorage.getItem('hp_sons') !== 'non'; } catch (e) { /* ignoré */ }
  var sons = null;

  function preparer() {
    if (sons) return sons;
    sons = { oui: new Audio(fabriquerWav([660, 880], 0.3)), non: new Audio(fabriquerWav([311, 220], 0.4)) };
    return sons;
  }

  window.HPSons = {
    jouer: function (bonne) {
      if (!actif) return;
      try {
        var a = preparer()[bonne ? 'oui' : 'non'];
        a.currentTime = 0;
        var p = a.play();
        if (p && p.catch) p.catch(function () { /* lecture bloquée par le navigateur */ });
      } catch (e) { /* ignoré */ }
    },
    actif: function () { return actif; },
    basculer: function () {
      actif = !actif;
      try { window.localStorage.setItem('hp_sons', actif ? 'oui' : 'non'); } catch (e) { /* ignoré */ }
      return actif;
    }
  };
})();
