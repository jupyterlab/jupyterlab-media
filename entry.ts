import { screencast, type Scene } from './common.ts';
import { readdirSync } from 'node:fs';

const all: (Scene & { group: string })[] = [];
for (const file of readdirSync(new URL('./scenes/', import.meta.url)).sort()) {
  if (!file.endsWith('.ts')) continue;
  const group = file.slice(0, -3);
  if (process.env.SCENE_GROUP && group !== process.env.SCENE_GROUP) continue;
  const scenes: Scene[] = (await import(`./scenes/${file}`)).default;
  for (const scene of scenes) all.push({ ...scene, group });
}
if (!process.env.SCENE_GROUP) {
  console.log(JSON.stringify(all.map(({ name, title, group, desktop }) => ({ name, title, group, desktop }))));
}
const match = all.find(s => s.name === process.env.SCENE_NAME);
if (process.env.SCENE_GROUP && !match) throw new Error('No matching screencast');
export default match && screencast(match);
