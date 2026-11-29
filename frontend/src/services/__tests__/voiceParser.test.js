import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVoiceCommand } from '../voiceParser.js';

const customers = [{ _id: '1', name: 'Ramesh' }, { _id: '2', name: 'Sita' }];

test('parses numeric Hinglish udhaar command', () => {
  const result = parseVoiceCommand('Ramesh ke khate mein 250 rupaye udhaar likho', customers);
  assert.equal(result.action.customer.name, 'Ramesh');
  assert.equal(result.action.amount, 250);
  assert.equal(result.action.type, 'credit');
});

test('parses Hindi number words for a payment', () => {
  const result = parseVoiceCommand('Ramesh ko do sau pachaas rupaye jama', customers);
  assert.equal(result.action.amount, 250);
  assert.equal(result.action.type, 'payment');
});

test('parses Marathi number words', () => {
  const result = parseVoiceCommand('Ramesh ला दोनशे पन्नास रुपये जमा', customers);
  assert.equal(result.action.amount, 250);
  assert.equal(result.action.type, 'payment');
});

test('does not create an action when customer is unknown', () => {
  const result = parseVoiceCommand('Unknown 100 udhaar', customers);
  assert.equal(result.error, 'customer');
});

test('does not create an action when transaction type is missing', () => {
  const result = parseVoiceCommand('Ramesh 100 rupaye', customers);
  assert.equal(result.error, 'type');
});

test('recognizes a customer balance question', () => {
  const result = parseVoiceCommand('Ramesh ka balance kitna hai', customers);
  assert.equal(result.intent, 'balance');
  assert.equal(result.customer.name, 'Ramesh');
});
