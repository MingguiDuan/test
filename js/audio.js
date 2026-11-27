export const audioPhrases = (text) => text.split(/ · |…/u).map(part => part.trim().normalize('NFC')).filter(Boolean);

export function audioItems({sounds, dialogues, words, reading}) {
  return [...new Set([
    ...sounds.alphabet.map(row => row[1]),
    ...sounds.tones.map(row => row[1]),
    ...sounds.topics.flatMap(topic => topic.examples.map(row => row[0])),
    ...dialogues.flatMap(unit => [...unit.rows.map(row => row[0]), unit.rows.map(row => row[0]).join(' ')]),
    ...reading.flatMap(unit => [...unit.rows.map(row => row[0]), unit.rows.map(row => row[0]).join(' ')]),
    ...words.flatMap(unit => unit.rows.map(row => row[0]))
  ].flatMap(audioPhrases))];
}

export function makePlayer(manifest, notice) {
  const engine = window.speechSynthesis;
  const player = new Audio();
  let generation = 0;
  let cancelPlayback;

  async function playSpeech(text, slow, ticket) {
    if (!engine || !window.SpeechSynthesisUtterance) return false;
    const voices = engine.getVoices();
    const vietnamese = voices.filter(voice => /^vi(?:[-_]|$)/i.test(voice.lang));
    const southern = vietnamese.find(voice => /south|saigon|sài gòn|hồ chí minh|x-south/i.test(voice.name + ' ' + voice.lang));
    const voice = southern || vietnamese[0];
    if (!voice || ticket !== generation) return false;
    if (!southern) notice('正在使用设备的越南语语音，口音可能与南部范例不同。');
    return new Promise(resolve => {
      const speech = new SpeechSynthesisUtterance(text);
      speech.voice = voice;
      speech.lang = voice.lang;
      speech.rate = slow ? 0.72 : 0.93;
      cancelPlayback = () => resolve(false);
      speech.onend = () => resolve(true);
      speech.onerror = () => resolve(false);
      engine.speak(speech);
    });
  }

  function playFile(file, slow) {
    return new Promise(resolve => {
      player.src = new URL('../audio/' + file, import.meta.url);
      player.playbackRate = slow ? 0.72 : 1;
      player.onended = () => resolve(true);
      player.onerror = () => resolve(false);
      cancelPlayback = () => resolve(false);
      player.play().catch(() => resolve(false));
    });
  }

  function stop() {
    generation++;
    cancelPlayback?.();
    cancelPlayback = undefined;
    player.pause();
    engine?.cancel();
  }

  async function play(text, slow = false, filesOnly = false) {
    stop();
    const ticket = generation;
    for (const phrase of audioPhrases(text)) {
      if (ticket !== generation) return;
      const file = manifest[phrase];
      if (typeof file === 'string' && /^[0-9a-f]{24}\.mp3$/.test(file) && await playFile(file, slow)) continue;
      if (ticket !== generation) return;
      if (!filesOnly && await playSpeech(phrase, slow, ticket)) continue;
      if (ticket === generation) notice(filesOnly ? '南部音频尚未生成。' : '此设备没有可用的越南语语音。可安装系统语音或生成南部音频。');
      return;
    }
  }

  return {play, stop};
}
