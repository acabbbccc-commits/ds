import { readFile, writeFile } from 'node:fs/promises';

const manifestPath = new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url);
const manifest = await readFile(manifestPath, 'utf8');
const activityPattern = /<activity\b[^>]*\bandroid:name="\.MainActivity"[^>]*>/;
const activity = manifest.match(activityPattern)?.[0];
if (!activity) throw new Error('MainActivity is missing from the Android manifest.');

const orientationPattern = /android:screenOrientation="[^"]*"/;
const orientation = 'android:screenOrientation="sensorLandscape"';
const updatedActivity = orientationPattern.test(activity)
  ? activity.replace(orientationPattern, orientation)
  : activity.replace('android:name=".MainActivity"', `android:name=".MainActivity"\n            ${orientation}`);

if (activity !== updatedActivity) {
  await writeFile(manifestPath, manifest.replace(activity, updatedActivity));
}
