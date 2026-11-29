# One-time (and on expiry) Apple ID login for creating app records.
# Apple's official API cannot create apps, so this uses fastlane's Spaceship,
# which signs in like the App Store Connect website.
#
# Usage: ruby apple-login.rb <email-file> <password-file>
#   Saves the password in the macOS keychain (fastlane's standard entry) and the
#   signed-in session under ~/.fastlane/spaceship/. A 2FA code is read from stdin
#   when Apple asks for one.
require 'spaceship'
require 'credentials_manager'

email = File.read(ARGV.fetch(0)).strip
password = File.read(ARGV.fetch(1)).strip
abort 'email missing' if email.empty?
abort 'password missing' if password.empty?

CredentialsManager::AccountManager.new(user: email, password: password).add_to_keychain
Spaceship::ConnectAPI.login(email, password, use_portal: false, use_tunes: true, skip_select_team: true)
File.write(File.join(Dir.home, '.appstoreconnect', 'apple-id'), email + "\n", perm: 0o600)
teams = Spaceship::ConnectAPI.client.tunes_client.teams.map { |t| { id: t['contentProvider']['contentProviderId'], name: t['contentProvider']['name'] } } rescue []
puts({ ok: true, user: email, teams: teams }.to_s)
