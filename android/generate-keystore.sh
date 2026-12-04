#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
KEYSTORE_FILE="${SCRIPT_DIR}/justwannaberich.jks"
PROPS_FILE="${SCRIPT_DIR}/keystore.properties"
KEY_ALIAS="justwannaberich"

if [ -f "$KEYSTORE_FILE" ]; then
  echo "Keystore already exists at: $KEYSTORE_FILE"
  echo "Back it up before regenerating, or remove it intentionally if you want a new key."
  exit 1
fi

read -r -s -p "Enter a strong keystore password (min 6 chars): " STORE_PASS
echo ""
read -r -s -p "Confirm keystore password: " STORE_PASS_CONFIRM
echo ""

if [ "$STORE_PASS" != "$STORE_PASS_CONFIRM" ]; then
  echo "Passwords did not match."
  exit 1
fi

if [ "${#STORE_PASS}" -lt 6 ]; then
  echo "Password must be at least 6 characters."
  exit 1
fi

keytool -genkeypair -v \
  -storetype PKCS12 \
  -keystore "$KEYSTORE_FILE" \
  -alias "$KEY_ALIAS" \
  -keyalg RSA \
  -keysize 4096 \
  -validity 10000 \
  -storepass "$STORE_PASS" \
  -keypass "$STORE_PASS" \
  -dname "CN=Octavian Codes, OU=PocketLLM, O=PocketLLM, L=Unknown, S=Unknown, C=US"

chmod 600 "$KEYSTORE_FILE"

cat > "$PROPS_FILE" <<EOF
storeFile=justwannaberich.jks
storePassword=${STORE_PASS}
keyAlias=${KEY_ALIAS}
keyPassword=${STORE_PASS}
EOF
chmod 600 "$PROPS_FILE"

echo ""
echo "Created persistent signing keystore: $KEYSTORE_FILE (alias: $KEY_ALIAS)"
echo "Created gitignored local config:     $PROPS_FILE"
echo ""
echo "To enable seamless APK updates in GitHub Actions, add these Repository Secrets"
echo "(Settings -> Secrets and variables -> Actions):"
echo "  1. ANDROID_KEYSTORE_BASE64   -> output of: base64 -w 0 android/justwannaberich.jks"
echo "  2. ANDROID_KEYSTORE_PASSWORD -> your keystore password"
echo "  3. ANDROID_KEY_ALIAS         -> justwannaberich"
echo "  4. ANDROID_KEY_PASSWORD      -> your keystore password"
echo ""
echo "IMPORTANT: Keep a private backup of justwannaberich.jks. Never commit it to Git."
