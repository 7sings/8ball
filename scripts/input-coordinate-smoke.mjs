import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const sourceUrl = new URL('../src/game/input-coordinates.ts', import.meta.url);
const source = await readFile(sourceUrl, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const coordinateModule = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
const { canvasViewToClientPoint, canvasViewToTablePoint, clientToLocalPoint, tablePointToCanvasView } = coordinateModule;

const tableWidth = 640;
const tableHeight = 1160;
const tablePoint = { x: 160, y: 800 };
const canvasPoint = tablePointToCanvasView(tablePoint, tableWidth, tableHeight);

test('maps an unrotated landscape canvas pointer back to table coordinates', () => {
  const rect = { left: 10, top: 20, right: 1170, width: 1160, height: 640 };
  const client = canvasViewToClientPoint(rect, canvasPoint.x, canvasPoint.y, false);
  const local = clientToLocalPoint(rect, client.x, client.y, false);
  const result = canvasViewToTablePoint(local.x / local.width, local.y / local.height, tableWidth, tableHeight);
  assert.deepEqual(result, tablePoint);
});

test('maps a pointer through the portrait 90 degree CSS rotation', () => {
  const rect = { left: 10, top: 20, right: 650, width: 640, height: 1160 };
  const client = canvasViewToClientPoint(rect, canvasPoint.x, canvasPoint.y, true);
  const local = clientToLocalPoint(rect, client.x, client.y, true);
  const result = canvasViewToTablePoint(local.x / local.width, local.y / local.height, tableWidth, tableHeight);
  assert.deepEqual(result, tablePoint);
});

test('clamps pointers outside the transformed canvas bounds', () => {
  const rect = { left: 10, top: 20, right: 650, width: 640, height: 1160 };
  assert.deepEqual(clientToLocalPoint(rect, 900, -50, true), { x: 0, y: 0, width: 1160, height: 640 });
});
