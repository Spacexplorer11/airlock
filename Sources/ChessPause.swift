import Foundation

/// Pauses LookAway during a timed chess game. The countdown carries on when the game ends, so a
/// break that would have landed mid-game comes afterwards.
@MainActor
final class ChessPause: ObservableObject {
    /// The extension repeats itself every 5 seconds. Silence means the tab or Safari is gone.
    private static let silenceLimit: TimeInterval = 20
    /// LookAway resumes by itself after this long, in case Airlock is not there to do it.
    private static let longestGame = 3 * 60 * 60

    @Published private(set) var isPlaying = false
    private var lastHeard = Date.distantPast
    private var timer: Timer?

    func start() {
        DistributedNotificationCenter.default().addObserver(
            forName: Notification.Name("singh.akaalroop.airlock.chess"), object: nil, queue: .main
        ) { [weak self] note in
            let state = note.object as? String
            MainActor.assumeIsolated { state == "playing" ? self?.gameIsRunning() : self?.gameEnded() }
        }
    }

    private func gameIsRunning() {
        lastHeard = Date()
        guard !isPlaying, LookAway.pid != nil, LookAway.pause(seconds: Self.longestGame) else { return }
        isPlaying = true
        timer = Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated {
                guard let self, -self.lastHeard.timeIntervalSinceNow > Self.silenceLimit else { return }
                self.gameEnded()
            }
        }
    }

    func gameEnded() {
        guard isPlaying else { return }
        isPlaying = false
        timer?.invalidate()
        timer = nil
        if LookAway.pid != nil { LookAway.resume() }
    }
}
