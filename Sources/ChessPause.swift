import Foundation

/// Pauses LookAway during a timed chess game. The countdown carries on when the game ends, so a
/// break that would have landed mid-game comes afterwards.
@MainActor
final class ChessPause: ObservableObject {
    /// The extension repeats itself every 5 seconds, but Safari can slow a hidden tab to 20 seconds or
    /// more between messages. Longer silence means the tab or Safari is gone.
    private static let silenceLimit: TimeInterval = 120
    /// How long to wait after one tab's game ends, in case another tab is still playing.
    private static let endDelay: TimeInterval = 6
    /// LookAway resumes by itself after this long, in case Airlock is not there to do it.
    private static let longestGame = 3 * 60 * 60
    /// Saved while LookAway is paused, so a copy of Airlock opened after a crash can resume it.
    private static let savedKey = "pausedForChess"

    @Published private(set) var isPlaying = false
    /// The copy of LookAway that was paused. One that restarts mid-game needs pausing again.
    private var pausedPID: pid_t?
    private var endsAt = Date.distantPast
    private var timer: Timer?

    func start() {
        DistributedNotificationCenter.default().addObserver(
            forName: Notification.Name("singh.akaalroop.airlock.chess"), object: nil, queue: .main
        ) { [weak self] note in
            let state = note.object as? String
            MainActor.assumeIsolated { state == "playing" ? self?.gameIsRunning() : self?.gameMayBeOver() }
        }
        if UserDefaults.standard.bool(forKey: Self.savedKey) {
            pausedPID = LookAway.pid
            wait()
        }
    }

    private func gameIsRunning() {
        if let pid = LookAway.pid, pid != pausedPID {
            guard LookAway.pause(seconds: Self.longestGame) else { return }
            pausedPID = pid
            UserDefaults.standard.set(true, forKey: Self.savedKey)
        }
        if pausedPID != nil { wait() }
    }

    private func wait() {
        endsAt = Date() + Self.silenceLimit
        guard !isPlaying else { return }
        isPlaying = true
        timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
            MainActor.assumeIsolated {
                guard let self, Date() >= self.endsAt else { return }
                self.end()
            }
        }
    }

    private func gameMayBeOver() {
        endsAt = min(endsAt, Date() + Self.endDelay)
    }

    /// Ending a break restarts LookAway's schedule, which can undo the pause.
    func pauseAgain() {
        _ = LookAway.pause(seconds: Self.longestGame)
    }

    func end() {
        guard isPlaying else { return }
        isPlaying = false
        timer?.invalidate()
        timer = nil
        pausedPID = nil
        UserDefaults.standard.removeObject(forKey: Self.savedKey)
        if LookAway.pid != nil { LookAway.resume() }
    }
}
