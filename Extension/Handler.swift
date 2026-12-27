import Foundation

/// Passes messages from the extension's background script to the Airlock app.
final class Handler: NSObject, NSExtensionRequestHandling {
    func beginRequest(with context: NSExtensionContext) {
        let item = context.inputItems.first as? NSExtensionItem
        let message = item?.userInfo?["message"] as? [String: Any]
        if let state = message?["chess"] as? String {
            DistributedNotificationCenter.default().postNotificationName(
                Notification.Name("singh.akaalroop.airlock.chess"), object: state, userInfo: nil, deliverImmediately: true
            )
        }
        context.completeRequest(returningItems: nil)
    }
}
