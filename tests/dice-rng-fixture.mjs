// Only loaded with --import in isolated server regression tests.
import crypto from 'node:crypto';
import fs from 'node:fs';
const original = crypto.randomInt.bind(crypto);
crypto.randomInt = (...args) => {
  if (args.length !== 2 || args[0] !== 1 || !process.env.DICE_QA_QUEUE) return original(...args);
  const q = JSON.parse(fs.readFileSync(process.env.DICE_QA_QUEUE, 'utf8'));
  if (!q.length) throw new Error('QA RNG fixture exhausted');
  const value = q.shift();
  if (value < args[0] || value >= args[1]) throw new Error('QA RNG result out of range');
  fs.writeFileSync(process.env.DICE_QA_QUEUE, JSON.stringify(q));
  return value;
};
