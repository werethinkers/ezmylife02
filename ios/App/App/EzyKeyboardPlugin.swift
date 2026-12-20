import Foundation
import Capacitor
import UIKit
import Photos
import Contacts

/// Lets the website (the /keyboard page, inside the app only) hand the keyboard its API key and shortcuts.
/// JavaScript side: src/lib/ezyKeyboard.ts. Registered in MainViewController. See docs/ios-keyboard.md.
@objc(EzyKeyboardPlugin)
public class EzyKeyboardPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "EzyKeyboardPlugin"
    public let jsName = "EzyKeyboard"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "connect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "disconnect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "savePickedPhoto", returnType: CAPPluginReturnPromise),
    ]

    /// Whether the keyboard is connected to the person's account. (iOS gives apps no way to see
    /// whether a keyboard is switched on in Settings, so the page just shows the steps.)
    @objc func status(_ call: CAPPluginCall) {
        call.resolve([
            "connected": EzyShared.isConnected,
            "shortcuts": EzyShared.shortcuts.count,
        ])
    }

    /// Saves the key made for this iPhone and fetches the person's shortcuts once.
    @objc func connect(_ call: CAPPluginCall) {
        guard let key = call.getString("key"), key.hasPrefix("ezy_live_") else {
            call.reject("Missing key")
            return
        }
        EzyShared.apiKey = key
        // Lets the keyboard show recent photos to pick from (a keyboard can't ask for Photos itself).
        if PHPhotoLibrary.authorizationStatus(for: .readWrite) == .notDetermined {
            PHPhotoLibrary.requestAuthorization(for: .readWrite) { _ in }
        }
        // Lets Siri turn "send it to Rahul" into a number or email (asked once, here, because Siri can't ask).
        if CNContactStore.authorizationStatus(for: .contacts) == .notDetermined {
            CNContactStore().requestAccess(for: .contacts) { _, _ in }
        }
        Task {
            let count = (try? await EzyAPI.refreshShortcuts().count) ?? 0
            call.resolve(["connected": true, "shortcuts": count])
        }
    }

    @objc func disconnect(_ call: CAPPluginCall) {
        EzyShared.disconnect()
        call.resolve(["connected": false])
    }

    /// /keyboard/pick-photo calls this once the person has chosen a photo from Google Photos there
    /// (opened by the keyboard's "From Google Photos" button — ios/App/Keyboard/KeyboardViewController.swift,
    /// EzyKeyboardPhotoPick.handle in SceneDelegate.swift). Dropped in the shared App Group so the keyboard
    /// can pick it up for the design it was left open on, the next time it's shown.
    @objc func savePickedPhoto(_ call: CAPPluginCall) {
        guard let draft = call.getString("draft"), let photo = call.getString("photo"), photo.hasPrefix("data:image/") else {
            call.reject("Missing draft or photo")
            return
        }
        EzyShared.pickedPhoto = EzyPickedPhoto(cardId: draft, photo: photo, at: Date())
        call.resolve()
    }

    /// Opens this app's page in Settings, where Keyboards and "Allow Full Access" are switched on.
    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openSettingsURLString) {
                UIApplication.shared.open(url)
            }
            call.resolve()
        }
    }
}
