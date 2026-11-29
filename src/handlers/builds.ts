import { AppStoreConnectClient } from '../services/index.js';
import { validateRequired, sanitizeLimit } from '../utils/index.js';

// TestFlight build management: the steps between "upload finished" and
// "testers can install it".
export class BuildHandlers {
  constructor(private client: AppStoreConnectClient) {}

  async listBuilds(args: { appId?: string; version?: string; limit?: number } = {}) {
    const params: Record<string, any> = {
      limit: sanitizeLimit(args.limit ?? 20),
      sort: '-uploadedDate',
      include: 'preReleaseVersion,buildBetaDetail',
      'fields[builds]': 'version,uploadedDate,processingState,expired,usesNonExemptEncryption,minOsVersion,preReleaseVersion,buildBetaDetail',
    };
    if (args.appId) params['filter[app]'] = args.appId;
    if (args.version) params['filter[version]'] = args.version;
    return this.client.get('/builds', params);
  }

  async getBuild(args: { buildId: string }) {
    validateRequired(args, ['buildId']);
    return this.client.get(`/builds/${args.buildId}`, {
      include: 'preReleaseVersion,buildBetaDetail,betaBuildLocalizations,betaGroups',
    });
  }

  async setBuildTestNotes(args: { buildId: string; whatsNew: string; locale?: string }) {
    validateRequired(args, ['buildId', 'whatsNew']);
    const locale = args.locale ?? 'en-US';
    const existing = await this.client.get<any>(`/builds/${args.buildId}/betaBuildLocalizations`);
    const match = (existing.data ?? []).find((l: any) => l.attributes?.locale === locale);
    if (match) {
      return this.client.patch(`/betaBuildLocalizations/${match.id}`, {
        data: { type: 'betaBuildLocalizations', id: match.id, attributes: { whatsNew: args.whatsNew } },
      });
    }
    return this.client.post('/betaBuildLocalizations', {
      data: {
        type: 'betaBuildLocalizations',
        attributes: { locale, whatsNew: args.whatsNew },
        relationships: { build: { data: { type: 'builds', id: args.buildId } } },
      },
    });
  }

  async setBuildEncryption(args: { buildId: string; usesNonExemptEncryption: boolean }) {
    validateRequired(args, ['buildId']);
    if (typeof args.usesNonExemptEncryption !== 'boolean') {
      throw new Error('usesNonExemptEncryption must be true or false');
    }
    return this.client.patch(`/builds/${args.buildId}`, {
      data: { type: 'builds', id: args.buildId, attributes: { usesNonExemptEncryption: args.usesNonExemptEncryption } },
    });
  }

  async addBuildToBetaGroup(args: { groupId: string; buildId: string }) {
    validateRequired(args, ['groupId', 'buildId']);
    await this.client.post(`/betaGroups/${args.groupId}/relationships/builds`, {
      data: [{ type: 'builds', id: args.buildId }],
    });
    return { ok: true, groupId: args.groupId, buildId: args.buildId };
  }

  async submitBuildForBetaReview(args: { buildId: string }) {
    validateRequired(args, ['buildId']);
    return this.client.post('/betaAppReviewSubmissions', {
      data: {
        type: 'betaAppReviewSubmissions',
        relationships: { build: { data: { type: 'builds', id: args.buildId } } },
      },
    });
  }

  async createBetaGroup(args: { appId: string; name: string; isInternalGroup?: boolean; publicLinkEnabled?: boolean }) {
    validateRequired(args, ['appId', 'name']);
    const attributes: Record<string, any> = { name: args.name };
    if (args.isInternalGroup !== undefined) attributes.isInternalGroup = args.isInternalGroup;
    if (args.publicLinkEnabled !== undefined) attributes.publicLinkEnabled = args.publicLinkEnabled;
    return this.client.post('/betaGroups', {
      data: {
        type: 'betaGroups',
        attributes,
        relationships: { app: { data: { type: 'apps', id: args.appId } } },
      },
    });
  }
}

export const buildTools = [
  {
    name: "list_builds",
    description: "List TestFlight builds, newest first, with processing state and encryption status. Filter by appId and/or version.",
    inputSchema: {
      type: "object",
      properties: {
        appId: { type: "string", description: "App ID (from list_apps)" },
        version: { type: "string", description: "Build number, e.g. '42'" },
        limit: { type: "number", description: "Max builds (default 20, max 200)" },
      },
    },
  },
  {
    name: "get_build",
    description: "Get one build with its beta details, test notes and beta groups.",
    inputSchema: {
      type: "object",
      properties: { buildId: { type: "string" } },
      required: ["buildId"],
    },
  },
  {
    name: "set_build_test_notes",
    description: "Set the TestFlight 'What to Test' text for a build. WRITE: needs confirm: true.",
    inputSchema: {
      type: "object",
      properties: {
        buildId: { type: "string" },
        whatsNew: { type: "string", description: "What to Test text shown to testers" },
        locale: { type: "string", description: "Locale, default en-US" },
      },
      required: ["buildId", "whatsNew"],
    },
  },
  {
    name: "set_build_encryption",
    description: "Answer the export compliance question for a build (usesNonExemptEncryption). Most apps using only HTTPS answer false. WRITE: needs confirm: true.",
    inputSchema: {
      type: "object",
      properties: {
        buildId: { type: "string" },
        usesNonExemptEncryption: { type: "boolean" },
      },
      required: ["buildId", "usesNonExemptEncryption"],
    },
  },
  {
    name: "add_build_to_beta_group",
    description: "Give a beta group access to a build. External groups also need an approved beta review. WRITE: needs confirm: true.",
    inputSchema: {
      type: "object",
      properties: { groupId: { type: "string" }, buildId: { type: "string" } },
      required: ["groupId", "buildId"],
    },
  },
  {
    name: "submit_build_for_beta_review",
    description: "Submit a build to Apple's TestFlight beta review (needed before external testers get it). WRITE: needs confirm: true.",
    inputSchema: {
      type: "object",
      properties: { buildId: { type: "string" } },
      required: ["buildId"],
    },
  },
  {
    name: "create_beta_group",
    description: "Create a TestFlight beta group for an app. WRITE: needs confirm: true.",
    inputSchema: {
      type: "object",
      properties: {
        appId: { type: "string" },
        name: { type: "string" },
        isInternalGroup: { type: "boolean", description: "Internal (team members) vs external testers" },
        publicLinkEnabled: { type: "boolean", description: "Create a public TestFlight link (external groups only)" },
      },
      required: ["appId", "name"],
    },
  },
];
