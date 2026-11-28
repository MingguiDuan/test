import {TTS_ENDPOINT} from './tts-config.js';

export const audioPhrases = (text) => text.split(/ · |…/u).map(part => part.trim().normalize('NFC')).filter(Boolean);

export function audioItems({sounds, dialogues, words, reading, grammar = []}) {
  return [...new Set([
    ...sounds.alphabet.map(row => row[1]),
    ...sounds.tones.map(row => row[1]),
    ...sounds.topics.flatMap(topic => topic.examples.map(row => row[0])),
    ...dialogues.flatMap(unit => [...unit.rows.map(row => row[0]), unit.rows.map(row => row[0]).join(' ')]),
    ...reading.flatMap(unit => [...unit.rows.map(row => row[0]), unit.rows.map(row => row[0]).join(' ')]),
    ...words.flatMap(unit => unit.rows.flatMap(row => [row[0], row[3]].filter(Boolean))),
    ...grammar.flatMap(unit => unit.rows.map(row => row[0]))
  ].flatMap(audioPhrases))];
}

export function makePlayer(manifest, notice) {
  const engine = window.speechSynthesis;
  const player = new Audio();
  let generation = 0;
  let cancelPlayback;
  let request;
  const blobs = new Map();

  async function playSpeech(text, slow, ticket) {
    if (!engine || !window.SpeechSynthesisUtterance) return false;
    const voices = engine.getVoices();
    const vietnamese = voices.filter(voice => /^vi(?:[-_]|$)/i.test(voice.lang));
    const southern = vietnamese.find(voice => /south|saigon|sài gòn|hồ chí minh|x-south/i.test(voice.name + ' ' + voice.lang));
    const voice = southern || vietnamese[0];
    if (!voice || ticket !== generation) return false;
    if (!southern) notice('在线合成不可用，正在使用设备越南语语音。');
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

  function playURL(url, slow) {
    return new Promise(resolve => {
      player.src = url;
      player.playbackRate = slow ? 0.72 : 1;
      player.onended = () => resolve(true);
      player.onerror = () => resolve(false);
      cancelPlayback = () => resolve(false);
      player.play().catch(() => resolve(false));
    });
  }

  function stop() {
    generation++;
    request?.abort();
    cancelPlayback?.();
    cancelPlayback = undefined;
    player.pause();
    engine?.cancel();
  }

  async function fetchAudio(phrase, signal) {
    if (blobs.has(phrase)) return blobs.get(phrase);
    const response = await fetch(TTS_ENDPOINT, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({text: phrase}),
      signal: AbortSignal.any([signal, AbortSignal.timeout(25000)])
    });
    if (!response.ok) throw new Error(response.status === 429 ? '合成额度或频率已达上限。' : '在线合成暂时不可用。');
    if (!response.headers.get('content-type')?.startsWith('audio/')) throw new Error('语音接口未返回音频。');
    const url = URL.createObjectURL(await response.blob());
    blobs.set(phrase, url);
    if (blobs.size > 24) {
      const oldest = blobs.keys().next().value;
      URL.revokeObjectURL(blobs.get(oldest));
      blobs.delete(oldest);
    }
    return url;
  }

  async function play(text, slow = false, filesOnly = false) {
    stop();
    const ticket = generation;
    request = new AbortController();
    const signal = request.signal;
    for (const phrase of audioPhrases(text)) {
      if (ticket !== generation) return;
      const file = manifest[phrase];
      if (typeof file === 'string' && /^[0-9a-f]{24}\.mp3$/.test(file) && await playURL(new URL('../audio/' + file, import.meta.url), slow)) continue;
      if (ticket !== generation) return;
      let errorMessage = '在线语音无法播放。';
      try {
        const url = await fetchAudio(phrase, signal);
        if (ticket !== generation) return;
        if (await playURL(url, slow)) continue;
      } catch (error) {
        if (ticket !== generation) return;
        errorMessage = error.name === 'TimeoutError' ? '在线合成超时，请稍后重试。' : error.message;
        if (error instanceof TypeError) errorMessage = '无法连接语音接口，请检查 Worker 部署及允许的站点。';
      }
      if (!filesOnly && await playSpeech(phrase, slow, ticket)) continue;
      if (ticket === generation) notice(errorMessage);
      return;
    }
  }

  return {play, stop};
}
