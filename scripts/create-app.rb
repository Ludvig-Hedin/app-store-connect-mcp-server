# Create an App Store Connect app record with the saved Apple ID session.
# Never prompts: if the session has expired it exits with code 3 and the message
# NEEDS_LOGIN, so the caller can ask the owner for a fresh 2FA code.
#
# Usage: ruby create-app.rb '<json>'
#   json: { "name": "...", "bundleId": "...", "sku": "...",
#           "primaryLocale": "en-US", "platform": "IOS", "version": "1.0",
#           "teamId": optional }
require 'json'
ENV['SPACESHIP_ONLY_ALLOW_INTERACTIVE_2FA'] = 'true'
ENV['FASTLANE_IS_INTERACTIVE'] = 'false'
ENV['FASTLANE_SKIP_UPDATE_CHECK'] = '1'
require 'spaceship'
require 'credentials_manager'

args = JSON.parse(ARGV.fetch(0))
id_file = File.join(Dir.home, '.appstoreconnect', 'apple-id')
user = File.exist?(id_file) ? File.read(id_file).strip : nil # always the owner's saved Apple ID
if user.nil? || user.empty?
  warn 'NEEDS_LOGIN: no Apple ID saved yet'
  exit 3
end
password = CredentialsManager::AccountManager.new(user: user).password(ask_if_missing: false)
if password.nil? || password.empty?
  warn 'NEEDS_LOGIN: no saved Apple ID password'
  exit 3
end

begin
  Spaceship::ConnectAPI.login(user, password, use_portal: false, use_tunes: true,
                              tunes_team_id: args['teamId'], skip_select_team: true)
rescue StandardError => e
  if e.message =~ /2FA|two-factor|interactive mode/i || e.is_a?(Spaceship::InvalidUserCredentialsError)
    warn "NEEDS_LOGIN: #{e.class}: #{e.message}"
    exit 3
  end
  warn "ERROR: #{e.class}: #{e.message}"
  exit 1
end

begin
  # Never guess the team: with several teams the caller must name one.
  teams = Spaceship::ConnectAPI.client.tunes_client.teams
  if args['teamId'].nil? && teams.size > 1
    list = teams.map { |t| "#{t['contentProvider']['name']} (#{t['contentProvider']['contentProviderId']})" }.join(', ')
    warn "NEEDS_TEAM: this Apple ID has several teams, pass teamId: #{list}"
    exit 4
  end

  existing = Spaceship::ConnectAPI::App.find(args.fetch('bundleId'))
  if existing
    puts({ ok: true, alreadyExists: true, changed: false, appId: existing.id, name: existing.name, bundleId: existing.bundle_id }.to_json)
    exit 0
  end

  resp = Spaceship::ConnectAPI::App.create(
    name: args.fetch('name'),
    version_string: args['version'] || '1.0',
    sku: args.fetch('sku'),
    primary_locale: args['primaryLocale'] || 'en-US',
    bundle_id: args.fetch('bundleId'),
    platforms: [args['platform'] || 'IOS']
  )
  app = (resp.respond_to?(:to_models) ? resp.to_models.first : nil) || Spaceship::ConnectAPI::App.find(args.fetch('bundleId'))
  puts({ ok: true, created: true, changed: true, appId: app&.id, name: app&.name, bundleId: app&.bundle_id }.to_json)
rescue SystemExit
  raise
rescue StandardError => e
  warn "ERROR: #{e.class}: #{e.message}"
  exit 1
end
