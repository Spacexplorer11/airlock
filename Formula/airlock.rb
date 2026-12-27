class Airlock < Formula
  desc "Makes YouTube Shorts harder to watch and starts breaks during builds"
  homepage "https://github.com/Spacexplorer11/airlock"
  url "https://github.com/Spacexplorer11/airlock.git", tag: "v0.1.1", revision: "77e1fef1f3a23490abe07cf8018a40e4fb858fa1"
  license "AGPL-3.0-only"

  depends_on arch: :arm64
  depends_on macos: :golden_gate
  depends_on xcode: "27.0"

  def install
    libexec.install "build.sh", "Info.plist", "Airlock.icns", "Sources", "Extension"

    # Homebrew's sandbox hides signing certificates, and Safari forgets an extension built without
    # one. So this command, which runs outside the sandbox, does the building.
    (bin/"airlock-install").write <<~SH
      #!/bin/bash
      # Builds Airlock with your own certificate, puts it in /Applications and opens it.
      set -euo pipefail
      work=$(mktemp -d)
      trap 'rm -rf "$work"' EXIT
      cp -R "#{opt_libexec}/." "$work"
      "$work/build.sh"
      pkill -x Airlock || true
      while pgrep -xq Airlock; do sleep 0.2; done
      rm -rf /Applications/Airlock.app
      cp -R "$work/build/Airlock.app" /Applications/
      open /Applications/Airlock.app
      echo "Airlock is in /Applications and running."
    SH
  end

  def caveats
    <<~EOS
      To build Airlock and put it in Applications (repeat this after an upgrade):
        airlock-install

      Before you uninstall, quit Airlock, then delete /Applications/Airlock.app.
    EOS
  end

  test do
    cp_r libexec.children, testpath
    system "./build.sh"
    system "codesign", "--verify", "--deep", "--strict", "build/Airlock.app"
  end
end
