import AppKit

@MainActor
enum LookAway {
    static let bundleID = "com.mysticalbits.lookaway"

    static var pid: pid_t? {
        NSRunningApplication.runningApplications(withBundleIdentifier: bundleID).first?.processIdentifier
    }

    /// LookAway takes focus for every break, including its own.
    static var isInFront: Bool { NSWorkspace.shared.frontmostApplication?.bundleIdentifier == bundleID }

    /// Whether the break Airlock last started is still on screen.
    static var isShowingBreak: Bool { !fullScreenWindows.subtracting(leftovers).isEmpty }

    /// LookAway can leave an invisible full-screen window up when no break is showing. A new break
    /// opens its own window, so anything already there when a break starts does not count.
    private static var leftovers: Set<Int> = []

    private static var fullScreenWindows: Set<Int> {
        guard let pid, let windows = CGWindowListCopyWindowInfo(.optionOnScreenOnly, kCGNullWindowID) as? [[String: Any]]
        else { return [] }
        let matches = windows.filter { window in
            guard window[kCGWindowOwnerPID as String] as? pid_t == pid,
                  let layer = window[kCGWindowLayer as String] as? Int, layer >= 1000,
                  let bounds = window[kCGWindowBounds as String] as? [String: Double] else { return false }
            return bounds["Width"] ?? 0 >= 800 && bounds["Height"] ?? 0 >= 600
        }
        return Set(matches.compactMap { $0[kCGWindowNumber as String] as? Int })
    }

    static func startBreak(seconds: Int, message: String) -> Bool {
        leftovers = fullScreenWindows
        let text = message.filter { $0 != "\"" && $0 != "\\" }
        return run("start break for \(seconds) with message \"\(text)\"")
    }

    /// LookAway has no command to end a break. Stopping it does, and starting it brings back the
    /// normal schedule.
    static func endBreak() {
        _ = run("stop lookaway")
        _ = run("start lookaway")
    }

    static func pause(seconds: Int) -> Bool { run("pause temporarily for \(seconds)") }

    static func resume() { _ = run("resume") }

    /// Shows the macOS permission prompt at launch instead of during the first build.
    static func requestPermission() {
        DispatchQueue.global().async {
            let target = NSAppleEventDescriptor(bundleIdentifier: "com.mysticalbits.lookaway")
            _ = AEDeterminePermissionToAutomateTarget(target.aeDesc, typeWildCard, typeWildCard, true)
        }
    }

    private static func run(_ command: String) -> Bool {
        var error: NSDictionary?
        NSAppleScript(source: "tell application id \"\(bundleID)\" to \(command)")?.executeAndReturnError(&error)
        Log.write("LookAway: \(command)\(error.map { " FAILED \($0)" } ?? "")")
        return error == nil
    }
}
