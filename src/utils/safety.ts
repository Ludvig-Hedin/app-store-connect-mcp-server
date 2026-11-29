import fs from 'fs';
import os from 'os';
import path from 'path';

// Every tool that changes something in App Store Connect. A call without
// `confirm: true` returns a preview and changes nothing. This is a two-step
// check so an agent states what it will do before doing it, not a lock.
export const WRITE_TOOLS: Record<string, string> = {
  add_tester_to_group: 'Invite a tester (Apple sends them an email) and add them to a beta group',
  remove_tester_from_group: 'Remove a tester from a beta group',
  create_app_store_version: 'Create a new App Store version for an app',
  update_app_store_version_localization: 'Change the public App Store listing text',
  create_bundle_id: 'Register a new bundle ID on the developer account',
  enable_bundle_capability: 'Turn on a capability for a bundle ID (affects provisioning profiles)',
  disable_bundle_capability: 'Turn off a capability for a bundle ID (can break signing or features)',
  create_analytics_report_request: 'Start an analytics report request',
  set_build_test_notes: 'Change the TestFlight "What to Test" text for a build',
  set_build_encryption: 'Answer the export compliance question for a build (cannot be changed after)',
  add_build_to_beta_group: 'Give a beta group access to a build (testers get notified)',
  submit_build_for_beta_review: 'Submit a build to Apple beta review',
  create_beta_group: 'Create a TestFlight beta group',
  create_app: 'Create a new app record in App Store Connect (the name is reserved on the App Store)',
};

const LOG_PATH = process.env.APP_STORE_CONNECT_AUDIT_LOG
  ?? path.join(os.homedir(), '.appstoreconnect', 'mcp-audit.log');

export function withConfirmParam(tool: any): any {
  if (!WRITE_TOOLS[tool.name]) return tool;
  const schema = tool.inputSchema ?? { type: 'object', properties: {} };
  return {
    ...tool,
    description: `${tool.description} [WRITE] First call without confirm to get a preview; call again with confirm: true only when the owner's request covers this change.`,
    inputSchema: {
      ...schema,
      properties: {
        ...(schema.properties ?? {}),
        confirm: { type: 'boolean', description: 'Must be true to actually make the change. Omit to preview.' },
      },
    },
  };
}

export function previewIfUnconfirmed(name: string, args: Record<string, any>) {
  if (!WRITE_TOOLS[name] || args.confirm === true) return null;
  const { confirm, ...rest } = args;
  return {
    preview: true,
    changed: false,
    tool: name,
    wouldDo: WRITE_TOOLS[name],
    withArguments: rest,
    next: 'Nothing was changed. If this matches what the owner asked for, call the same tool again with confirm: true.',
  };
}

export function audit(name: string, args: Record<string, any>, outcome: 'ok' | 'error', detail?: string) {
  if (!WRITE_TOOLS[name]) return;
  const { confirm, ...rest } = args;
  const line = JSON.stringify({ at: new Date().toISOString(), tool: name, args: rest, outcome, detail }) + '\n';
  try {
    fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
    fs.appendFileSync(LOG_PATH, line, { mode: 0o600 });
  } catch {
    // Logging must never block the call itself.
  }
}
