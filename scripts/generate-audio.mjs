import {createHash} from 'node:crypto';
import {mkdir, readFile, rename, stat, writeFile} from 'node:fs/promises';
import {audioItems} from '../js/audio.js';

const root = new URL('../', import.meta.url);
const options = new Set(process.argv.slice(2));
const sample = options.has('--sample');
const execute = options.has('--generate');
if ([...options].some(arg => !['--sample', '--generate'].includes(arg))) {
  throw new Error('用法：npm run audio -- [--sample] [--generate]');
}

const readJSON = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const names = ['sounds', 'dialogues', 'words', 'reading'];
const corpus = Object.fromEntries(await Promise.all(names.map(async name => [name, await readJSON('data/' + name + '.json')])));
const source = audioItems(corpus);
const sampleText = [...corpus.sounds.tones.map(row => row[1]), 'Hôm nay trời mát hả?', 'Cho em một ly trà đá ạ.'];
const queue = sample ? source.filter(text => sampleText.includes(text)) : source;
const model = process.env.ELEVENLABS_MODEL_ID || 'eleven_v4_turbo';
if (!['eleven_v4', 'eleven_v4_turbo'].includes(model)) throw new Error('请选择 eleven_v4 或 eleven_v4_turbo。');
const voice = process.env.ELEVENLABS_VOICE_ID || '';
const apiKey = process.env.ELEVENLABS_API_KEY || '';
const budget = Number(process.env.TTS_MAX_CHARS || 20000);
if (!Number.isSafeInteger(budget) || budget <= 0) throw new Error('TTS_MAX_CHARS 必须是正整数。');

const filename = text => createHash('sha256')
  .update(JSON.stringify([model, voice, 'vi', 'mp3_44100_128', text])).digest('hex').slice(0, 24) + '.mp3';
const fileExists = async path => !!(await stat(new URL(path, root)).catch(error => {
  if (error.code === 'ENOENT') return null;
  throw error;
}))?.size;
const audioPath = sample ? 'audio/samples/' : 'audio/';
const pathFor = (text) => audioPath + filename(text);
const pending = [];
for (const text of queue) {
  if (!await fileExists(pathFor(text)) && !(sample && await fileExists('audio/' + filename(text)))) pending.push(text);
}
const count = pending.reduce((total, text) => total + [...text].length, 0);
const price = model === 'eleven_v4' ? 0.08 : 0.04;
console.log(model + ' · ' + pending.length + ' 条待生成 · ' + count + ' 输入字符');
console.log('按 $' + price.toFixed(2) + '/千字符估算约 $' + (count * price / 1000).toFixed(3) + '，以账号实际计费为准。');
if (!execute) process.exit(0);
if (!apiKey || !/^[A-Za-z0-9_-]+$/.test(voice)) throw new Error('请在本机环境设置 ELEVENLABS_API_KEY 和 ELEVENLABS_VOICE_ID。');
if (count > budget) throw new Error('字符数超过 TTS_MAX_CHARS，未提交任何请求。');
if (pending.some(text => [...text].length > 10000)) throw new Error('有一条教材文本超过 10,000 字符。');

await mkdir(new URL(audioPath, root), {recursive: true});
const target = new URL('audio/manifest.json', root);
const manifest = await readJSON('audio/manifest.json');

async function saveManifest() {
  const current = Object.fromEntries(source.filter(text => Object.hasOwn(manifest, text)).map(text => [text, manifest[text]]));
  const temporary = new URL('audio/.generated-' + process.pid + '.json', root);
  await writeFile(temporary, JSON.stringify(current, null, 2) + '\n');
  await rename(temporary, target);
}
for (const text of queue) {
  const relative = pathFor(text);
  if (!await fileExists(relative)) {
    if (sample && await fileExists('audio/' + filename(text))) {
      console.log('可试听 ' + 'audio/' + filename(text) + ' · ' + text);
      continue;
    }
    if (!sample && await fileExists('audio/samples/' + filename(text))) {
      await rename(new URL('audio/samples/' + filename(text), root), new URL(relative, root));
    } else {
      const endpoint = 'https://api.elevenlabs.io/v1/text-to-speech/' + encodeURIComponent(voice);
      const response = await fetch(endpoint + '?output_format=mp3_44100_128', {
        method: 'POST',
        headers: {'xi-api-key': apiKey, 'content-type': 'application/json', accept: 'audio/mpeg'},
        body: JSON.stringify({text, model_id: model, language_code: 'vi'}),
        signal: AbortSignal.timeout(120000)
      });
      if (!response.ok) throw new Error('ElevenLabs 返回 HTTP ' + response.status + '，先前生成的文件已保留。');
      const bytes = Buffer.from(await response.arrayBuffer());
      if (!response.headers.get('content-type')?.startsWith('audio/') || !bytes.length) throw new Error('返回内容不是有效的音频响应。');
      const temp = new URL(relative + '.' + process.pid + '.tmp', root);
      await writeFile(temp, bytes);
      await rename(temp, new URL(relative, root));
    }
  }
  if (sample) console.log('可试听 ' + relative + ' · ' + text);
  else {
    manifest[text] = filename(text);
    await saveManifest();
  }
}
