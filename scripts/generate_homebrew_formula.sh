#!/bin/sh

set -eu

version="${1:?usage: $0 VERSION OUTPUT_DIR ASSET_DIR}"
output_directory="${2:?usage: $0 VERSION OUTPUT_DIR ASSET_DIR}"
asset_directory="${3:?usage: $0 VERSION OUTPUT_DIR ASSET_DIR}"

version="${version#v}"
repository="${GSM_REPOSITORY:-aadilmallick/global-scripts-manager}"
release_base="https://github.com/${repository}/releases/download/v${version}"
formula_path="${output_directory}/gsm.rb"
checksums_path="${output_directory}/SHA256SUMS"

mkdir -p "$output_directory"
: > "$checksums_path"

assets="gsm-linux-x86_64 gsm-linux-aarch64 gsm-windows-x86_64.exe gsm-windows-aarch64.exe gsm-macos-x86_64 gsm-macos-aarch64"
for asset in $assets; do
  asset_path="${asset_directory}/${asset}"
  if [ ! -f "$asset_path" ]; then
    echo "Missing release asset: ${asset_path}" >&2
    exit 1
  fi

  if command -v sha256sum >/dev/null 2>&1; then
    checksum=$(sha256sum "$asset_path" | awk '{print $1}')
  else
    checksum=$(shasum -a 256 "$asset_path" | awk '{print $1}')
  fi
  printf '%s  %s\n' "$checksum" "$asset" >> "$checksums_path"
done

checksum_for() {
  awk -v asset="$1" '$2 == asset { print $1; exit }' "$checksums_path"
}

cat > "$formula_path" <<EOF
class Gsm < Formula
  desc "Interactive cross-platform CLI for managing personal scripts"
  homepage "https://github.com/${repository}"
  version "${version}"

  on_macos do
    if Hardware::CPU.arm?
      url "${release_base}/gsm-macos-aarch64"
      sha256 "$(checksum_for gsm-macos-aarch64)"
    else
      url "${release_base}/gsm-macos-x86_64"
      sha256 "$(checksum_for gsm-macos-x86_64)"
    end
  end

  on_linux do
    if Hardware::CPU.arm?
      url "${release_base}/gsm-linux-aarch64"
      sha256 "$(checksum_for gsm-linux-aarch64)"
    else
      url "${release_base}/gsm-linux-x86_64"
      sha256 "$(checksum_for gsm-linux-x86_64)"
    end
  end

  def install
    asset = if OS.mac?
      Hardware::CPU.arm? ? "gsm-macos-aarch64" : "gsm-macos-x86_64"
    else
      Hardware::CPU.arm? ? "gsm-linux-aarch64" : "gsm-linux-x86_64"
    end
    bin.install asset => "gsm"
  end

  test do
    assert_predicate bin / "gsm", :exist?
  end
end
EOF

echo "Generated ${formula_path} and ${checksums_path}"
