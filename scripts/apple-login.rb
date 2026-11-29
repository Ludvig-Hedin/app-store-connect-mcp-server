# One-time (and on expiry) Apple ID login for creating app records.
# Apple's official API cannot create apps, so this uses fastlane's Spaceship,
# which signs in like the App Store Connect website.
#
# Usage: ASC_2FA_FILE=<path> ruby apple-login.rb <email-file> <password-file>
#   Saves the password in the macOS keychain (fastlane's standard entry) and the
#   signed-in session under ~/.fastlane/spaceship/. When Apple asks for a 2FA
#   code, the script prints "Please enter the 6 digit code" and waits up to
#   15 minutes for the code to be written to ASC_2FA_FILE (or reads stdin when
#   ASC_2FA_FILE is not set).
$stdout.sync = true
$stderr.sync = true
require 'spaceship'
require 'credentials_manager'

if ENV['ASC_2FA_FILE'] && !ENV['ASC_2FA_FILE'].empty?
  module Spaceship
    class Client
      def ask_for_2fa_code(text)
        puts text
        path = ENV['ASC_2FA_FILE']
        deadline = Time.now + 900
        until File.exist?(path) && !File.read(path).strip.empty?
          raise 'Timed out waiting for the 2FA code' if Time.now > deadline
          sleep 1
        end
        code = File.read(path).strip
        File.delete(path)
        code
      end
    end
  end
end

email = File.read(ARGV.fetch(0)).strip
password = File.read(ARGV.fetch(1)).strip
abort 'email missing' if email.empty?
abort 'password missing' if password.empty?

CredentialsManager::AccountManager.new(user: email, password: password).remove_from_keychain rescue nil
CredentialsManager::AccountManager.new(user: email, password: password).add_to_keychain
Spaceship::ConnectAPI.login(email, password, use_portal: false, use_tunes: true, skip_select_team: true)
File.write(File.join(Dir.home, '.appstoreconnect', 'apple-id'), email + "\n", perm: 0o600)
puts 'LOGIN_OK'
