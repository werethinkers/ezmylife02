import UIKit
import Capacitor
import AuthenticationServices
import CryptoKit

/// The app's one screen: Capacitor's web view showing https://ezyourlife.com (capacitor.config.ts).
/// Adds the iPhone "swipe from the left edge to go back" gesture, which a plain web view lacks,
/// the EzyKeyboard plugin that connects the EZYOURLIFE keyboard (docs/ios-keyboard.md),
/// and native Sign in with Apple (AppleSignInPlugin below, docs/ios-app.md).
class MainViewController: CAPBridgeViewController {
    /// Set before this is shown (e.g. right after onboarding) to land on a specific page
    /// instead of the home page, so the person doesn't have to go find it themselves.
    static var landingPath: String?

    override open func capacitorDidLoad() {
        super.capacitorDidLoad()
        webView?.allowsBackForwardNavigationGestures = true
        bridge?.registerPluginInstance(EzyKeyboardPlugin())
        bridge?.registerPluginInstance(AppleSignInPlugin())
    }

    override open func viewDidLoad() {
        // Loads the home page (capacitor.config.ts' server.url) -- capacitorDidLoad runs earlier,
        // before the web view is even in the view hierarchy, so setting landingPath there was
        // always overwritten by this home-page load right after. Overriding it here, right after
        // super kicks it off, is what actually wins the race.
        super.viewDidLoad()
        if let path = Self.landingPath, let dest = URL(string: "https://ezyourlife.com" + path) {
            Self.landingPath = nil
            webView?.load(URLRequest(url: dest))
        }
    }
}

/// Native Sign in with Apple. Apple's web sign-in inside the app's web view failed in App Review
/// (guideline 2.1, Dec 2026), so the app shows Apple's own sheet and hands the identity token to the
/// website, which signs in with supabase.auth.signInWithIdToken (src/lib/appleSignIn.ts).
/// The site passes a random nonce; Apple gets its SHA-256 and puts it in the token, the server checks it.
/// Needs the "Sign in with Apple" entitlement (App.entitlements) and the bundle id com.ezyourlife.app in
/// the auth server's Apple provider "Client IDs".
@objc(AppleSignInPlugin)
public class AppleSignInPlugin: CAPPlugin, CAPBridgedPlugin, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    public let identifier = "AppleSignInPlugin"
    public let jsName = "AppleSignIn"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "signIn", returnType: CAPPluginReturnPromise),
    ]

    private var pending: CAPPluginCall?

    @objc func signIn(_ call: CAPPluginCall) {
        guard let nonce = call.getString("nonce"), !nonce.isEmpty else {
            call.reject("Missing nonce")
            return
        }
        if let old = pending { old.reject("cancelled", "cancelled") }
        pending = call
        let request = ASAuthorizationAppleIDProvider().createRequest()
        request.requestedScopes = [.fullName, .email]
        request.nonce = SHA256.hash(data: Data(nonce.utf8)).map { String(format: "%02x", $0) }.joined()
        DispatchQueue.main.async {
            let controller = ASAuthorizationController(authorizationRequests: [request])
            controller.delegate = self
            controller.presentationContextProvider = self
            controller.performRequests()
        }
    }

    public func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        bridge?.webView?.window ?? UIApplication.shared.connectedScenes
            .compactMap { ($0 as? UIWindowScene)?.keyWindow }.first ?? ASPresentationAnchor()
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard let call = pending else { return }
        pending = nil
        guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
              let tokenData = credential.identityToken,
              let token = String(data: tokenData, encoding: .utf8) else {
            call.reject("Apple didn't return a sign-in token. Please try again.")
            return
        }
        let name = [credential.fullName?.givenName, credential.fullName?.familyName]
            .compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " ")
        call.resolve([
            "identityToken": token,
            "fullName": name,
            "email": credential.email ?? "",
        ])
    }

    public func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        guard let call = pending else { return }
        pending = nil
        if let e = error as? ASAuthorizationError, e.code == .canceled {
            call.reject("cancelled", "cancelled")
        } else {
            call.reject(error.localizedDescription)
        }
    }
}
