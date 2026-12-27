import Foundation

/// Writes what Airlock did and why to ~/Library/Logs/Airlock.log.
@MainActor
enum Log {
    private static let file = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent("Library/Logs/Airlock.log")
    private static let sizeLimit = 1_000_000

    private static let clock: DateFormatter = {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd HH:mm:ss.SSS"
        return formatter
    }()

    static func write(_ message: String) {
        let files = FileManager.default
        if let size = (try? files.attributesOfItem(atPath: file.path))?[.size] as? Int, size > sizeLimit {
            let old = file.deletingPathExtension().appendingPathExtension("old.log")
            try? files.removeItem(at: old)
            try? files.moveItem(at: file, to: old)
        }
        if !files.fileExists(atPath: file.path) {
            // Commands can contain private paths or tokens, so only this user may read them.
            files.createFile(atPath: file.path, contents: nil, attributes: [.posixPermissions: 0o600])
        }
        guard let handle = try? FileHandle(forWritingTo: file) else { return }
        defer { try? handle.close() }
        let line = message.replacingOccurrences(of: "\n", with: " ")
        _ = try? handle.seekToEnd()
        try? handle.write(contentsOf: Data("\(clock.string(from: Date())) \(line)\n".utf8))
    }
}
