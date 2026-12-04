import { createGameAudio } from './audio.js';

(() => {
  const board = document.querySelector('#memory-board');
  const restart = document.querySelector('#memory-restart');
  const status = document.querySelector('#memory-status');
  const difficulty = document.querySelector('#memory-difficulty');
  const symbols = ['🐱', '🦉', '🦊', '🐸', '🐼', '🐙', '🐝', '🦋', '🐢', '🐬', '🐧', '🐘'];
  const playSound = createGameAudio();
  let first;
  let flipBack;
  let moves;
  let pairs;
  let target;

  function updateStatus() {
    const result = pairs === target ? 'All pairs found! ' : '';
    status.textContent = `${result}Moves: ${moves} · Pairs: ${pairs}/${target}`;
  }

  function showCard(card, state, revealed = false) {
    card.button.setAttribute('aria-label', `Card ${card.number}: ${state}`);
    card.button.setAttribute('aria-disabled', String(revealed));
  }

  function markMatched(card) {
    showCard(card, `${card.symbol}, matched`, true);
    card.button.classList.add('is-matched');
    card.button.tabIndex = -1;
  }

  function flip(card) {
    if (flipBack || card.button.getAttribute('aria-disabled') === 'true') return;
    showCard(card, card.symbol, true);
    if (!first) {
      playSound('flip');
      first = card;
      return;
    }

    const previous = first;
    first = null;
    moves++;
    if (previous.symbol === card.symbol) {
      playSound('match');
      pairs++;
      markMatched(previous);
      markMatched(card);
      if (board.contains(document.activeElement)) {
        const buttons = [...board.children];
        const next = [...buttons.slice(card.number), ...buttons]
          .find(button => button.getAttribute('aria-disabled') === 'false');
        (next || restart).focus();
      }
    } else {
      playSound('mismatch');
      previous.button.classList.add('is-mismatch');
      card.button.classList.add('is-mismatch');
      flipBack = setTimeout(() => {
        previous.button.classList.remove('is-mismatch');
        card.button.classList.remove('is-mismatch');
        showCard(previous, 'face down');
        showCard(card, 'face down');
        flipBack = null;
      }, 800);
    }
    updateStatus();
  }

  function start() {
    clearTimeout(flipBack);
    first = flipBack = null;
    moves = pairs = 0;
    const level = difficulty.querySelector('input:checked').value;
    target = Number(level);
    board.dataset.difficulty = level;
    const faces = symbols.slice(0, target);
    const deck = [...faces, ...faces];
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }

    board.replaceChildren(...deck.map((symbol, index) => {
      const button = document.createElement('button');
      const card = { button, symbol, number: index + 1 };
      const back = document.createElement('span');
      const face = document.createElement('span');
      back.className = 'memory-back';
      face.className = 'memory-face';
      back.setAttribute('aria-hidden', 'true');
      face.setAttribute('aria-hidden', 'true');
      back.textContent = '✦';
      face.textContent = symbol;
      button.append(back, face);
      button.type = 'button';
      showCard(card, 'face down');
      button.addEventListener('click', () => flip(card));
      return button;
    }));
    updateStatus();
  }

  restart.addEventListener('click', start);
  difficulty.addEventListener('change', start);
  start();
})();
