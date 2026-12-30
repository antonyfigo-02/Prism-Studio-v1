import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSrtContent,
  buildVideoFilterString,
  clampKnobValue,
  clampTrimRange,
  computeBezierPath,
  countWords,
  detectWorkspaceForFile,
  encodeWavPcm,
  formatBytes,
  formatSrtTime,
  formatTimecode,
  markdownToSafeHtml,
  normalizeDrumTrack,
  rectsIntersect,
  reorderItems,
  rotatePageItem,
  stripHtmlToText,
} from './studioLogic';

test('detectWorkspaceForFile maps extensions and MIME types accurately', () => {
  assert.equal(detectWorkspaceForFile('report.pdf').workspace, 'pdf');
  assert.equal(detectWorkspaceForFile('brief.docx').workspace, 'docs');
  assert.equal(detectWorkspaceForFile('brief.docx').docMode, 'document');
  assert.equal(detectWorkspaceForFile('deck.pptx').docMode, 'slides');
  assert.equal(detectWorkspaceForFile('track.mp3').workspace, 'audio');
  assert.equal(detectWorkspaceForFile('clip.mp4').workspace, 'video');
  assert.equal(detectWorkspaceForFile('frame.png').workspace, 'converter');
  assert.equal(detectWorkspaceForFile('untitled', 'audio/wav').workspace, 'audio');
});

test('formatTimecode and formatSrtTime format boundaries cleanly', () => {
  assert.equal(formatTimecode(0), '00:00.0');
  assert.equal(formatTimecode(65.4), '01:05.4');
  assert.equal(formatTimecode(125.9, false), '02:05');
  assert.equal(formatSrtTime(75.5), '00:01:15,500');
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatBytes(2 * 1024 * 1024), '2.00 MB');
});

test('reorderItems moves elements immutably and handles out-of-range safely', () => {
  const input = ['a', 'b', 'c', 'd'];
  assert.deepEqual(reorderItems(input, 0, 2), ['b', 'c', 'a', 'd']);
  assert.deepEqual(reorderItems(input, 3, 1), ['a', 'd', 'b', 'c']);
  assert.deepEqual(reorderItems(input, 1, 1), input);
  assert.deepEqual(reorderItems(input, -1, 2), input);
  assert.deepEqual(input, ['a', 'b', 'c', 'd']);
});

test('rotatePageItem normalizes degrees modulo 360', () => {
  const pages = [
    { id: 'p1', sourceIndex: 0, sourcePdfId: 'demo', label: 'Page 1', rotation: 270 },
    { id: 'p2', sourceIndex: 1, sourcePdfId: 'demo', label: 'Page 2', rotation: 0 },
  ];
  assert.equal(rotatePageItem(pages, 'p1', 90)[0].rotation, 0);
  assert.equal(rotatePageItem(pages, 'p2', -90)[1].rotation, 270);
});

test('clampTrimRange respects bounds and minimum clip gap', () => {
  assert.deepEqual(clampTrimRange(-5, 200, 12), { start: 0, end: 12 });
  assert.deepEqual(clampTrimRange(5, 5.05, 12, 0.5), { start: 5, end: 5.5 });
});

test('buildVideoFilterString reflects LUT presets and sliders', () => {
  const mono = buildVideoFilterString({
    exposure: 1.1,
    contrast: 1,
    saturation: 1,
    temperature: 0,
    vignette: 0,
    lut: 'mono-noir',
  });
  assert.ok(mono.includes('brightness(1.10)'));
  assert.ok(mono.includes('saturate(0.00)'));
});

test('markdownToSafeHtml escapes untrusted HTML tags', () => {
  const html = markdownToSafeHtml('# Title\n\n<script>alert(1)</script>\n\n- **Bold** item');
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('<h1>Title</h1>'));
  assert.ok(html.includes('<strong>Bold</strong>'));
});

test('stripHtmlToText and countWords handle rich text HTML', () => {
  const sample = '<h1>Q4 Strategy</h1><p>Launch unified creative tools &amp; faster exports.</p>';
  assert.equal(stripHtmlToText(sample), 'Q4 Strategy\nLaunch unified creative tools & faster exports.');
  assert.equal(countWords(sample), 8);
});

test('buildSrtContent creates valid numbered SRT blocks', () => {
  const srt = buildSrtContent([
    { start: 0, end: 2.5, text: 'Opening frame' },
    { start: 2.5, end: 6, text: 'Architecture walkthrough' },
  ]);
  assert.ok(srt.includes('00:00:00,000 --> 00:00:02,500'));
  assert.ok(srt.includes('2\n00:00:02,500 --> 00:00:06,000'));
});

test('encodeWavPcm produces valid RIFF WAVE header and expected byte length', () => {
  const left = new Float32Array(100);
  const right = new Float32Array(100);
  const wav = encodeWavPcm([left, right], 44100);
  assert.equal(wav.byteLength, 44 + 100 * 2 * 2);
  const magic = String.fromCharCode(...new Uint8Array(wav, 0, 4));
  const wave = String.fromCharCode(...new Uint8Array(wav, 8, 4));
  assert.equal(magic, 'RIFF');
  assert.equal(wave, 'WAVE');
});

test('clampKnobValue and normalizeDrumTrack bound synth data safely', () => {
  assert.equal(clampKnobValue(140), 100);
  assert.equal(clampKnobValue(-20), 0);
  assert.equal(clampKnobValue(Number.NaN), 0);
  assert.equal(clampKnobValue(64.6), 65);
  const track = normalizeDrumTrack([120, -10, 80]);
  assert.equal(track.length, 16);
  assert.equal(track[0], 100);
  assert.equal(track[1], 0);
  assert.equal(track[2], 80);
  assert.equal(track[15], 0);
});

test('rectsIntersect and computeBezierPath work accurately', () => {
  assert.equal(
    rectsIntersect({ x: 0, y: 0, w: 100, h: 100 }, { x: 50, y: 50, w: 100, h: 100 }),
    true
  );
  assert.equal(
    rectsIntersect({ x: 0, y: 0, w: 50, h: 50 }, { x: 100, y: 100, w: 50, h: 50 }),
    false
  );
  const path = computeBezierPath(10, 20, 210, 120);
  assert.ok(path.startsWith('M 10 20 C '));
  assert.ok(path.endsWith('210 120'));
});

