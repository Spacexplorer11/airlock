import ServiceManagement
import SwiftUI

@main
struct AirlockApp: App {
    @NSApplicationDelegateAdaptor(AppDelegate.self) private var delegate

    var body: some Scene {
        MenuBarExtra {
            MenuView(watcher: delegate.watcher, chess: delegate.chess)
        } label: {
            MenuIcon(chess: delegate.chess)
        }
    }
}

/// An hourglass, or a pawn while breaks wait for a chess game.
private struct MenuIcon: View {
    @ObservedObject var chess: ChessPause

    var body: some View {
        if chess.isPlaying {
            Image(nsImage: Self.pawn).accessibilityLabel("Airlock, chess game")
        } else {
            Image(systemName: "hourglass").accessibilityLabel("Airlock")
        }
    }

    /// SF Symbols has no pawn, so this draws the text character, which macOS colours to suit the menu bar.
    private static let pawn: NSImage = {
        let text = NSAttributedString(string: "\u{265F}\u{FE0E}", attributes: [.font: NSFont(name: "Apple Symbols", size: 17) ?? .systemFont(ofSize: 15)])
        let size = NSSize(width: 18, height: 18)
        let image = NSImage(size: size, flipped: false) { _ in
            let ink = text.boundingRect(with: size, options: .usesDeviceMetrics)
            text.draw(with: NSRect(x: (size.width - ink.width) / 2 - ink.minX, y: (size.height - ink.height) / 2 - ink.minY, width: 0, height: 0), options: [])
            return true
        }
        image.isTemplate = true
        return image
    }()
}

private struct MenuView: View {
    @ObservedObject var watcher: Watcher
    @ObservedObject var chess: ChessPause

    var body: some View {
        Text(status)
        Divider()
        Button("Quit Airlock") { NSApp.terminate(nil) }
    }

    private var status: String {
        if chess.isPlaying { return "Breaks wait for your chess game" }
        return watcher.waitingFor.map { "Waiting for \($0)" } ?? "Watching for builds"
    }
}

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate {
    let chess = ChessPause()
    private(set) lazy var watcher = Watcher(chess: chess)

    func applicationDidFinishLaunching(_ notification: Notification) {
        Log.write("Airlock opened")
        LookAway.requestPermission()
        watcher.start()
        chess.start()
        do { try SMAppService.mainApp.register() } catch { Log.write("Could not open at login: \(error)") }
    }

    func applicationWillTerminate(_ notification: Notification) {
        chess.gameEnded()
        Log.write("Airlock quit")
    }
}
