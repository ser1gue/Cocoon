'use strict';
// Les sons et la pastille rouge. Les sons sont fabriqués sur place : aucun fichier à télécharger.
let speaker = null;
function play(notes, volume, shape) {
  speaker ||= new AudioContext();
  speaker.resume();
  const start = speaker.currentTime + 0.02;
  for (const [frequency, at, length] of notes) {
    const osc = speaker.createOscillator(), gain = speaker.createGain();
    osc.type = shape;
    osc.frequency.value = frequency;
    gain.gain.setValueAtTime(0.001, start + at);
    gain.gain.exponentialRampToValueAtTime(volume, start + at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, start + at + length);
    osc.connect(gain).connect(speaker.destination);
    osc.start(start + at);
    osc.stop(start + at + length + 0.05);
  }
}
// Deux notes douces pour un message personnel ou une inscription à valider.
const soundMessage = () => play([[740, 0, 0.18], [988, 0.16, 0.35]], 0.22, 'sine');
// Quatre notes montantes, nettement plus fortes, pour un nouveau sondage.
const soundPoll = () => play([[523, 0, 0.2], [659, 0.18, 0.2], [784, 0.36, 0.2], [1047, 0.54, 0.6]], 0.55, 'triangle');

// Trois notes qui reviennent, pour une annonce de la famille.
const soundNotice = () => play([[880, 0, 0.18], [660, 0.2, 0.18], [880, 0.4, 0.55]], 0.45, 'triangle');

// La pastille posée sur l'icône de la barre des tâches de Windows.
function badgeImage(count) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#e5323b';
  ctx.beginPath(); ctx.arc(16, 16, 16, 0, 2 * Math.PI); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = `bold ${count > 9 ? 18 : 23}px "Segoe UI", sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(count > 9 ? '9+' : String(count), 16, 17);
  return canvas.toDataURL('image/png');
}
