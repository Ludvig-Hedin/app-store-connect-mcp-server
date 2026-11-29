import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { validateRequired } from '../utils/index.js';

// Apple's official API cannot create app records. This runs a small fastlane
// (Spaceship) script that uses the owner's saved Apple ID session instead.
const here = path.dirname(fileURLToPath(import.meta.url));
const script = path.resolve(here, '../../../scripts/create-app.rb');

function rubyPath(): string {
  if (process.env.APP_STORE_CONNECT_RUBY) return process.env.APP_STORE_CONNECT_RUBY;
  const shim = path.join(os.homedir(), '.rbenv', 'shims', 'ruby');
  return fs.existsSync(shim) ? shim : 'ruby';
}

export async function createApp(args: {
  name: string; bundleId: string; sku?: string; primaryLocale?: string;
  platform?: 'IOS' | 'MAC_OS' | 'TV_OS' | 'VISION_OS'; version?: string; teamId?: string;
}) {
  validateRequired(args, ['name', 'bundleId']);
  const platforms = ['IOS', 'MAC_OS', 'TV_OS', 'VISION_OS'];
  const platform = args.platform ?? 'IOS';
  if (!platforms.includes(platform)) throw new Error(`platform must be one of ${platforms.join(', ')}`);
  if (String(args.name).length > 30) throw new Error('name must be at most 30 characters');
  if (!/^[A-Za-z0-9.-]{1,155}$/.test(String(args.bundleId))) throw new Error('bundleId has invalid characters');
  // Explicit allowlist: nothing else from the caller reaches the script.
  const payload = {
    name: String(args.name),
    bundleId: String(args.bundleId),
    sku: String(args.sku || args.bundleId.replace(/[^A-Za-z0-9]/g, '')).slice(0, 100),
    primaryLocale: args.primaryLocale ? String(args.primaryLocale).slice(0, 10) : undefined,
    platform,
    version: args.version ? String(args.version).slice(0, 20) : undefined,
    teamId: args.teamId ? String(args.teamId).slice(0, 40) : undefined,
  };
  return new Promise((resolve, reject) => {
    const child = execFile(rubyPath(), [script, JSON.stringify(payload)], { timeout: 180_000, env: { ...process.env, FASTLANE_SKIP_UPDATE_CHECK: '1', FASTLANE_HIDE_CHANGELOG: '1' } },
      (error, stdout, stderr) => {
        const lastJson = stdout.trim().split('\n').reverse().find(l => l.startsWith('{'));
        if (!error && lastJson) return resolve(JSON.parse(lastJson));
        const team = stderr.split('\n').find(l => l.startsWith('NEEDS_TEAM:'));
        if (team) {
          return resolve({ ok: false, needsTeam: true, changed: false, detail: team.replace('NEEDS_TEAM: ', ''), next: 'Ask the owner which team the app belongs to, then retry with teamId.' });
        }
        if (/NEEDS_LOGIN/.test(stderr) || (error as any)?.code === 3) {
          return resolve({
            ok: false, needsLogin: true, changed: false,
            next: 'The Apple ID session is missing or expired. Ask the owner for their Apple ID (request_secret, file delivery) once, then run scripts/apple-login.rb <email-file> <password-file> with ASC_2FA_FILE set; when it prints the 6 digit code prompt, ask the owner for the code Apple shows on their Mac or iPhone and write it to that file. Then retry.',
          });
        }
        const reason = stderr.split('\n').find(l => l.startsWith('ERROR:'))
          || stderr.split('\n').find(l => l.trim() && !/^\s+from /.test(l))
          || error?.message || 'create-app failed';
        reject(new Error(reason.replace(/^ERROR: /, '')));
      });
    child.stdin?.end();
  });
}

export const createAppTool = {
  name: "create_app",
  description: "Create a new app record in App Store Connect (name, bundle ID, SKU, language). Register the bundle ID first with create_bundle_id. Uses the owner's saved Apple ID session because Apple's API cannot create apps. If the app already exists for that bundle ID it is returned unchanged.",
  inputSchema: {
    type: "object",
    properties: {
      name: { type: "string", description: "App Store name (must be unique on the App Store, max 30 chars)" },
      bundleId: { type: "string", description: "Registered bundle ID, e.g. com.ludvighedin.myapp" },
      sku: { type: "string", description: "Internal SKU (default: bundle ID without dots)" },
      primaryLocale: { type: "string", description: "Primary language, default en-US (e.g. sv for Swedish)" },
      platform: { type: "string", enum: ["IOS", "MAC_OS", "TV_OS", "VISION_OS"], description: "Default IOS" },
      version: { type: "string", description: "First version string, default 1.0" },
      teamId: { type: "string", description: "App Store Connect team (provider) ID, only if the Apple ID has several teams" },
    },
    required: ["name", "bundleId"],
  },
};
